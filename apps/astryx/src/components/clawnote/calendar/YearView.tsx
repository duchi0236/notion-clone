"use client";
import { Grid } from '@astryxdesign/core/Grid';
import { Card } from '@astryxdesign/core/Card';
import { UIButton } from '@/components/clawnote/ui/controls';
import { cn } from '@/lib/utils';

import { MONTHS, isToday, miniMonthGrid, startOfDay } from "./dates";

const MINI_WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

export function YearView({
  year,
  eventDays,
  onSelectDay,
  onSelectMonth,
}: {
  year: number;
  eventDays: Set<number>; // day-start timestamps that have at least one event
  onSelectDay: (day: Date) => void;
  onSelectMonth: (month: number) => void;
}) {
  return (
    <Grid columns={{minWidth:220,max:4}} gap={6} className="cn-calendar-year h-full overflow-y-auto p-6">
      {Array.from({ length: 12 }, (_, month) => (
        <Card padding={3} variant="transparent" className="cn-year-month" key={month}>
          <UIButton
            onClick={() => onSelectMonth(month)}
            className={cn(
              "cn-year-month-label mb-1 text-sm font-semibold hover:underline",
              year === new Date().getFullYear() && month === new Date().getMonth() && "is-current-month",
            )}
          >
            {MONTHS[month]}
          </UIButton>
          <Grid columns={7} gap={0} className="grid grid-cols-7 text-center text-[10px] text-slate-400">
            {MINI_WEEKDAYS.map((d) => (
              <div key={d} className="py-0.5">
                {d}
              </div>
            ))}
          </Grid>
          <Grid columns={7} gap={0} className="grid grid-cols-7 text-center text-[11px]">
            {miniMonthGrid(year, month).map((day, i) => {
              if (!day) return <div key={i} />;
              const has = eventDays.has(startOfDay(day).getTime());
              return (
                <UIButton
                  key={i}
                  onClick={() => onSelectDay(day)}
                  aria-current={isToday(day) ? "date" : undefined}
                  className="cn-year-day relative mx-auto my-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-100"
                >
                  {day.getDate()}
                  {has && !isToday(day) && (
                    <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-slate-400" />
                  )}
                </UIButton>
              );
            })}
          </Grid>
        </Card>
      ))}
    </Grid>
  );
}
