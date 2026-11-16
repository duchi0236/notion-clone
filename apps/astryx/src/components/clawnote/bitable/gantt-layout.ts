import type { Row } from "./types";

export function parseLocalDay(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

export function calendarDayDiff(start: Date, end: Date): number {
  return (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000;
}

export function buildGanttLayout(rows: Row[], startId: string, endId?: string | null, today = new Date()) {
  const items = rows.map(row => {
    const start = parseLocalDay(row.data[startId]);
    const parsedEnd = endId ? parseLocalDay(row.data[endId]) : null;
    const reversed = Boolean(start && parsedEnd && parsedEnd < start);
    const end = start ? (parsedEnd && parsedEnd >= start ? parsedEnd : start) : null;
    return { row, start, end, reversed };
  });
  const scheduled = items.filter(item => item.start && item.end);
  const min = scheduled.length ? new Date(Math.min(...scheduled.map(item => item.start!.getTime()))) : new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
  const max = scheduled.length ? new Date(Math.max(...scheduled.map(item => item.end!.getTime()))) : new Date(min.getFullYear(), min.getMonth(), min.getDate() + 13);
  if (scheduled.length) { min.setDate(min.getDate() - 1); max.setDate(max.getDate() + 2); }
  const count = calendarDayDiff(min, max) + 1;
  const days = Array.from({ length: count }, (_, i) => new Date(min.getFullYear(), min.getMonth(), min.getDate() + i));
  return { days, items: items.map(item => ({ ...item, offset: item.start ? calendarDayDiff(min, item.start) : 0, span: item.start && item.end ? calendarDayDiff(item.start, item.end) + 1 : 0 })), scheduledCount: scheduled.length };
}
