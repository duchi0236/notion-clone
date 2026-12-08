"use client";
import { UIButton,UIInput } from '@/components/clawnote/ui/controls';
import { Dialog } from "@astryxdesign/core/Dialog";
import { HStack,VStack } from "@astryxdesign/core/Stack";
import { Tab,TabList } from "@astryxdesign/core/TabList";
import { Heading,Text } from "@astryxdesign/core/Text";

import { cn } from "@/lib/utils";
import { Popover as AstryxPopover } from "@astryxdesign/core/Popover";
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Download, Loader2, MoreHorizontal, PanelLeft, Plus, Search, Sparkles, Upload, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, uid } from "../pro/api";
import { COLOR_KEYS, colorStyle, resolveColorKey, type EventColor } from "./colors";
import {
  MONTHS,
  addDays,
  addMonths,
  endOfDay,
  expandEvents,
  fmtTime,
  isSameDay,
  isToday,
  miniMonthGrid,
  startOfDay,
  startOfMonth,
  startOfWeek,
  weekDays,
} from "./dates";
import { EventEditor,eventToDraft,type EditorDraft } from "./EventEditor";
import { eventsToIcs,icsToEvents } from "./ics";
import { MonthView } from "./MonthView";
import { parseQuickEvent } from "./quickParse";
import { TimeGridView } from "./TimeGridView";
import type { Calendar,CalendarEvent,CalendarView,Occurrence } from "./types";
import { YearView } from "./YearView";

const LS_EVENTS = "clawnote.calendar.events";
const LS_CALENDARS = "clawnote.calendar.calendars";

function loadLS<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLS<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota errors */
  }
}

export default function CalendarApp() {
  const [view, setView] = useState<CalendarView>("month");
  const [anchor, setAnchor] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [calendars, setCalendars] = useState<Calendar[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [offline, setOffline] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const [timeZone, setTimeZone] = useState("");
  useEffect(() => { setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone); }, []);
  const [quickText, setQuickText] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<CalendarEvent[]>([]);
  const [searchActive, setSearchActive] = useState(0);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [quickError, setQuickError] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [calSidebarOpen, setCalSidebarOpen] = useState(() => (typeof window !== "undefined" ? window.innerWidth >= 960 : true));
  const [miniMonth, setMiniMonth] = useState(() => new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  const notified = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMiniMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  }, [anchor]);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 960px)");
    const sync = () => setCalSidebarOpen(mq.matches);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery("");
  }, []);

  // ---- Visible range -------------------------------------------------------
  const range = useMemo(() => {
    if (view === "year") {
      return { start: new Date(anchor.getFullYear(), 0, 1), end: endOfDay(new Date(anchor.getFullYear(), 11, 31)) };
    }
    if (view === "month") {
      return { start: startOfWeek(startOfMonth(anchor)), end: endOfDay(addDays(startOfWeek(startOfMonth(anchor)), 41)) };
    }
    if (view === "week") {
      const first = startOfWeek(anchor);
      return { start: first, end: endOfDay(addDays(first, 6)) };
    }
    return { start: startOfDay(anchor), end: endOfDay(anchor) };
  }, [view, anchor]);

  // ---- Data loading --------------------------------------------------------
  const loadCalendars = useCallback(async () => {
    const res = await api<{ calendars: Calendar[] }>("/api/calendar/calendars");
    if (res?.calendars) {
      setCalendars(res.calendars);
      saveLS(LS_CALENDARS, res.calendars);
    } else {
      setOffline(true);
      setCalendars(loadLS<Calendar[]>(LS_CALENDARS, []));
    }
  }, []);

  const loadEvents = useCallback(async () => {
    const res = await api<{ events: CalendarEvent[] }>(
      `/api/calendar/events?start=${encodeURIComponent(range.start.toISOString())}&end=${encodeURIComponent(range.end.toISOString())}`,
    );
    if (res?.events) {
      setEvents(res.events);
    } else {
      setOffline(true);
      setEvents(loadLS<CalendarEvent[]>(LS_EVENTS, []));
    }
  }, [range.start, range.end]);

  useEffect(() => {
    void loadCalendars();
  }, [loadCalendars]);
  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  // Keep a full local mirror for offline mode persistence.
  useEffect(() => {
    if (offline) saveLS(LS_EVENTS, events);
  }, [events, offline]);

  // ---- Occurrences (recurrence expanded + calendar filter) -----------------
  const occurrences = useMemo<Occurrence[]>(() => {
    const visible = events.filter((e) => !(e.calendarId && hidden.has(e.calendarId)));
    return expandEvents(visible, range.start, range.end);
  }, [events, hidden, range.start, range.end]);

  // Day-start timestamps that have at least one event (drives the year-view dots).
  const eventDays = useMemo(() => {
    const set = new Set<number>();
    for (const occ of occurrences) {
      let d = startOfDay(occ.start);
      while (d <= occ.end) {
        set.add(d.getTime());
        d = addDays(d, 1);
      }
    }
    return set;
  }, [occurrences]);

  // ---- Reminders (desktop notifications while the app is open) -------------
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const hasReminders = events.some((e) => e.reminderMinutes != null);
    if (hasReminders && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    const now = Date.now();
    const horizon = now + 24 * 60 * 60 * 1000;
    for (const occ of expandEvents(events, new Date(now), new Date(horizon))) {
      const mins = occ.event.reminderMinutes;
      if (mins == null) continue;
      const fireAt = occ.start.getTime() - mins * 60000;
      const key = `${occ.key}:${mins}`;
      if (fireAt <= now || fireAt > horizon || notified.current.has(key)) continue;
      timers.push(
        setTimeout(() => {
          notified.current.add(key);
          if (Notification.permission === "granted") {
            new Notification(occ.event.title, {
              body: mins === 0 ? "现在开始" : `${occ.start.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })} 开始`,
            });
          }
        }, fireAt - now),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [events]);

  // ---- Mutations -----------------------------------------------------------
  function defaultCalendar() {
    return calendars.find((c) => c.isDefault) ?? calendars[0];
  }

  function newDraft(start: Date, end: Date, allDay = false): EditorDraft {
    const cal = defaultCalendar();
    return {
      title: "",
      location: "",
      description: "",
      allDay,
      start,
      end,
      color: (cal?.color as EventColor) ?? "blue",
      calendarId: cal?.id ?? null,
      repeat: "none",
      repeatUntil: null,
      reminderMinutes: null,
      attendees: "",
    };
  }

  function draftToPayload(d: EditorDraft) {
    const attendees = d.attendees
      .split(/[,，;；]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      title: d.title.trim() || "新建事件",
      location: d.location || null,
      description: d.description || null,
      allDay: d.allDay,
      startsAt: d.start.toISOString(),
      endsAt: d.end.toISOString(),
      color: d.color,
      calendarId: d.calendarId,
      repeat: d.repeat,
      repeatUntil: d.repeatUntil ? d.repeatUntil.toISOString() : null,
      reminderMinutes: d.reminderMinutes,
      attendees,
    };
  }

  async function saveDraft(d: EditorDraft) {
    const payload = draftToPayload(d);
    if (d.id) {
      const previous = events.find(event => event.id === d.id);
      // optimistic
      setEvents((list) => list.map((e) => (e.id === d.id ? { ...e, ...payload, color: d.color } : e)));
      const res = await api<{ event: CalendarEvent }>(`/api/calendar/events/${d.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if (!res?.event) {
        if (previous) setEvents(list => list.map(event => event.id === previous.id ? previous : event));
        throw new Error("未能保存修改，请重试；原日程未改变。");
      }
      setEvents((list) => list.map((e) => (e.id === res.event.id ? res.event : e)));
    } else {
      const res = await api<{ event: CalendarEvent }>("/api/calendar/events", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (res?.event) {
        setEvents((list) => [...list, res.event]);
      } else {
        // offline fallback
        setOffline(true);
        setEvents((list) => [...list, { id: uid("evt"), status: "CONFIRMED", ...payload } as CalendarEvent]);
      }
    }
    setDraft(null);
  }

  async function deleteEvent(id?: string) {
    if (!id) return;
    setEvents((list) => list.filter((e) => e.id !== id));
    setDraft(null);
    await api(`/api/calendar/events/${id}`, { method: "DELETE" });
  }

  // Quick reschedule from drag (month: move to day keeping time; grid: set times).
  async function quickUpdate(occ: Occurrence, start: Date, end: Date) {
    const payload = { startsAt: start.toISOString(), endsAt: end.toISOString() };
    setMutationError("");
    setEvents((list) => list.map((e) => (e.id === occ.event.id ? { ...e, ...payload } : e)));
    const res = await api<{ event: CalendarEvent }>(`/api/calendar/events/${occ.event.id}`, { method: "PATCH", body: JSON.stringify(payload) });
    if (!res?.event) {
      setEvents(list => list.map(event => event.id === occ.event.id && event.startsAt === payload.startsAt && event.endsAt === payload.endsAt ? { ...event, startsAt: occ.event.startsAt, endsAt: occ.event.endsAt } : event));
      setMutationError("时间调整未保存，已恢复原时间。请检查连接后重试。");
    }
  }

  function moveToDay(occ: Occurrence, day: Date) {
    const duration = occ.end.getTime() - occ.start.getTime();
    const start = new Date(day);
    start.setHours(occ.start.getHours(), occ.start.getMinutes(), 0, 0);
    void quickUpdate(occ, start, new Date(start.getTime() + duration));
  }

  async function addCalendar() {
    const used = new Set(calendars.map((c) => c.color));
    const color = COLOR_KEYS.find((c) => !used.has(c)) ?? "blue";
    const res = await api<{ calendar: Calendar }>("/api/calendar/calendars", {
      method: "POST",
      body: JSON.stringify({ name: "新日历", color }),
    });
    if (res?.calendar) setCalendars((list) => [...list, res.calendar]);
  }

  function toggleCalendar(id: string) {
    setHidden((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // ---- Natural-language quick add ------------------------------------------
  function runQuickAdd() {
    const parsed = parseQuickEvent(quickText);
    if (!parsed) {
      // Couldn't read a time — open a blank draft with the raw text as title so
      // the user can fill the time in, instead of failing silently.
      const text = quickText.trim();
      if (!text) return;
      setQuickError(true);
      const start = new Date(anchor);
      start.setHours(9, 0, 0, 0);
      setDraft({ ...newDraft(start, new Date(start.getTime() + 60 * 60 * 1000)), title: text });
      return;
    }
    setQuickError(false);
    const base = newDraft(parsed.start, parsed.end, parsed.allDay);
    setDraft({ ...base, title: parsed.title });
    setQuickText("");
  }

  // ---- Search (server-side, ignores the visible range) ---------------------
  useEffect(() => {
    if (!searchOpen) return;
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await api<{ events: CalendarEvent[] }>(`/api/calendar/events?q=${encodeURIComponent(q)}`);
      if (!cancelled && res?.events) setSearchResults(res.events);
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [searchQuery, searchOpen]);

  function openSearchResult(event: CalendarEvent) {
    setAnchor(new Date(event.startsAt));
    setView("day");
    setSearchOpen(false);
    setSearchQuery("");
    setDraft(eventToDraft(event));
  }

  // ---- ICS import / export -------------------------------------------------
  async function exportIcs() {
    if (exporting) return;
    setExporting(true);
    try {
      const res = await api<{ events: CalendarEvent[] }>("/api/calendar/events");
      const all = res?.events ?? events;
      const blob = new Blob([eventsToIcs(all)], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `clawnote-${new Date().toISOString().slice(0, 10)}.ics`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  async function importIcs(file: File) {
    if (importing) return;
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = icsToEvents(text);
      if (!parsed.length) {
        setImportNote("未在文件中找到事件");
        setTimeout(() => setImportNote(null), 4000);
        return;
      }
      const cal = defaultCalendar();
      let ok = 0;
      for (const p of parsed) {
        const res = await api<{ event: CalendarEvent }>("/api/calendar/events", {
          method: "POST",
          body: JSON.stringify({ ...p, calendarId: cal?.id ?? null, color: cal?.color ?? "blue", source: "IMPORTED" }),
        });
        if (res?.event) ok += 1;
      }
      setImportNote(`已导入 ${ok} / ${parsed.length} 个事件`);
      await loadEvents();
      setTimeout(() => setImportNote(null), 4000);
    } finally {
      setImporting(false);
    }
  }

  // ---- Navigation ----------------------------------------------------------
  function shift(dir: number) {
    if (view === "year") setAnchor((d) => addMonths(d, dir * 12));
    else if (view === "month") setAnchor((d) => addMonths(d, dir));
    else if (view === "week") setAnchor((d) => addDays(d, dir * 7));
    else setAnchor((d) => addDays(d, dir));
  }

  const title = useMemo(() => {
    if (view === "year") return `${anchor.getFullYear()} 年`;
    if (view === "month") return `${anchor.getFullYear()} 年 ${MONTHS[anchor.getMonth()]}`;
    if (view === "day") return `${anchor.getFullYear()} 年 ${MONTHS[anchor.getMonth()]} ${anchor.getDate()} 日`;
    const ws = weekDays(anchor);
    const a = ws[0];
    const b = ws[6];
    return `${a.getFullYear()} 年 ${MONTHS[a.getMonth()]} ${a.getDate()} – ${MONTHS[b.getMonth()]} ${b.getDate()}`;
  }, [view, anchor]);

  return (
    <VStack gap={0} className="cn-calendar">
      {mutationError && <Text role="alert" className="cn-calendar-mutation-error">{mutationError}</Text>}
      <HStack as="header" gap={2} vAlign="center" className="cn-calendar-toolbar">
        <HStack gap={1.5} vAlign="center" className="cn-cal-toolbar-left">
          <UIButton
            onClick={() => setCalSidebarOpen((v) => !v)}
            aria-label={calSidebarOpen ? "隐藏日历边栏" : "显示日历边栏"}
            aria-expanded={calSidebarOpen}
            className={cn("cn-cal-icon-btn", calSidebarOpen && "is-active")}
            title={calSidebarOpen ? "隐藏日历边栏" : "显示日历边栏"}
          >
            <PanelLeft className="h-4 w-4" />
          </UIButton>

          <UIButton
            onClick={() => {
              const start = new Date(anchor);
              start.setHours(9, 0, 0, 0);
              setDraft(newDraft(start, new Date(start.getTime() + 60 * 60 * 1000)));
            }}
            aria-label="新建事件"
            title="新建事件"
            className="cn-cal-icon-btn"
          >
            <Plus className="h-4 w-4" />
          </UIButton>

          <AstryxPopover
            label="智能快速添加"
            isOpen={quickOpen}
            onOpenChange={setQuickOpen}
            width={360}
            padding={3}
            content={
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-600">自然语言快速添加日程</div>
                <div
                  className={cn(
                    "cn-calendar-capture flex items-center gap-2 rounded-lg border px-2.5 py-1.5",
                    quickError ? "border-red-300" : "border-slate-200",
                  )}
                >
                  <Sparkles className={cn("h-4 w-4 shrink-0", quickError ? "text-red-400" : "text-slate-400")} />
                  <UIInput
                    autoFocus
                    value={quickText}
                    onChange={(e) => {
                      setQuickText(e.target.value);
                      if (quickError) setQuickError(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        runQuickAdd();
                        setQuickOpen(false);
                      }
                    }}
                    aria-invalid={quickError}
                    placeholder="如：明天 下午3点 和张三开会 1小时"
                    className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>按 Enter 解析并编辑详情</span>
                  <UIButton
                    onClick={() => {
                      runQuickAdd();
                      setQuickOpen(false);
                    }}
                    className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white"
                  >
                    添加
                  </UIButton>
                </div>
              </div>
            }
          >
            {(props) => (
              <UIButton {...props} className="cn-cal-icon-btn" title="智能快速添加" aria-label="智能快速添加">
                <Sparkles className="h-4 w-4" />
              </UIButton>
            )}
          </AstryxPopover>

          <Heading level={2} className="cn-cal-heading">
            <span title={timeZone ? `当前时区：${timeZone}` : undefined}>{title}</span>
          </Heading>
        </HStack>

        <div className="cn-cal-toolbar-center">
          <TabList role="tablist" aria-label="视图" value={view} onChange={(value) => setView(value as CalendarView)} hasDivider={false} className="cn-calendar-view-tabs">
            {(["day", "week", "month", "year"] as CalendarView[]).map((value) => (
              <Tab key={value} value={value} label={value === "day" ? "日" : value === "week" ? "周" : value === "month" ? "月" : "年"} />
            ))}
          </TabList>
        </div>

        <HStack gap={1.5} vAlign="center" className="cn-cal-toolbar-right">
          {offline && <span className="cn-cal-offline-badge">离线</span>}
          {importNote && <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs text-green-700">{importNote}</span>}

          <UIButton
            ref={searchTriggerRef}
            onClick={() => setSearchOpen((v) => !v)}
            aria-expanded={searchOpen}
            aria-haspopup="dialog"
            className={cn("cn-cal-search-pill", searchOpen && "is-active")}
            title="搜索日程"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="cn-cal-search-label">搜索</span>
          </UIButton>

          <AstryxPopover
            label="日历操作"
            isOpen={moreOpen}
            onOpenChange={setMoreOpen}
            width={200}
            padding={1}
            content={
              <div className="flex flex-col gap-0.5 py-1">
                <UIButton
                  onClick={() => {
                    setMoreOpen(false);
                    fileInputRef.current?.click();
                  }}
                  disabled={importing}
                  className="flex w-full items-center justify-start gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-slate-100"
                >
                  {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span>{importing ? "导入中…" : "导入 .ics 日历"}</span>
                </UIButton>
                <UIButton
                  onClick={() => {
                    setMoreOpen(false);
                    void exportIcs();
                  }}
                  disabled={exporting}
                  className="flex w-full items-center justify-start gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-slate-100"
                >
                  {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  <span>{exporting ? "导出中…" : "导出全部 .ics"}</span>
                </UIButton>
              </div>
            }
          >
            {(props) => (
              <UIButton {...props} className="cn-cal-icon-btn" title="导入 / 导出 .ics" aria-label="导入或导出日历">
                <MoreHorizontal className="h-4 w-4" />
              </UIButton>
            )}
          </AstryxPopover>

          <div className="cn-cal-nav-group" role="group" aria-label="日期翻页">
            <UIButton onClick={() => shift(-1)} aria-label="上一段时间" className="cn-cal-nav-arrow">
              <ChevronLeft className="h-3.5 w-3.5" />
            </UIButton>
            <UIButton onClick={() => setAnchor(new Date())} className="cn-cal-nav-today">
              今天
            </UIButton>
            <UIButton onClick={() => shift(1)} aria-label="下一段时间" className="cn-cal-nav-arrow">
              <ChevronRight className="h-3.5 w-3.5" />
            </UIButton>
          </div>
        </HStack>

        <UIInput
          ref={fileInputRef}
          type="file"
          accept=".ics,text/calendar"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importIcs(file);
            e.target.value = "";
          }}
        />

        {/* Search dropdown */}
        {searchOpen && (
          <Dialog isOpen onOpenChange={(open) => { if (!open) closeSearch(); }} width={640} padding={3} aria-label="搜索事件" className="cn-module-dialog">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5">
              <Search className="h-4 w-4 text-slate-400" />
              <UIInput
                autoFocus
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSearchActive((i) => Math.min(i + 1, searchResults.length - 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSearchActive((i) => Math.max(i - 1, 0));
                  } else if (e.key === "Enter") {
                    const ev = searchResults[searchActive];
                    if (ev) openSearchResult(ev);
                  }
                }}
                placeholder="搜索全部事件的标题、地点、备注…"
                className="flex-1 bg-transparent text-sm outline-none"
              />
              <UIButton onClick={closeSearch} aria-label="关闭搜索" className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </UIButton>
            </div>
            <div className="mt-2 max-h-72 overflow-y-auto">
              {searchQuery.trim() && searchResults.length === 0 && (
                <p className="px-3 py-4 text-center text-sm text-slate-400">没有匹配的事件</p>
              )}
              {searchResults.map((ev, i) => {
                const c = colorStyle(ev.color);
                const d = new Date(ev.startsAt);
                return (
                  <UIButton
                    key={ev.id}
                    onClick={() => openSearchResult(ev)}
                    onMouseEnter={() => setSearchActive(i)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-50",
                      i === searchActive && "bg-slate-100",
                    )}
                  >
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", c.dot)} />
                    <span className="flex-1 truncate text-sm text-slate-800">{ev.title}</span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {d.toLocaleDateString("zh-CN")} {ev.allDay ? "全天" : fmtTime(d)}
                    </span>
                  </UIButton>
                );
              })}
            </div>
          </Dialog>
        )}
      </HStack>

      <div className="cn-calendar-shell">
        {calSidebarOpen && (
          <aside className="cn-cal-sidebar" aria-label="日历导航">
            {/* macOS Mini Month */}
            <div className="cn-cal-mini">
              <div className="cn-cal-mini-head">
                <span className="cn-cal-mini-title">
                  {miniMonth.getFullYear()}年 {MONTHS[miniMonth.getMonth()]}
                </span>
                <div className="cn-cal-mini-arrows">
                  <UIButton
                    onClick={() => setMiniMonth((m) => addMonths(m, -1))}
                    aria-label="上个月"
                    className="cn-cal-mini-arrow"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </UIButton>
                  <UIButton
                    onClick={() => setMiniMonth((m) => addMonths(m, 1))}
                    aria-label="下个月"
                    className="cn-cal-mini-arrow"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </UIButton>
                </div>
              </div>
              <div className="cn-cal-mini-weekdays">
                {["日", "一", "二", "三", "四", "五", "六"].map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="cn-cal-mini-grid">
                {miniMonthGrid(miniMonth.getFullYear(), miniMonth.getMonth()).map((day, idx) => {
                  if (!day) return <span key={idx} className="cn-cal-mini-empty" />;
                  const today = isToday(day);
                  const active = isSameDay(day, anchor);
                  const has = eventDays.has(startOfDay(day).getTime());
                  return (
                    <UIButton
                      key={day.getTime()}
                      onClick={() => {
                        setAnchor(day);
                        if (view === "year") setView("day");
                      }}
                      aria-current={today ? "date" : undefined}
                      className={cn(
                        "cn-cal-mini-day",
                        today && "is-today",
                        active && !today && "is-selected",
                      )}
                    >
                      <span>{day.getDate()}</span>
                      {has && !today && <span className="cn-cal-mini-dot" />}
                    </UIButton>
                  );
                })}
              </div>
            </div>

            {/* macOS Calendar List with square colored checkboxes */}
            <div className="cn-cal-list-sec">
              <div className="cn-cal-list-head">
                <span>我的日历</span>
                <UIButton onClick={addCalendar} className="cn-cal-list-add" title="新建日历" aria-label="新建日历">
                  <CalendarPlus className="h-3.5 w-3.5" />
                </UIButton>
              </div>
              <div className="cn-cal-list">
                {calendars.map((c) => {
                  const colorKey = resolveColorKey(c.color);
                  const cStyle = colorStyle(colorKey);
                  const off = hidden.has(c.id);
                  return (
                    <UIButton
                      key={c.id}
                      onClick={() => toggleCalendar(c.id)}
                      aria-pressed={!off}
                      className={cn("cn-cal-list-item", off && "is-hidden")}
                    >
                      <span
                        className="cn-cal-checkbox"
                        style={{
                          borderColor: cStyle.hex,
                          backgroundColor: off ? "transparent" : cStyle.hex,
                        }}
                      >
                        {!off && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                      </span>
                      <span className="cn-cal-list-name">{c.name}</span>
                    </UIButton>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        <div className="cn-calendar-body">
          {view === "year" ? (
            <YearView
              year={anchor.getFullYear()}
              eventDays={eventDays}
              onSelectDay={(day) => {
                setAnchor(day);
                setView("day");
              }}
              onSelectMonth={(month) => {
                setAnchor(new Date(anchor.getFullYear(), month, 1));
                setView("month");
              }}
            />
          ) : view === "month" ? (
            <MonthView
              anchor={anchor}
              occurrences={occurrences}
              onCreate={(day) => {
                const start = new Date(day);
                start.setHours(9, 0, 0, 0);
                setDraft(newDraft(start, new Date(start.getTime() + 60 * 60 * 1000)));
              }}
              onOpen={(occ) => setDraft(eventToDraft(occ.event))}
              onMoveToDay={moveToDay}
              onExpandDay={(day) => {
                setAnchor(day);
                setView("day");
              }}
            />
          ) : (
            <TimeGridView
              days={view === "week" ? weekDays(anchor) : [startOfDay(anchor)]}
              occurrences={occurrences}
              onCreateRange={(start, end) => setDraft(newDraft(start, end))}
              onOpen={(occ) => setDraft(eventToDraft(occ.event))}
              onUpdate={quickUpdate}
            />
          )}
        </div>
      </div>

      {draft && (
        <EventEditor
          draft={draft}
          calendars={calendars}
          onSave={saveDraft}
          onDelete={draft.id ? () => deleteEvent(draft.id) : undefined}
          onClose={() => setDraft(null)}
        />
      )}
    </VStack>
  );
}
