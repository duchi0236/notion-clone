"use client";
import {HStack,VStack} from '@astryxdesign/core/Stack';
import {Card} from '@astryxdesign/core/Card';
import {UIButton} from '@/components/clawnote/ui/controls';

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { localTimeAtMinute, passedDragThreshold } from "./time-grid-utils";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { resolveColorKey } from "./colors";
import type { Occurrence } from "./types";
import { WEEKDAYS, fmtHour, fmtTime, isSameDay, isToday, startOfDay } from "./dates";

// Format a minute-of-day offset as a HH:MM label for drag previews.
function fmtMin(min: number) {
  const clamped = Math.max(0, Math.min(DAY_MIN, Math.round(min)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const HOUR_H = 48; // px per hour
const SNAP_MIN = 15;
const DAY_MIN = 24 * 60;

type PointerDrag = { originX: number; originY: number; active: boolean };
type DragState =
  | { mode: "create"; dayIndex: number; anchorMin: number; curMin: number }
  | ({ mode: "move"; key: string; dayIndex: number; offsetMin: number; durationMin: number; curStartMin: number } & PointerDrag)
  | ({ mode: "resize"; key: string; dayIndex: number; startMin: number; curEndMin: number } & PointerDrag);

function minutesOfDay(d: Date) {
  return d.getHours() * 60 + d.getMinutes();
}

function snap(min: number) {
  return Math.round(min / SNAP_MIN) * SNAP_MIN;
}

// Lay out overlapping timed events into side-by-side columns.
function layoutColumns(occs: Occurrence[]) {
  const sorted = [...occs].sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());
  const result = new Map<string, { col: number; cols: number }>();
  let cluster: Occurrence[] = [];
  let clusterEnd = 0;

  const flush = () => {
    const cols: Occurrence[][] = [];
    for (const occ of cluster) {
      let placed = false;
      for (let i = 0; i < cols.length; i += 1) {
        const last = cols[i][cols[i].length - 1];
        if (last.end.getTime() <= occ.start.getTime()) {
          cols[i].push(occ);
          result.set(occ.key, { col: i, cols: 0 });
          placed = true;
          break;
        }
      }
      if (!placed) {
        cols.push([occ]);
        result.set(occ.key, { col: cols.length - 1, cols: 0 });
      }
    }
    for (const occ of cluster) {
      const r = result.get(occ.key)!;
      r.cols = cols.length;
    }
    cluster = [];
  };

  for (const occ of sorted) {
    if (cluster.length && occ.start.getTime() >= clusterEnd) flush();
    cluster.push(occ);
    clusterEnd = Math.max(clusterEnd, occ.end.getTime());
  }
  flush();
  return result;
}

export function TimeGridView({
  days,
  occurrences,
  onCreateRange,
  onOpen,
  onUpdate,
}: {
  days: Date[];
  occurrences: Occurrence[];
  onCreateRange: (start: Date, end: Date) => void;
  onOpen: (occ: Occurrence) => void;
  onUpdate: (occ: Occurrence, start: Date, end: Date) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const colRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  function updateDrag(next: DragState | null) {
    dragRef.current = next;
    setDrag(next);
  }
  const reduced = useReducedMotion();

  // Scroll to ~8am on mount.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 7 * HOUR_H;
  }, []);

  const allDay = occurrences.filter((o) => o.event.allDay);
  const timed = occurrences.filter((o) => !o.event.allDay);

  function yToMinutes(dayIndex: number, clientY: number) {
    const el = colRefs.current[dayIndex];
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const min = ((clientY - rect.top) / HOUR_H) * 60;
    return Math.max(0, Math.min(DAY_MIN, snap(min)));
  }

  function dayIndexFromX(clientX: number) {
    for (let i = 0; i < colRefs.current.length; i += 1) {
      const el = colRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) return i;
    }
    return null;
  }

  useEffect(() => {
    if (!drag) return;
    function onMove(e: MouseEvent) {
      const d = dragRef.current;
      if (!d) return;
      if (d.mode !== "create" && !d.active && !passedDragThreshold(d.originX, d.originY, e.clientX, e.clientY)) return;
      if (d.mode === "create") {
        updateDrag({ ...d, curMin: yToMinutes(d.dayIndex, e.clientY) });
      } else if (d.mode === "move") {
        const idx = dayIndexFromX(e.clientX) ?? d.dayIndex;
        const top = yToMinutes(idx, e.clientY) - d.offsetMin;
        updateDrag({ ...d, active: true, dayIndex: idx, curStartMin: Math.max(0, Math.min(DAY_MIN - d.durationMin, snap(top))) });
      } else if (d.mode === "resize") {
        updateDrag({ ...d, active: true, curEndMin: Math.max(d.startMin + SNAP_MIN, yToMinutes(d.dayIndex, e.clientY)) });
      }
    }
    function onUp() {
      const d = dragRef.current;
      if (d && (d.mode === "create" || d.active)) {
        suppressClickRef.current = d.mode !== "create";
        commit(d);
      }
      updateDrag(null);
    }
    function onCancel(e: KeyboardEvent) {
      if (e.key === "Escape") { updateDrag(null); suppressClickRef.current = false; }
    }
    window.addEventListener("keydown", onCancel);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("keydown", onCancel);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.mode]);

  function commit(d: DragState) {
    if (d.mode === "create") {
      const a = Math.min(d.anchorMin, d.curMin);
      const b = Math.max(d.anchorMin, d.curMin);
      const day = days[d.dayIndex];
      const start = localTimeAtMinute(day, a);
      const span = b - a < SNAP_MIN ? a + 60 : b; // click (no drag) → 1h default
      const end = localTimeAtMinute(day, span);
      onCreateRange(start, end);
      return;
    }
    const occ = occurrences.find((o) => o.key === d.key);
    if (!occ) return;
    if (d.mode === "move") {
      const day = days[d.dayIndex];
      const start = localTimeAtMinute(day, d.curStartMin);
      const end = new Date(start.getTime() + d.durationMin * 60000);
      if (start.getTime() !== occ.start.getTime() || end.getTime() !== occ.end.getTime()) onUpdate(occ, start, end);
    } else if (d.mode === "resize") {
      const start = new Date(occ.start);
      const end = localTimeAtMinute(occ.start, d.curEndMin);
      if (start.getTime() !== occ.start.getTime() || end.getTime() !== occ.end.getTime()) onUpdate(occ, start, end);
    }
  }

  const columnLayout = useMemo(() => {
    // Layout per day so overlaps only consider same-day events.
    const perDay = days.map((day) => {
      const dayStart = startOfDay(day).getTime();
      const dayEnd = localTimeAtMinute(day, DAY_MIN).getTime();
      return timed.filter((o) => o.start.getTime() < dayEnd && o.end.getTime() > dayStart);
    });
    return perDay.map((occs) => layoutColumns(occs));
  }, [days, timed]);

  return (
    <VStack gap={0} className="cn-time-grid flex h-full flex-col">
      {/* Header: weekday + date */}
      <HStack gap={0} align="stretch" className="cn-time-header flex pr-3">
        <div className="w-14 shrink-0" />
        {days.map((day) => {
          const weekend = day.getDay() === 0 || day.getDay() === 6;
          const today = isToday(day);
          return (
            <div key={day.getTime()} className={cn("cn-time-header-col flex-1 py-2 text-center", weekend && "is-weekend")}>
              <div className={cn("cn-time-weekday text-xs", today && "is-today")}>{WEEKDAYS[day.getDay()]}</div>
              <div
                aria-current={today ? "date" : undefined}
                className="cn-time-day mx-auto mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium"
              >
                {day.getDate()}
              </div>
            </div>
          );
        })}
      </HStack>

      {/* All-day row */}
      {allDay.length > 0 && (
        <HStack gap={0} align="stretch" className="cn-time-allday-row flex">
          <div className="cn-time-allday-label flex w-14 shrink-0 items-center justify-end pr-2 text-xs">全天</div>
          {days.map((day) => {
            const dayStart = startOfDay(day).getTime();
            const dayEnd = localTimeAtMinute(day, DAY_MIN).getTime();
            const items = allDay.filter((o) => o.start.getTime() < dayEnd && o.end.getTime() > dayStart);
            return (
              <div key={day.getTime()} className="cn-time-allday-cell flex-1 space-y-1 p-1">
                {items.map((occ) => {
                  const colorKey = resolveColorKey(occ.event.color);
                  return (
                    <UIButton
                      key={occ.key}
                      data-cal-color={colorKey}
                      onClick={() => onOpen(occ)}
                      className="cn-cal-pill is-allday"
                    >
                      <span className="cn-cal-pill-title">{occ.event.title}</span>
                    </UIButton>
                  );
                })}
              </div>
            );
          })}
        </HStack>
      )}

      {/* Scrollable hour grid */}
      <div ref={scrollRef} className="relative flex-1 overflow-y-auto">
        <HStack gap={0} align="stretch" className="flex" style={{ height: 24 * HOUR_H }}>
          {/* Hour labels */}
          <div className="w-14 shrink-0">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="relative" style={{ height: HOUR_H }}>
                <span className="absolute -top-1.5 right-2 text-[10px] text-slate-400">{h === 0 ? "" : fmtHour(h)}</span>
              </div>
            ))}
          </div>

          {/* Day columns */}
          {days.map((day, dayIndex) => {
            const layout = columnLayout[dayIndex];
            const dayOccs = timed.filter((o) => {
              const ds = startOfDay(day).getTime();
              return o.start.getTime() < localTimeAtMinute(day, DAY_MIN).getTime() && o.end.getTime() > ds;
            });
            return (
              <Card padding={0} variant="transparent" data-day-index={dayIndex}
                key={day.getTime()}
                ref={(el) => {
                  colRefs.current[dayIndex] = el;
                }}
                className={cn("cn-time-day-col relative flex-1 cursor-cell", (day.getDay() === 0 || day.getDay() === 6) && "is-weekend")}
                onMouseDown={(e) => {
                  if (e.button !== 0 || e.target !== e.currentTarget) return;
                  const m = yToMinutes(dayIndex, e.clientY);
                  updateDrag({ mode: "create", dayIndex, anchorMin: m, curMin: m });
                }}
              >
                {/* Hour lines */}
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="cn-time-hour-slot pointer-events-none" style={{ height: HOUR_H }} />
                ))}

                {/* Now indicator */}
                {isToday(day) && <NowLine />}

                {/* Create preview */}
                {drag?.mode === "create" && drag.dayIndex === dayIndex && (
                  <div
                    className="pointer-events-none absolute left-1 right-1 overflow-hidden rounded bg-blue-400/40 px-1.5 py-0.5 text-[10px] font-medium text-blue-900 ring-1 ring-blue-500"
                    style={{
                      top: (Math.min(drag.anchorMin, drag.curMin) / 60) * HOUR_H,
                      height: Math.max((Math.abs(drag.curMin - drag.anchorMin) / 60) * HOUR_H, 4),
                    }}
                  >
                    {fmtMin(Math.min(drag.anchorMin, drag.curMin))} – {fmtMin(Math.max(drag.anchorMin, drag.curMin))}
                  </div>
                )}

                {/* Timed events */}
                {dayOccs.map((occ) => {
                  const colorKey = resolveColorKey(occ.event.color);
                  const lay = layout.get(occ.key) ?? { col: 0, cols: 1 };
                  const isDragging = (drag?.mode === "move" || drag?.mode === "resize") && drag.key === occ.key;

                  let startMin = minutesOfDay(occ.start);
                  let endMin = isSameDay(occ.end, day) ? minutesOfDay(occ.end) : DAY_MIN;
                  if (!isSameDay(occ.start, day)) startMin = 0;

                  if (drag?.mode === "move" && drag.key === occ.key) {
                    startMin = drag.curStartMin;
                    endMin = drag.curStartMin + drag.durationMin;
                  } else if (drag?.mode === "resize" && drag.key === occ.key) {
                    endMin = drag.curEndMin;
                  }

                  const widthPct = 100 / lay.cols;
                  const timeLabel = isDragging ? `${fmtMin(startMin)} – ${fmtMin(endMin)}` : fmtTime(occ.start);
                  return (
                    <Card padding={0} variant="transparent" data-event-key={occ.key} data-cal-color={colorKey}
                      key={occ.key}
                      role="button"
                      tabIndex={0}
                      aria-label={`${occ.event.title}，${fmtTime(occ.start)}`}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        suppressClickRef.current = false;
                        const grabMin = yToMinutes(dayIndex, e.clientY);
                        updateDrag({
                          mode: "move",
                          originX: e.clientX, originY: e.clientY, active: false,
                          key: occ.key,
                          dayIndex,
                          offsetMin: grabMin - startMin,
                          durationMin: Math.max(SNAP_MIN, endMin - startMin),
                          curStartMin: startMin,
                        });
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (suppressClickRef.current) { suppressClickRef.current = false; return; }
                        onOpen(occ);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onOpen(occ);
                        }
                      }}
                      className={cn(
                        "cn-cal-time-block group absolute cursor-grab overflow-hidden active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2",
                        !isDragging && !reduced && "transition-[top,height] duration-150",
                        isDragging && "is-dragging",
                      )}
                      style={{
                        top: (startMin / 60) * HOUR_H,
                        height: Math.max(((endMin - startMin) / 60) * HOUR_H, 20),
                        left: `calc(${lay.col * widthPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                      }}
                    >
                      <span className="cn-cal-time-bar" aria-hidden="true" />
                      <div className="cn-cal-time-title truncate font-medium">{occ.event.title}</div>
                      <div className="cn-cal-time-meta truncate">{timeLabel}</div>
                      {/* Resize handle */}
                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          if (e.button !== 0) return;
                          suppressClickRef.current = false;
                          updateDrag({ mode: "resize", key: occ.key, dayIndex, startMin, curEndMin: endMin, originX: e.clientX, originY: e.clientY, active: false });
                        }}
                        className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize items-end justify-center pb-0.5"
                      >
                        <span className="h-0.5 w-5 rounded-full bg-current opacity-0 transition-opacity group-hover:opacity-40" />
                      </div>
                    </Card>
                  );
                })}
              </Card>
            );
          })}
        </HStack>
      </div>
    </VStack>
  );
}

function NowLine() {
  const [min, setMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  useEffect(() => {
    const t = setInterval(() => setMin(new Date().getHours() * 60 + new Date().getMinutes()), 60000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="cn-time-now pointer-events-none absolute inset-x-0 z-10" style={{ top: (min / 60) * HOUR_H }}>
      <div className="relative">
        <div className="cn-time-now-dot" />
        <div className="cn-time-now-line" />
      </div>
    </div>
  );
}
