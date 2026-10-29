/** Strict local date/time parsing. Incomplete fields stay editable instead of reverting to old values. */
export function eventDateTime(date: string, time: string, allDay: boolean, end = false): Date | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const clock = /^(\d{2}):(\d{2})$/.exec(time);
  if (!day || (!allDay && !clock)) return null;
  const [, y, m, d] = day.map(Number), h = allDay ? 0 : Number(clock![1]), min = allDay ? 0 : Number(clock![2]);
  if (y < 100 || m < 1 || m > 12 || d < 1 || d > 31 || h > 23 || min > 59) return null;
  const value = new Date(y, m - 1, d, h, min, 0, 0);
  if (value.getFullYear() !== y || value.getMonth() !== m - 1 || value.getDate() !== d || value.getHours() !== h || value.getMinutes() !== min) return null;
  if (allDay && end) value.setHours(23, 59, 59, 999);
  return value;
}
