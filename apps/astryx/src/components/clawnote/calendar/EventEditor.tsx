"use client";
import { UIButton,UIInput,UISelect,UITextarea } from '@/components/clawnote/ui/controls';
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Selector } from "@astryxdesign/core/Selector";

import { cn } from "@/lib/utils";
import { Clock,Loader2,Trash2,X } from "lucide-react";
import { useEffect,useId,useRef,useState } from "react";
import "./EventEditor.css";
import { COLOR_KEYS,EVENT_COLORS,type EventColor } from "./colors";
import { toDateInput,toLocalInput } from "./dates";
import { eventDateTime } from "./event-form-values";
import { REMINDER_OPTIONS,REPEAT_OPTIONS,type Calendar,type CalendarEvent,type RepeatRule } from "./types";

export type EditorDraft = {
  id?: string;
  title: string;
  location: string;
  description: string;
  allDay: boolean;
  start: Date;
  end: Date;
  color: EventColor | string;
  calendarId: string | null;
  repeat: RepeatRule;
  repeatUntil: Date | null;
  reminderMinutes: number | null;
  attendees: string; // comma-separated names / emails
};

export function eventToDraft(event: CalendarEvent): EditorDraft {
  return {
    id: event.id,
    title: event.title,
    location: event.location ?? "",
    description: event.description ?? "",
    allDay: event.allDay,
    start: new Date(event.startsAt),
    end: new Date(event.endsAt),
    color: event.color ?? "blue",
    calendarId: event.calendarId ?? null,
    repeat: (event.repeat as RepeatRule) ?? "none",
    repeatUntil: event.repeatUntil ? new Date(event.repeatUntil) : null,
    reminderMinutes: event.reminderMinutes ?? null,
    attendees: (event.metadata?.attendees ?? []).join(", "),
  };
}

export function EventEditor({ draft, calendars, onSave, onDelete, onClose }: {
  draft: EditorDraft; calendars: Calendar[];
  onSave: (draft: EditorDraft) => void | Promise<void>;
  onDelete?: () => void | Promise<void>; onClose: () => void;
}) {
  const [form, setForm] = useState(draft);
  const initialInputs = (value: EditorDraft) => ({
    startDate: toDateInput(value.start), startTime: toLocalInput(value.start).slice(11, 16),
    endDate: toDateInput(value.end), endTime: toLocalInput(value.end).slice(11, 16),
    repeatUntil: value.repeatUntil ? toDateInput(value.repeatUntil) : "",
  });
  const [inputs, setInputs] = useState(() => initialInputs(draft));
  const [saving, setSaving] = useState(false), [deleting, setDeleting] = useState(false), [saveError, setSaveError] = useState("");
  const titleRef = useRef<HTMLInputElement>(null), busy = saving || deleting;
  const safeClose = () => { if (!busy) onClose(); };
  const formId = useId(), errorId = `${formId}-date-error`, isNew = !form.id;
  const start = eventDateTime(inputs.startDate, inputs.startTime, form.allDay);
  const end = eventDateTime(inputs.endDate, inputs.endTime, form.allDay, true);
  const repeatUntil = inputs.repeatUntil ? eventDateTime(inputs.repeatUntil, "00:00", true, true) : null;
  const invalidFields = !start || !end;
  const invalidRange = !!start && !!end && end.getTime() <= start.getTime();
  const invalidRepeat = form.repeat !== "none" && !!inputs.repeatUntil && (!repeatUntil || (!!start && repeatUntil < start));
  const invalid = invalidFields || invalidRange || invalidRepeat;
  const dateError = invalidFields ? "请填写完整、有效的开始和结束日期时间。" : invalidRange ? "结束时间需晚于开始时间。" : invalidRepeat ? "重复截止日期不能早于开始日期。" : "";
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const pendingRef = useRef(false);

  useEffect(() => { setForm(draft); setInputs(initialInputs(draft)); titleRef.current?.select(); }, [draft]);
  function set<K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) { setForm(f => ({ ...f, [key]: value })); }
  function input(key: keyof typeof inputs, value: string) { setInputs(f => ({ ...f, [key]: value })); }
  async function handleSave() {
    if (pendingRef.current || busy || invalid || !start || !end) return;
    pendingRef.current = true; setSaving(true); setSaveError("");
    try { await onSave({ ...form, start, end, repeatUntil: form.repeat === "none" ? form.repeatUntil : repeatUntil }); }
    catch (error) { setSaveError(error instanceof Error ? error.message : "保存失败，请重试。"); }
    finally { pendingRef.current = false; setSaving(false); }
  }
  async function handleDelete() {
    if (!onDelete || pendingRef.current || busy) return;
    pendingRef.current = true; setDeleting(true); setSaveError("");
    try { await onDelete(); }
    catch (error) { setSaveError(error instanceof Error ? error.message : "删除失败，请重试。"); }
    finally { pendingRef.current = false; setDeleting(false); }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void handleSave(); } }
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  const hasDetails = !!(draft.location || draft.attendees || draft.description);
  const activeColor = EVENT_COLORS[form.color as EventColor] || EVENT_COLORS.blue;
  return <Dialog isOpen onOpenChange={open=>{if(!open)safeClose()}} width={560} padding={0} aria-label={isNew ? "新建事件" : "编辑事件"} className="cn-event-modal cn-module-dialog">
    <form className="cn-event-dialog" onSubmit={e => { e.preventDefault(); void handleSave(); }}>
      <header className="cn-event-header"><h2>{isNew ? "新建事件" : "编辑事件"}</h2><UIButton type="button" className="cn-event-close" aria-label="关闭事件编辑" onClick={safeClose} disabled={busy}><X size={18}/></UIButton></header>
      <div className="cn-event-body">
        <label className="cn-event-title-label"><span className="sr-only">事件标题</span><UIInput ref={titleRef} className="cn-event-title" value={form.title} onChange={e => set("title", e.target.value)} placeholder="添加标题" disabled={busy}/></label>
        <section className="cn-event-section" aria-label="日期与时间">
          <div className="cn-event-time-heading"><span><Clock size={15}/>日期与时间</span><label className="cn-event-allday"><UIInput aria-label="全天事件" type="checkbox" checked={form.allDay} onChange={e => set("allDay", e.target.checked)} disabled={busy}/>全天</label></div>
          {(["start", "end"] as const).map((kind) => <div className="cn-event-row" key={kind}>
            <label htmlFor={`${formId}-${kind}-date`}>{kind === "start" ? "开始" : "结束"}</label>
            <div className={cn("cn-event-date-fields", form.allDay && "is-all-day")}>
              <UIInput id={`${formId}-${kind}-date`} aria-label={kind === "start" ? "开始日期" : "结束日期"} type="date" value={inputs[`${kind}Date`]} onChange={e => input(`${kind}Date`, e.target.value)} disabled={busy} aria-invalid={invalidFields || invalidRange} aria-describedby={dateError ? errorId : undefined}/>
              {!form.allDay && <UIInput aria-label={kind === "start" ? "开始时间" : "结束时间"} type="time" step="60" value={inputs[`${kind}Time`]} onChange={e => input(`${kind}Time`, e.target.value)} disabled={busy} aria-invalid={invalidFields || invalidRange} aria-describedby={dateError ? errorId : undefined}/>}
            </div>
          </div>)}
          <div className="cn-event-timezone">{zone} · 本地时间</div>
          {dateError && <p id={errorId} className="cn-event-error" role="alert">{dateError}</p>}
        </section>
        <section className="cn-event-section" aria-label="事件设置">
          <div className="cn-event-row"><label htmlFor={`${formId}-calendar`}>日历</label><div className="cn-event-calendar-controls"><UISelect id={`${formId}-calendar`} aria-label="日历分组" disabled={busy} value={form.calendarId || ""} onChange={e => { const id = e.target.value || null, calendar = calendars.find(c => c.id === id); setForm(f => ({ ...f, calendarId: id, color: calendar?.color || f.color })); }}><option value="">未分组</option>{calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</UISelect>
            <Selector label="事件颜色" isLabelHidden isDisabled={busy} value={form.color} onChange={value=>set("color",value)} options={COLOR_KEYS.map(key=>({value:key,label:EVENT_COLORS[key].label,icon:<span className={cn("cn-event-dot",EVENT_COLORS[key].dot)}/>}))} />
          </div></div>
          <div className="cn-event-row"><label htmlFor={`${formId}-repeat`}>重复</label><UISelect id={`${formId}-repeat`} aria-label="重复规则" disabled={busy} value={form.repeat} onChange={e => set("repeat", e.target.value as RepeatRule)}>{REPEAT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.value === "none" ? "不重复" : o.label}</option>)}</UISelect></div>
          {form.repeat !== "none" && <div className="cn-event-row"><label htmlFor={`${formId}-until`}>截止</label><div><UIInput id={`${formId}-until`} aria-label="重复截止日期" type="date" disabled={busy} value={inputs.repeatUntil} onChange={e => input("repeatUntil", e.target.value)} aria-invalid={invalidRepeat}/><span className="cn-event-hint">留空为持续重复</span></div></div>}
          <div className="cn-event-row"><label htmlFor={`${formId}-reminder`}>提醒</label><UISelect id={`${formId}-reminder`} aria-label="提醒时间" disabled={busy} value={form.reminderMinutes === null ? "" : String(form.reminderMinutes)} onChange={e => set("reminderMinutes", e.target.value === "" ? null : Number(e.target.value))}>{REMINDER_OPTIONS.map(o => <option key={String(o.value)} value={o.value === null ? "" : o.value}>{o.value === null ? "不提醒" : o.label}</option>)}</UISelect></div>
        </section>
        <Collapsible className="cn-event-details" defaultIsOpen={hasDetails} trigger="地点、参与人和备注"><div className="cn-event-details-body">
          <label htmlFor={`${formId}-location`}>地点<UIInput id={`${formId}-location`} value={form.location} onChange={e => set("location", e.target.value)} placeholder="添加地点" disabled={busy}/></label>
          <label htmlFor={`${formId}-attendees`}>参与人<UIInput id={`${formId}-attendees`} value={form.attendees} onChange={e => set("attendees", e.target.value)} placeholder="姓名或邮箱，用逗号分隔" disabled={busy}/><span className="cn-event-hint">仅记录参与人，不会发送邀请。</span></label>
          <label htmlFor={`${formId}-description`}>备注<UITextarea id={`${formId}-description`} rows={3} value={form.description} onChange={e => set("description", e.target.value)} placeholder="添加说明或相关链接" disabled={busy}/></label>
        </div></Collapsible>
        {saveError && <div className="cn-event-error" role="alert">{saveError}</div>}
      </div>
      <footer className="cn-event-footer"><div>{onDelete && !isNew && <UIButton type="button" className="cn-event-delete" onClick={() => void handleDelete()} disabled={busy}>{deleting ? <Loader2 size={15} className="animate-spin"/> : <Trash2 size={15}/>}删除事件</UIButton>}</div><div className="cn-event-footer-actions"><UIButton type="button" className="cn-event-cancel" onClick={safeClose} disabled={busy}>取消</UIButton><UIButton type="submit" className="cn-event-save" disabled={busy || invalid}>{saving && <Loader2 size={15} className="animate-spin"/>}{saving ? "保存中…" : "保存"}</UIButton></div></footer>
    </form>
  </Dialog>;
}
