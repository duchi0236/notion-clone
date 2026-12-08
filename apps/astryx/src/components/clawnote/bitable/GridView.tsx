"use client";
import { UIButton } from '@/components/clawnote/ui/controls';
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Selector } from "@astryxdesign/core/Selector";
import { Table,TableBody,TableCell,TableFooter,TableHeader,TableHeaderCell,TableRow } from "@astryxdesign/core/Table";
import { Fragment } from "react";

import { cn } from "@/lib/utils";
import { Check,ChevronDown,Maximize2,Plus,Sigma } from "lucide-react";
import { useCallback,useRef,useState } from "react";
import { CellInput,CellValue,fieldIcon } from "./Cell";
import { cellValue,FORMAT_TINTS,matchFormats } from "./fieldMeta";
import { AGG_LABELS,aggOptions,aggregate,fieldScalar } from "./formula";
import type { AggType,BitableContext,Field,FormatRule,Row } from "./types";

type Props = {
  fields: Field[]; // visible fields, ordered
  rows: Row[]; // already filtered + sorted
  ctx: BitableContext;
  schema: Field[]; // full schema (for lookup)
  groupField?: Field | null; // grid 行分组字段
  aggregations?: Record<string, AggType>;
  formats?: FormatRule[]; // 条件格式规则（view.formats）
  onUpdateCell: (rowId: string, fieldId: string, value: unknown) => void;
  onAddRow: () => void;
  onOpenRecord: (rowId: string) => void;
  onAddField: () => void;
  onEditField: (fieldId: string) => void;
  onResizeField: (fieldId: string, width: number) => void;
  onSetAgg: (fieldId: string, agg: AggType) => void;
  onPickLink: (rowId: string, field: Field) => void;
};

const ROW_NO_W = 56;
const READONLY_TYPES = ["lookup", "formula", "autoNumber", "createdTime", "modifiedTime", "createdBy", "modifiedBy"];

export function GridView({
  fields,
  rows,
  ctx,
  schema,
  groupField,
  aggregations,
  formats,
  onUpdateCell,
  onAddRow,
  onOpenRecord,
  onAddField,
  onEditField,
  onResizeField,
  onSetAgg,
  onPickLink,
}: Props) {
  const [editing, setEditing] = useState<{ rowId: string; fieldId: string } | null>(null);
  const [draft, setDraft] = useState<unknown>(null);
  // draft 的同步镜像：附件等控件在同一事件里 onChange 后立即 onCommit，
  // state 尚未重渲染，提交时从 ref 读最新值，避免提交到旧草稿。
  const draftRef = useRef<unknown>(null);
  const updateDraft = useCallback((v: unknown) => {
    draftRef.current = v;
    setDraft(v);
  }, []);
  const [hoverRow, setHoverRow] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // 网格内键盘焦点：以单元格 div 的 ref 记录，提交/方向键移动后恢复焦点。
  const cellRefs = useRef<Map<string, HTMLTableCellElement>>(new Map());
  const cellKey = (rowId: string, fieldId: string) => `${rowId}:${fieldId}`;
  const setCellRef = useCallback((key: string, el: HTMLTableCellElement | null) => {
    if (el) cellRefs.current.set(key, el);
    else cellRefs.current.delete(key);
  }, []);
  const focusCell = useCallback((rowId: string, fieldId: string) => {
    requestAnimationFrame(() => cellRefs.current.get(cellKey(rowId, fieldId))?.focus());
  }, []);

  // 行分组：按分组字段的显示值聚成若干组（保持原有顺序）
  const groups = (() => {
    if (!groupField) return [{ key: "__all__", label: "", rows }];
    const map = new Map<string, { key: string; label: string; rows: Row[] }>();
    for (const r of rows) {
      const sc = fieldScalar(groupField, cellValue(groupField, r));
      const label = sc === null || sc === "" ? "（空）" : String(sc);
      if (!map.has(label)) map.set(label, { key: label, label, rows: [] });
      map.get(label)!.rows.push(r);
    }
    return Array.from(map.values());
  })();

  const totalWidth = fields.reduce((w, f) => w + (f.width ?? 160), ROW_NO_W) + 48;

  // 当前可见（未折叠）行的扁平顺序，用于方向键 / Enter 跨行移动。
  const visibleRows: Row[] = groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.rows));

  function startEdit(rowId: string, field: Field, value: unknown) {
    if (READONLY_TYPES.includes(field.type)) return;
    setEditing({ rowId, fieldId: field.id });
    updateDraft(value);
  }
  // advance: "down" 提交后跳到下一行同列；"self" 提交后焦点回当前格（键盘提交）；
  // undefined（来自 onBlur）不夺取焦点，避免与点击其它格冲突。
  function commit(advance?: "down" | "self") {
    const cur = editing;
    if (cur) onUpdateCell(cur.rowId, cur.fieldId, draftRef.current);
    setEditing(null);
    // Only move focus on explicit keyboard intents. onBlur passes a FocusEvent
    // (truthy) — must not be treated as an advance, or it yanks focus back.
    if (!cur || (advance !== "down" && advance !== "self")) return;
    if (advance === "down") {
      const ri = visibleRows.findIndex((r) => r.id === cur.rowId);
      const next = ri >= 0 && ri < visibleRows.length - 1 ? visibleRows[ri + 1] : null;
      focusCell(next ? next.id : cur.rowId, cur.fieldId);
    } else {
      focusCell(cur.rowId, cur.fieldId);
    }
  }

  // 网格容器键盘导航：未编辑态用方向键 / Tab 在格间移动，Enter 进入编辑。
  function onGridKeyDown(e: React.KeyboardEvent, rowId: string, field: Field) {
    if (editing) return; // 编辑态由单元格内部 onKeyDown 处理
    const ri = visibleRows.findIndex((r) => r.id === rowId);
    const ci = fields.findIndex((f) => f.id === field.id);
    if (ri < 0 || ci < 0) return;
    const go = (r: number, c: number) => {
      const row = visibleRows[r];
      const col = fields[c];
      if (row && col) {
        e.preventDefault();
        focusCell(row.id, col.id);
      }
    };
    switch (e.key) {
      case "ArrowDown":
        go(Math.min(ri + 1, visibleRows.length - 1), ci);
        break;
      case "ArrowUp":
        go(Math.max(ri - 1, 0), ci);
        break;
      case "ArrowRight":
        go(ri, Math.min(ci + 1, fields.length - 1));
        break;
      case "ArrowLeft":
        go(ri, Math.max(ci - 1, 0));
        break;
      case "Tab": {
        e.preventDefault();
        let nr = ri;
        let nc = ci + (e.shiftKey ? -1 : 1);
        if (nc >= fields.length) { nc = 0; nr = Math.min(ri + 1, visibleRows.length - 1); }
        else if (nc < 0) { nc = fields.length - 1; nr = Math.max(ri - 1, 0); }
        go(nr, nc);
        break;
      }
      case "Enter":
        if (!READONLY_TYPES.includes(field.type)) {
          e.preventDefault();
          startEdit(rowId, field, cellValue(field, visibleRows[ri]));
        }
        break;
      default:
        break;
    }
  }

  function startResize(e: React.MouseEvent, field: Field) {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startW = field.width ?? 160;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    function move(ev: MouseEvent) {
      const w = Math.max(80, startW + ev.clientX - startX);
      onResizeField(field.id, w);
    }
    function up() {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    }
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  function toggleGroup(key: string) {
    setCollapsed((c) => {
      const n = new Set(c);
      if (n.has(key)) n.delete(key); else n.add(key);
      return n;
    });
  }

  function renderRow(row: Row, displayIdx: number) {
    // 条件格式：整行规则着色所有数据单元格（行号列除外），单元格规则优先于行规则
    const fmt = matchFormats(row, schema, formats);
    return (
      <TableRow
        key={row.id}
        onMouseEnter={() => setHoverRow(row.id)}
        onMouseLeave={() => setHoverRow((r) => (r === row.id ? null : r))}
        className="border-b border-slate-100 hover:bg-slate-50/50"
      >
        <TableCell className="group/no relative text-center border-r border-slate-100 text-xs text-slate-400" style={{ width: ROW_NO_W }}>
          <span
            className={cn(
              "transition-opacity",
              hoverRow === row.id ? "opacity-0" : "opacity-100",
            )}
          >
            {displayIdx + 1}
          </span>
          <UIButton
            onClick={() => onOpenRecord(row.id)}
            tabIndex={hoverRow === row.id ? 0 : -1}
            className={cn(
              "absolute rounded p-1 text-slate-500 transition-opacity hover:bg-slate-200 focus-visible:opacity-100",
              hoverRow === row.id ? "opacity-100" : "opacity-0",
            )}
            title="展开记录"
            aria-label="展开记录"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </UIButton>
        </TableCell>
        {fields.map((field) => {
          const isEditing = editing?.rowId === row.id && editing.fieldId === field.id;
          const readOnly = READONLY_TYPES.includes(field.type);
          const tintColor = fmt.cellColors[field.id] ?? fmt.rowColor;
          const value = cellValue(field, row);
          return (
            <TableCell
              key={field.id}
              ref={(el) => setCellRef(cellKey(row.id, field.id), el)}
              role="gridcell"
              tabIndex={isEditing ? -1 : 0}
              aria-readonly={readOnly || undefined}
              aria-label={readOnly ? `${field.name}，自动计算，不可编辑` : field.name}
              onClick={() => !isEditing && startEdit(row.id, field, value)}
              onKeyDown={(e) => {
                // Portaled selectors own their keys; only the cell editor handles commit/cancel.
                if (e.defaultPrevented || !(e.target instanceof Element) || e.target.closest("td") !== e.currentTarget) return;
                if (!isEditing) {
                  onGridKeyDown(e, row.id, field);
                  return;
                }
                if (e.key === "Enter" && field.type !== "longText") { e.preventDefault(); commit("down"); }
                else if (e.key === "Escape") { e.preventDefault(); setEditing(null); focusCell(row.id, field.id); }
              }}
              className={cn(
                // 格式底色放在 hover/选中类之前，保证不覆盖交互态
                tintColor ? FORMAT_TINTS[tintColor] : undefined,
                "shrink-0 border-r border-slate-100 px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500/60",
                readOnly ? "cursor-default" : "cursor-cell",
                isEditing && "ring-2 ring-inset ring-blue-400",
              )}
              style={{ width: field.width ?? 160 }}
            >
              {isEditing ? (
                <CellInput field={field} value={draft} autoFocus onChange={updateDraft} onCommit={commit} onPickLink={() => onPickLink(row.id, field)} />
              ) : (
                <div className="flex min-h-[20px] items-center overflow-hidden">
                  <CellValue field={field} value={value} row={row} schema={schema} ctx={ctx} />
                </div>
              )}
            </TableCell>
          );
        })}
        <TableCell />
      </TableRow>
    );
  }

  return <div className="cn-grid-scroll h-full overflow-auto">
    <Table className="cn-data-grid" aria-label="多维表格" role="grid" density="compact" dividers="grid" textOverflow="wrap" style={{width:totalWidth,minWidth:totalWidth,tableLayout:"fixed"}}>
      <colgroup><col style={{width:ROW_NO_W}}/>{fields.map(field=><col key={field.id} style={{width:field.width??160}}/>)}<col style={{width:48}}/></colgroup>
      <TableHeader><TableRow>
        <TableHeaderCell style={{width:ROW_NO_W}}>#</TableHeaderCell>
        {fields.map(field=><TableHeaderCell key={field.id} style={{width:field.width ?? 160}} className="group relative">
          <UIButton onClick={()=>onEditField(field.id)} aria-haspopup="dialog" aria-label={`字段 ${field.name} 设置`} title={field.name} label={field.name} icon={(field.width ?? 160) >= 110 ? fieldIcon(field.type) : undefined} endContent={<ChevronDown size={12}/>} className="w-full justify-start gap-1.5 px-2 text-left" />
          <span onMouseDown={event=>startResize(event,field)} className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-blue-400"/>
        </TableHeaderCell>)}
        <TableHeaderCell style={{width:48}}><UIButton onClick={onAddField} aria-label="新增字段"><Plus size={16}/></UIButton></TableHeaderCell>
      </TableRow></TableHeader>
      <TableBody>{(()=>{let idx=0;return groups.map(group=><Fragment key={group.key}>
        {groupField && <TableRow><TableCell colSpan={fields.length+2} className="cn-grid-group"><UIButton onClick={()=>toggleGroup(group.key)} aria-expanded={!collapsed.has(group.key)} className="w-full justify-start gap-2 text-left">
          <ChevronDown size={14} className={cn(collapsed.has(group.key)&&"-rotate-90")}/>{fieldIcon(groupField.type)}{group.label}<span>{group.rows.length}</span>
        </UIButton></TableCell></TableRow>}
        {!collapsed.has(group.key) && group.rows.map(row=>renderRow(row,idx++))}
        {groupField && !collapsed.has(group.key) && <TableRow className="cn-grid-subtotal"><TableCell>小计</TableCell>{fields.map(field=>{
          const agg=aggregations?.[field.id]??"none";
          return <TableCell key={field.id} className="text-right tabular-nums">{agg === "none" ? "" : aggregate(agg,field,group.rows,schema)}</TableCell>;
        })}<TableCell/></TableRow>}
      </Fragment>)})()}
      <TableRow><TableCell colSpan={fields.length+2} className="cn-grid-add"><UIButton onClick={onAddRow} className="w-full justify-start gap-1.5"><Plus size={16}/>新增记录</UIButton></TableCell></TableRow>
      </TableBody>
      <TableFooter><TableRow><TableCell>{rows.length}</TableCell>{fields.map(field=><AggFooterCell key={field.id} field={field} rows={rows} schema={schema} agg={aggregations?.[field.id]??"none"} onSet={agg=>onSetAgg(field.id,agg)}/>)}<TableCell/></TableRow></TableFooter>
    </Table>
  </div>;
}

function AggFooterCell({
  field,
  rows,
  schema,
  agg,
  onSet,
}: {
  field: Field;
  rows: Row[];
  schema: Field[];
  agg: AggType;
  onSet: (a: AggType) => void;
}) {
  const value=agg === "none" ? "" : aggregate(agg,field,rows,schema);
  const options = aggOptions(field).map(value => ({ value, label: value === "none" ? "汇总" : AGG_LABELS[value] }));
  const compact = (field.width ?? 160) < 96;
  return <TableCell className="cn-grid-aggregate" data-empty={agg === "none" ? "true" : "false"}>
    {compact ? (
      <DropdownMenu menuWidth={144} placement="above" button={{
        label: agg === "none" ? `${field.name}汇总` : `${field.name}汇总：${AGG_LABELS[agg]}`,
        icon: <Sigma size={14} />, isIconOnly: true, variant: "ghost", className: "cn-grid-aggregate-trigger",
      }} items={options.map(option => ({
        id: option.value, label: option.label, onClick: () => onSet(option.value),
        endContent: option.value === agg ? <Check size={14} aria-label="当前选项" /> : undefined,
      }))} />
    ) : (
      <Selector label={`${field.name}汇总`} isLabelHidden value={agg} variant="ghost" placement="above" width="100%"
        options={options} onChange={value => onSet(value as AggType)} />
    )}
    {agg !== "none" && <span className="tabular-nums">{value}</span>}
  </TableCell>;
}
