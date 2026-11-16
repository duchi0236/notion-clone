import { UIButton,UISelect } from '@/components/clawnote/ui/controls';
import { Table,TableBody,TableCell,TableHeader,TableRow } from "@astryxdesign/core/Table";
"use client";
import {Badge} from '@astryxdesign/core/Badge';
import {Grid} from '@astryxdesign/core/Grid';
import {HStack,VStack} from '@astryxdesign/core/Stack';

import { formatDateTime } from "@/lib/utils";
import { ArrowUpRight,CalendarDays,ChevronDown,ChevronLeft,ChevronRight } from "lucide-react";
import { useEffect,useRef,useState,type CSSProperties } from "react";
import { calendarDayDiff as dayOffset,parseLocalDay } from "../bitable/gantt-layout";
import type { Row } from "../bitable/types";

const workspaceDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
});

function todayInWorkspace() {
  const parts = Object.fromEntries(workspaceDate.formatToParts().map(part => [part.type, part.value]));
  return new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
}

function addDays(day: Date, offset: number) {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + offset);
}

function monday(day: Date) {
  return addDays(day, -((day.getDay() + 6) % 7));
}

function dateKey(day: Date) {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

type ScheduledRow = { row: Row; start: Date; end: Date; reversed: boolean };

function nearestScheduledDay(scheduled: ScheduledRow[], day: Date) {
  let nearest = day;
  let distance = Infinity;
  for (const item of scheduled) {
    const closest = day < item.start ? item.start : day > item.end ? item.end : day;
    const offset = Math.abs(dayOffset(day, closest));
    if (offset < distance) {
      distance = offset;
      nearest = closest;
    }
  }
  return nearest;
}

const rowTitle = (row: Row) => String(row.data.title ?? "未命名阶段");
const rowStatus = (row: Row) => String(row.data.status ?? "");

export function ProductionSchedule({ rows, statusLabel, onOpenStage }: {
  rows: Row[];
  statusLabel: Record<string, string>;
  onOpenStage: (rowId: string) => void;
}) {
  const scheduled: ScheduledRow[] = [];
  const unscheduled: Row[] = [];
  for (const row of rows) {
    const start = parseLocalDay(row.data.planned_start);
    if (!start) {
      unscheduled.push(row);
      continue;
    }
    const plannedEnd = parseLocalDay(row.data.planned_end);
    const reversed = plannedEnd !== null && plannedEnd < start;
    scheduled.push({ row, start, end: plannedEnd && !reversed ? plannedEnd : start, reversed });
  }

  const today = todayInWorkspace();
  const [period, setPeriod] = useState(() => {
    const thisWeek = monday(today);
    return scheduled.some(item => item.end >= thisWeek && item.start < addDays(thisWeek, 7))
      ? thisWeek : monday(nearestScheduledDay(scheduled, today));
  });
  const [dayCount, setDayCount] = useState(7);
  const [expanded, setExpanded] = useState(false);
  const [todayRequest, setTodayRequest] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLTableCellElement>(null);
  const todayIndex = dayOffset(period, today);
  const days = Array.from({ length: dayCount }, (_, index) => addDays(period, index));
  const visible = scheduled.filter(item => dayOffset(period, item.end) >= 0 && dayOffset(period, item.start) < dayCount);
  const visibleUnscheduled = expanded ? unscheduled : unscheduled.slice(0, 1);
  const months: { title: string; key: string; span: number }[] = [];
  for (const day of days) {
    const key = `${day.getFullYear()}-${day.getMonth()}`;
    const previous = months.at(-1);
    if (previous?.key === key) previous.span++;
    else months.push({ title: `${day.getFullYear()} 年 ${day.getMonth() + 1} 月`, key, span: 1 });
  }

  useEffect(() => {
    const scroll = scrollRef.current;
    const current = todayRef.current;
    if (!scroll) return;
    scroll.scrollLeft = 0;
    if (!current) return;
    const fixedWidth = [...scroll.querySelectorAll("thead .cn-production-gantt-fixed")]
      .reduce((width, cell) => width + cell.getBoundingClientRect().width, 0);
    const currentBounds = current.getBoundingClientRect();
    const scrollBounds = scroll.getBoundingClientRect();
    if (currentBounds.right > scrollBounds.right) {
      scroll.scrollLeft = currentBounds.left - scrollBounds.left - fixedWidth;
    }
  }, [period, dayCount, todayRequest]);

  function goToToday() {
    setPeriod(monday(today));
    setTodayRequest(value => value + 1);
  }

  return (
    <VStack as="section" gap={0} className="cn-production-schedule" aria-labelledby="production-schedule-title">
      <HStack as="header" gap={3} justify="between" wrap="wrap" className="cn-production-panel-header cn-production-schedule-header">
        <div>
          <h2 id="production-schedule-title">计划甘特</h2>
          <p>{scheduled.length} 已排期 <span aria-hidden="true">·</span> {unscheduled.length} 未排期</p>
        </div>
        <HStack gap={2} wrap="wrap" className="cn-production-gantt-controls">
          <div className="cn-production-gantt-pagination" aria-label="切换排期时段">
            <UIButton type="button" className="cn-production-button" aria-label="上一时段" onClick={() => setPeriod(day => addDays(day, -dayCount))}><ChevronLeft size={15} aria-hidden="true" /></UIButton>
            <UIButton type="button" className="cn-production-button" aria-label="下一时段" onClick={() => setPeriod(day => addDays(day, dayCount))}><ChevronRight size={15} aria-hidden="true" /></UIButton>
          </div>
          <label className="cn-production-gantt-view">
            <CalendarDays size={15} aria-hidden="true" />
            <UISelect aria-label="排期视图" value={dayCount} onChange={event => setDayCount(Number(event.target.value))}>
              <option value={7}>周视图</option>
              <option value={14}>双周视图</option>
            </UISelect>
            <ChevronDown size={13} aria-hidden="true" />
          </label>
          <UIButton type="button" className="cn-production-button" onClick={goToToday}>今天</UIButton>
        </HStack>
      </HStack>

      <div className="cn-production-gantt-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="甘特时间轴，可滚动查看日期">
        <Table className="cn-production-gantt-table" style={{ "--production-gantt-days": dayCount } as CSSProperties}>
          <caption className="sr-only">计划甘特，{dateKey(period)} 至 {dateKey(days[days.length - 1])}</caption>
          <colgroup><col className="cn-production-gantt-phase-col" /><col className="cn-production-gantt-status-col" /></colgroup>
          <colgroup span={dayCount} />
          <TableHeader>
            <TableRow>
              <th scope="col" rowSpan={2} className="cn-production-gantt-fixed cn-production-gantt-phase">阶段</th>
              <th scope="col" rowSpan={2} className="cn-production-gantt-fixed cn-production-gantt-status">状态</th>
              {months.map(month => <th key={month.key} colSpan={month.span} className="cn-production-gantt-month"><span>{month.title}</span></th>)}
            </TableRow>
            <TableRow>
              {days.map((day, index) => (
                <th key={dateKey(day)} scope="col" className="cn-production-gantt-day"
                  ref={index === todayIndex ? todayRef : undefined}
                  data-weekend={day.getDay() === 0 || day.getDay() === 6}
                  aria-current={index === todayIndex ? "date" : undefined}>
                  <time dateTime={dateKey(day)} title={dateKey(day)}>{String(day.getDate()).padStart(2, "0")}</time>
                  {index === todayIndex && <span>今天</span>}
                </th>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map(({ row, start, end, reversed }) => {
              const first = dayOffset(period, start);
              const last = dayOffset(period, end);
              const status = rowStatus(row);
              const title = rowTitle(row);
              const label = `${title}，${dateKey(start)} 至 ${dateKey(end)}${reversed ? "，结束早于开始，按单日显示" : ""}`;
              return (
                <TableRow key={row.id}>
                  <th scope="row" className="cn-production-gantt-fixed cn-production-gantt-phase">
                    <UIButton type="button" title={title} onClick={() => onOpenStage(row.id)}>{title}</UIButton>
                  </th>
                  <TableCell className="cn-production-gantt-fixed cn-production-gantt-status">
                    <Badge variant={status === "accepted" ? "green" : status === "in_progress" ? "blue" : "neutral"} label={statusLabel[status] ?? (status || "未知")} className="cn-production-badge" data-state={status}/>
                  </TableCell>
                  <TableCell colSpan={dayCount} className="cn-production-gantt-timeline">
                    <Grid columns={dayCount} gap={0} className="cn-production-gantt-track">
                      {days.map((day, index) => <span key={dateKey(day)} className="cn-production-gantt-cell" aria-hidden="true"
                        style={{ gridColumn: index + 1 }}
                        data-weekend={day.getDay() === 0 || day.getDay() === 6} data-today={index === todayIndex} />)}
                      <UIButton type="button" className="cn-production-gantt-bar" data-state={status} data-clipped-start={first < 0}
                        data-clipped-end={last >= dayCount} aria-label={label} title={label}
                        style={{ gridColumn: `${Math.max(0, first) + 1} / ${Math.min(dayCount - 1, last) + 2}` }}
                        onClick={() => onOpenStage(row.id)}>{title}</UIButton>
                    </Grid>
                  </TableCell>
                </TableRow>
              );
            })}
            {visible.length === 0 && (
              <TableRow><TableCell colSpan={dayCount + 2} className="cn-production-gantt-empty-cell">
                <div className="cn-production-gantt-empty">
                  <CalendarDays size={18} aria-hidden="true" />
                  <div>
                    <strong>{scheduled.length ? "这个时段暂无排期" : "暂无计划日期"}</strong>
                    {!scheduled.length && <p>设置阶段的计划开始日期后，时间条会显示在这里。</p>}
                  </div>
                  {scheduled.length > 0 && <UIButton type="button" className="cn-production-button" onClick={() => setPeriod(monday(nearestScheduledDay(scheduled, period)))}>跳到最近排期</UIButton>}
                </div>
              </TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {unscheduled.length > 0 && (
        <section className="cn-production-unscheduled" aria-labelledby="production-unscheduled-title">
          <HStack as="header" gap={3} justify="between" wrap="wrap" className="cn-production-panel-header">
            <h3 id="production-unscheduled-title">未排期阶段 <small>{unscheduled.length}</small></h3>
            {unscheduled.length > 1 && <UIButton type="button" className="cn-production-unscheduled-toggle" aria-expanded={expanded}
              aria-controls="production-unscheduled-list" onClick={() => setExpanded(value => !value)}>
              {expanded ? "收起" : "查看全部"} <ChevronRight size={14} aria-hidden="true" />
            </UIButton>}
          </HStack>
          <ul id="production-unscheduled-list">
            {visibleUnscheduled.map(row => {
              const status = rowStatus(row);
              const actualEnd = row.data.actual_end;
              const actualStart = row.data.actual_start;
              const evidence = row.data.evidence;
              return (
                <li key={row.id}>
                  <UIButton type="button" className="cn-production-schedule-row" onClick={() => onOpenStage(row.id)}>
                    <strong>{rowTitle(row)}</strong>
                    <Badge variant={status === "accepted" ? "green" : status === "in_progress" ? "blue" : "neutral"} label={statusLabel[status] ?? (status || "未知")} className="cn-production-badge" data-state={status}/>
                    <span className="cn-production-schedule-actual">
                      {typeof actualEnd === "string" ? `${formatDateTime(actualEnd)} 完成`
                        : typeof actualStart === "string" ? `${formatDateTime(actualStart)} 开始` : ""}
                    </span>
                    <span className="cn-production-schedule-evidence">{evidence && evidence !== "0/0" ? `验收 ${evidence}` : "未声明用例"}</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </UIButton>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </VStack>
  );
}
