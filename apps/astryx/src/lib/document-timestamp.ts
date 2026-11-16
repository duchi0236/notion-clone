/** Display the last server-confirmed save, consistently in the workspace's Shanghai time zone. */
export function formatDocumentTimestamp(value?: string | null): string {
  if (!value) return "尚未保存";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "时间不可用";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23", timeZone: "Asia/Shanghai",
  }).format(date);
}
