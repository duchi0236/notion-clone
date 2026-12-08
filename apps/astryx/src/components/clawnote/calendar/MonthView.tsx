"use client";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Card } from "@astryxdesign/core/Card";
import { UIButton } from "@/components/clawnote/ui/controls";

import { DayAgenda } from "./DayAgenda";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { resolveColorKey } from "./colors";
import type { Occurrence } from "./types";
import { MS_DAY, WEEKDAYS, fmtTime, isSameDay, isToday, monthGrid, startOfDay } from "./dates";

export function MonthView({
  anchor,
  occurrences,
  onCreate,
  onOpen,
  onMoveToDay,
  onExpandDay,
}: {
  anchor: Date;
  occurrences: Occurrence[];
  onCreate: (day: Date) => void;
  onOpen: (occ: Occurrence) => void;
  onMoveToDay: (occ: Occurrence, day: Date) => void;
  onExpandDay: (day: Date) => void;
}) {
  const [selectedDay, setSelectedDay] = useState(startOfDay(anchor));
  const [compactViewport, setCompactViewport] = useState(() => (typeof window !== "undefined" ? window.innerWidth < 760 : false));
  useEffect(() => setSelectedDay(startOfDay(anchor)), [anchor]);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 759px)");
    const sync = () => setCompactViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const cells = useMemo(() => monthGrid(anchor), [anchor]);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<number, Occurrence[]>();
    for (const cell of cells) map.set(cell.getTime(), []);
    for (const occ of occurrences) {
      for (const cell of cells) {
        const dayStart = cell.getTime();
        const dayEnd = dayStart + MS_DAY;
        if (occ.start.getTime() < dayEnd && occ.end.getTime() > dayStart) {
          map.get(dayStart)?.push(occ);
        }
      }
    }
    return map;
  }, [cells, occurrences]);

  return (
    <VStack gap={0} className="cn-calendar-month flex h-full flex-col">
      <Grid columns={7} gap={0} className="cn-month-weekdays grid grid-cols-7 text-xs font-medium">
        {WEEKDAYS.map((d, idx) => (
          <div key={d} className={cn("cn-month-weekday", (idx === 0 || idx === 6) && "is-weekend")}>
            {d}
          </div>
        ))}
      </Grid>
      <Grid columns={7} gap={0} className="cn-month-dates grid flex-1 grid-cols-7 grid-rows-6">
        {cells.map((cell) => {
          const inMonth = cell.getMonth() === anchor.getMonth();
          const dayEvents = (byDay.get(cell.getTime()) ?? []).slice(0, 4);
          const total = byDay.get(cell.getTime())?.length ?? 0;
          const draggedOcc = dragKey ? occurrences.find((o) => o.key === dragKey) : undefined;
          const isOrigin = draggedOcc ? startOfDay(draggedOcc.start).getTime() === cell.getTime() : false;
          const isOver = overDay === cell.getTime() && !isOrigin;
          const isWeekend = cell.getDay() === 0 || cell.getDay() === 6;
          const today = isToday(cell);
          const isSelected = isSameDay(selectedDay, cell);
          const dateNum = cell.getDate();
          const dateLabel = dateNum === 1 && !compactViewport ? `${cell.getMonth() + 1}月1日` : String(dateNum);

          return (
            <Card
              padding={0}
              variant="transparent"
              data-day={dateNum}
              data-in-month={inMonth}
              data-today={today ? "true" : undefined}
              data-weekend={isWeekend ? "true" : undefined}
              aria-label={`${cell.getMonth() + 1}月${dateNum}日`}
              key={cell.getTime()}
              onDoubleClick={() => onCreate(cell)}
              onDragOver={(e) => {
                if (dragKey) {
                  e.preventDefault();
                  setOverDay(cell.getTime());
                }
              }}
              onDrop={() => {
                const occ = occurrences.find((o) => o.key === dragKey);
                if (occ && !isOrigin) onMoveToDay(occ, cell);
                setDragKey(null);
                setOverDay(null);
              }}
              className={cn(
                "cn-month-cell group min-h-0 text-left focus-visible:relative focus-visible:z-10",
                !inMonth && "is-out-month",
                isWeekend && "is-weekend",
                today && "is-today",
                isSelected && !today && "is-selected",
                isOver && "is-drop-over",
              )}
            >
              <HStack gap={1} justify="between" className="cn-month-day-heading flex items-center justify-between">
                <UIButton
                  onClick={() => onCreate(cell)}
                  aria-label="新建事件"
                  className="cn-month-add-btn hidden h-5 w-5 items-center justify-center rounded group-hover:flex group-focus-within:flex [@media(hover:none)]:flex"
                  title="新建事件"
                >
                  +
                </UIButton>
                <UIButton
                  onClick={() => {
                    setSelectedDay(cell);
                    if (window.matchMedia("(min-width:760px)").matches) onExpandDay(cell);
                  }}
                  aria-label={`${cell.getMonth() + 1}月${dateNum}日，${total}个事件`}
                  aria-pressed={selectedDay.getTime() === cell.getTime()}
                  aria-current={today ? "date" : undefined}
                  className={cn(
                    "cn-month-day-number",
                    dateNum === 1 && !today && "is-first-of-month",
                    !inMonth && "is-muted",
                  )}
                >
                  {dateLabel}
                </UIButton>
              </HStack>
              <VStack gap={0.5} className={cn("cn-month-events mt-0.5 space-y-0.5", !inMonth && "opacity-65")}>
                {dayEvents.map((occ) => {
                  const colorKey = resolveColorKey(occ.event.color);
                  return (
                    <UIButton
                      key={occ.key}
                      draggable
                      data-cal-color={colorKey}
                      onDragStart={() => setDragKey(occ.key)}
                      onDragEnd={() => {
                        setDragKey(null);
                        setOverDay(null);
                      }}
                      onClick={() => onOpen(occ)}
                      className={cn(
                        "cn-cal-pill",
                        occ.event.allDay && "is-allday",
                        dragKey && "[&_*]:pointer-events-none",
                      )}
                    >
                      {!occ.event.allDay && <span className="cn-cal-pill-bar" aria-hidden="true" />}
                      <span className="cn-cal-pill-title">{occ.event.title}</span>
                      {!occ.event.allDay && <span className="cn-cal-pill-time">{fmtTime(occ.start)}</span>}
                    </UIButton>
                  );
                })}
                {total > dayEvents.length && (
                  <UIButton
                    onClick={() => onExpandDay(startOfDay(cell))}
                    className="cn-cal-more-btn"
                  >
                    还有 {total - dayEvents.length} 项
                  </UIButton>
                )}
              </VStack>
            </Card>
          );
        })}
      </Grid>
      <DayAgenda
        day={selectedDay}
        onCreate={() => onCreate(selectedDay)}
        items={(byDay.get(selectedDay.getTime()) ?? []).map((occ) => ({
          id: occ.key,
          title: occ.event.title,
          detail: occ.event.allDay ? "全天" : `${fmtTime(occ.start)} – ${fmtTime(occ.end)}`,
          onOpen: () => onOpen(occ),
        }))}
      />
    </VStack>
  );
}
