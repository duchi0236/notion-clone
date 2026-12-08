"use client";
import { UIButton } from '@/components/clawnote/ui/controls';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Card } from "@astryxdesign/core/Card";

import { cn } from "@/lib/utils";
import {
  DragDropContext,
  Draggable,
  Droppable,
  type DragUpdate,
  type DropResult,
} from "@hello-pangea/dnd";
import { GripVertical, Plus } from "lucide-react";
import { useState } from "react";
import { CellValue } from "./Cell";
import { optionColor } from "./fieldMeta";
import type { BitableContext, Field, Row, SelectOption } from "./types";

const UNGROUPED = "__ungrouped__";

/** 拖拽落点：col=目标列 key，index=横线应渲染在「列内第 index 张卡片之前」（>= 列长度表示列尾） */
type DropTarget = { col: string; index: number } | null;

export function KanbanView({
  fields,
  rows,
  schema,
  groupField,
  ctx,
  onOpenRecord,
  onAddRow,
  onReorder,
}: {
  fields: Field[];
  rows: Row[];
  schema: Field[];
  groupField: Field | null;
  ctx: BitableContext;
  onUpdateCell: (rowId: string, fieldId: string, value: unknown) => void;
  onOpenRecord: (rowId: string) => void;
  onAddRow: (groupValue: string | null) => void;
  onReorder: (updates: { id: string; sortIndex: number; data?: Record<string, unknown> }[]) => void;
}) {
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);

  if (!groupField || groupField.type !== "select") {
    return <div className="p-8 text-center text-sm text-slate-400">看板视图需要一个「单选」字段作为分组依据，请在视图设置中选择。</div>;
  }
  const primary = schema.find((f) => f.primary) ?? schema[0];
  const cardFields = fields.filter((f) => f.id !== primary.id && f.id !== groupField.id).slice(0, 4);

  const columns: { key: string; option: SelectOption | null }[] = [
    ...(groupField.options ?? []).map((o) => ({ key: o.id, option: o })),
    { key: UNGROUPED, option: null },
  ];
  const grouped = new Map<string, Row[]>();
  for (const col of columns) grouped.set(col.key, []);
  for (const row of rows) {
    const v = row.data[groupField.id];
    const key = v && grouped.has(String(v)) ? String(v) : UNGROUPED;
    grouped.get(key)!.push(row);
  }
  // 列内按 sortIndex 排序，Draggable 的 index 即该数组序
  grouped.forEach((list) => list.sort((a, b) => a.sortIndex - b.sortIndex));

  function onDragUpdate(update: DragUpdate) {
    if (!update.destination) {
      setDropTarget(null);
      return;
    }
    const { droppableId, index } = update.destination;
    let before = index;
    if (droppableId === update.source.droppableId) {
      if (index === update.source.index) {
        setDropTarget(null);
        return;
      }
      // 同列时 destination.index 是「最终位置」；映射为视觉上的插入间隙
      before = index > update.source.index ? index + 1 : index;
    }
    setDropTarget({ col: droppableId, index: before });
  }

  function onDragEnd(result: DropResult) {
    setDropTarget(null);
    const { source, destination, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const sourceItems = grouped.get(source.droppableId) ?? [];
    const moved = sourceItems[source.index];
    if (!moved || moved.id !== draggableId) return;

    const sameColumn = destination.droppableId === source.droppableId;
    const destItems = sameColumn ? sourceItems : (grouped.get(destination.droppableId) ?? []);
    const newDest = [...destItems];
    if (sameColumn) newDest.splice(source.index, 1);
    newDest.splice(destination.index, 0, moved);

    // 目标列全部行按新顺序重编 sortIndex；被移动行跨列时额外携带分组字段变更
    const destOptionId = destination.droppableId === UNGROUPED ? null : destination.droppableId;
    const updates = newDest.map((r, i) => {
      const u: { id: string; sortIndex: number; data?: Record<string, unknown> } = { id: r.id, sortIndex: i };
      if (!sameColumn && r.id === moved.id) u.data = { [groupField!.id]: destOptionId };
      return u;
    });
    onReorder(updates);
  }

  return (
    <DragDropContext onDragEnd={onDragEnd} onDragUpdate={onDragUpdate}>
      <HStack gap={3} align="stretch" className="cn-kanban-board" aria-label="记录看板">
        {columns.map(col => {
          const items = grouped.get(col.key) ?? [];
          const color = col.option?.color ?? "gray";
          const colStyle = optionColor(color);
          const dropAtEnd = dropTarget !== null && dropTarget.col === col.key && dropTarget.index >= items.length;
          return <Card key={col.key} padding={0} variant="muted" className="cn-kanban-column" aria-label={col.option?.name ?? "未分组"}>
            <HStack gap={2} justify="between" className="cn-kanban-column-heading">
              <span className={cn("cn-chip cn-kanban-col-badge", colStyle.chip)}>
                <span className={cn("cn-chip-dot", colStyle.dot)} aria-hidden="true" />
                <span>{col.option?.name ?? "未分组"}</span>
              </span>
              <span className="cn-kanban-count" aria-label={`${items.length} 条记录`}>{items.length}</span>
            </HStack>
            <Droppable droppableId={col.key}>
              {(provided,snapshot)=><VStack gap={2} ref={provided.innerRef} {...provided.droppableProps}
                data-column={col.key} className={cn("cn-kanban-dropzone",snapshot.isDraggingOver&&"is-over")}>
                {items.length===0&&<span className="cn-kanban-empty">{snapshot.isDraggingOver?"拖到此处":"暂无记录"}</span>}
                {items.map((row,i)=><Draggable key={row.id} draggableId={row.id} index={i} disableInteractiveElementBlocking>
                  {(p,snap)=><Card ref={p.innerRef} {...p.draggableProps} {...p.dragHandleProps} padding={3}
                    aria-label={`记录：${String(row.data[primary.id]??"未命名")}，Enter 打开，空格拖动`}
                    onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();onOpenRecord(row.id)}}}
                    onClick={()=>{if(!snap.isDragging)onOpenRecord(row.id)}}
                    className={cn("cn-kanban-record",snap.isDragging&&"is-dragging")}>
                    {dropTarget?.col===col.key&&dropTarget.index===i&&!snap.isDragging&&<span className="cn-kanban-drop-line" aria-hidden/>}
                    <HStack gap={2} justify="between" className="cn-kanban-record-heading">
                      <strong>{String(row.data[primary.id]??"未命名")}</strong>
                      <span className="cn-kanban-drag" aria-hidden><GripVertical size={14}/></span>
                    </HStack>
                    <VStack gap={1} className="cn-kanban-record-fields">
                      {cardFields.map(f=>{
                        const val=row.data[f.id];
                        if(val===null||val===undefined||val===""||(Array.isArray(val)&&!val.length))return null;
                        return <HStack gap={2} key={f.id}><span className="cn-kanban-field-label">{f.name}</span><span className="cn-kanban-field-value"><CellValue field={f} value={val} row={row} schema={schema} ctx={ctx}/></span></HStack>;
                      })}
                    </VStack>
                  </Card>}
                </Draggable>)}
                <div>{dropAtEnd&&items.length>0&&<span className="cn-kanban-drop-line is-tail" aria-hidden/>}{provided.placeholder}</div>
              </VStack>}
            </Droppable>
            <UIButton onClick={()=>onAddRow(col.option?.id??null)} className="cn-kanban-add" aria-label={`在${col.option?.name??"未分组"}新增记录`}><Plus size={14}/>新增记录</UIButton>
          </Card>;
        })}
      </HStack>
    </DragDropContext>
  );
}
