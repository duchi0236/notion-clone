/** A minute offset in the displayed local day, including 24:00 as next midnight. */
export function localTimeAtMinute(day: Date, minute: number): Date {
  const value = new Date(day);
  value.setHours(0, 0, 0, 0);
  value.setMinutes(Math.max(0, Math.min(1440, Math.round(minute))));
  return value;
}

/** A click must never become a reschedule, even when the pointer jitters. */
export function passedDragThreshold(startX: number, startY: number, x: number, y: number): boolean {
  return Math.hypot(x - startX, y - startY) >= 4;
}

/** Date-only inputs describe local calendar days, not UTC midnight. */
export function readCalendarInput(value: string, fallback: Date, allDay: boolean, endOfAllDay = false): Date {
  if (!allDay) {
    const result = new Date(value);
    return Number.isNaN(result.getTime()) ? fallback : result;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return fallback;
  const [, year, month, day] = match.map(Number);
  const result = new Date(year, month - 1, day);
  if (result.getFullYear() !== year || result.getMonth() !== month - 1 || result.getDate() !== day) return fallback;
  if (endOfAllDay) result.setHours(23, 59, 59, 999);
  return result;
}
