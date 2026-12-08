"use client";
import {Grid} from '@astryxdesign/core/Grid';
import {HStack,VStack} from '@astryxdesign/core/Stack';
import {UIButton} from '@/components/clawnote/ui/controls';

import { useMemo } from "react";
import { CalendarDays, FileText } from "lucide-react";

const BAR_COLORS = ["#5f5e5b", "#c96442", "#448361", "#b4822c", "#8a6d8d", "#9a7b63"];
import type { Field, Row } from "./types";
import { primaryField } from "./types";
import { Select } from "./Select";
import { buildGanttLayout } from "./gantt-layout";

const DAY_WIDTH = 40;
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export function GanttView({ rows, schema, startFieldId, endFieldId, onSetStartField, onSetEndField, onOpenRecord, fixedFields = false }: {
  rows: Row[]; schema: Field[]; startFieldId: string | null | undefined; endFieldId: string | null | undefined;
  fixedFields?: boolean;
  onSetStartField: (id: string) => void; onSetEndField: (id: string) => void; onOpenRecord: (rowId: string) => void;
}) {
  const dateFields = schema.filter(field => field.type === "date");
  const startField = dateFields.find(field => field.id === startFieldId) ?? dateFields[0] ?? null;
  const endField = dateFields.find(field => field.id === endFieldId) ?? null;
  const primary = primaryField(schema);
  const { days, items, scheduledCount } = useMemo(() => buildGanttLayout(rows, startField?.id ?? "", endField?.id), [rows, startField?.id, endField?.id]);
  const weeks: { key: string; label: string; count: number }[] = [];
  for (const date of days) {
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    const key = dayKey(start);
    if (weeks.at(-1)?.key === key) weeks[weeks.length - 1].count++;
    else weeks.push({ key, label: `${start.getMonth() + 1}月${start.getDate()}日 – ${end.getMonth() + 1}月${end.getDate()}日`, count: 1 });
  }
  if (!startField) return <VStack gap={2} align="center" justify="center" className="cn-gantt-empty"><CalendarDays size={24} /><strong>为甘特视图选择日期字段</strong><p>当前数据表没有日期字段。添加后即可按真实日期展示记录。</p></VStack>;
  const today = dayKey(new Date());
  const nameOf = (row: Row) => String(row.data[primary.id] ?? "未命名记录");
  return <section className="cn-gantt" aria-label="甘特时间轴">
    <HStack gap={4} wrap="wrap" className="cn-gantt-fields">
      <label>开始 {fixedFields ? <span>{startField.name}</span> : <Select ariaLabel="甘特开始日期字段" value={startField.id} onChange={onSetStartField} options={dateFields.map(field => ({ value: field.id, label: field.name }))} triggerClassName="py-1 text-xs" />}</label>
      <label>结束 {fixedFields ? <span>{endField?.name ?? "单天"}</span> : <Select ariaLabel="甘特结束日期字段" value={endField?.id ?? ""} onChange={onSetEndField} options={[{ value: "", label: "单天" }, ...dateFields.map(field => ({ value: field.id, label: field.name }))]} triggerClassName="py-1 text-xs" />}</label>
      <span className="cn-gantt-summary">{scheduledCount} 已排期 · {items.length - scheduledCount} 未排期</span>
    </HStack>
    <div className="cn-gantt-scroll" tabIndex={0} aria-label="横向滚动查看甘特日期">
      <div className="cn-gantt-sheet" style={{ "--gantt-days-width": `${days.length * DAY_WIDTH}px`, "--gantt-day-count": days.length } as React.CSSProperties}>
        <Grid gap={0} className="cn-gantt-heading">
          <HStack gap={2} align="end" className="cn-gantt-name-heading">任务名称 <small>{items.length}</small></HStack>
          <VStack gap={0} className="cn-gantt-axis">
            <HStack gap={0} className="cn-gantt-months">{weeks.map(week => <span key={week.key} style={{ width: week.count * DAY_WIDTH }} title={week.label}>{week.count >= 4 ? week.label : ""}</span>)}</HStack>
            <Grid columns={days.length} gap={0} className="cn-gantt-days">{days.map(date => <span key={dayKey(date)} data-today={dayKey(date) === today} data-weekend={date.getDay() === 0 || date.getDay() === 6}><small>{["日", "一", "二", "三", "四", "五", "六"][date.getDay()]}</small>{date.getDate()}</span>)}</Grid>
          </VStack>
        </Grid>
        {!items.length && <VStack gap={2} align="center" justify="center" className="cn-gantt-empty"><FileText size={22} /><strong>当前视图没有记录</strong><p>检查筛选条件，或返回表格添加记录。</p></VStack>}
        {items.map((item, index) => {
          const color = BAR_COLORS[index % BAR_COLORS.length];
          const scheduled = Boolean(item.start && item.end);
          return <Grid gap={0} key={item.row.id} className="cn-gantt-row">
            <UIButton className="cn-gantt-name" title={nameOf(item.row)} aria-label={`打开记录：${nameOf(item.row)}`} onClick={() => onOpenRecord(item.row.id)}><span className="cn-gantt-dot" style={{ background: color }} /><span>{nameOf(item.row)}</span></UIButton>
            <div className="cn-gantt-track">
              <div className="cn-gantt-grid">
                {days.map(date => <span key={dayKey(date)} className="cn-gantt-day-cell" data-today={dayKey(date) === today} data-weekend={date.getDay() === 0 || date.getDay() === 6} />)}
              </div>
              {scheduled ? <UIButton type="button" isIconOnly icon={<span aria-hidden="true" />} className="cn-gantt-bar" onClick={() => onOpenRecord(item.row.id)} style={{ left: item.offset * DAY_WIDTH + 4, width: Math.max(item.span * DAY_WIDTH - 8, 18), background: color }} aria-label={`${nameOf(item.row)}，${dayKey(item.start!)}至${dayKey(item.end!)}${item.reversed ? "，结束早于开始，按单天显示" : ""}`} title={`${nameOf(item.row)} · ${dayKey(item.start!)} - ${dayKey(item.end!)}`} /> : <UIButton className="cn-gantt-unscheduled" onClick={() => onOpenRecord(item.row.id)}>未设置{startField.name} · 打开记录</UIButton>}
            </div>
          </Grid>;
        })}
      </div>
    </div>
    <div className="cn-gantt-footer">{scheduledCount ? "日期条包含起止当天；点击记录查看全部字段。" : "记录尚未设置日期。补全真实日期后显示任务条，当前不会推断排程。"}</div>
  </section>;
}
