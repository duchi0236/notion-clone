"use client";


import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from "@astryxdesign/core/Table";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Heading, Text } from "@astryxdesign/core/Text";
import { ExternalLink, Trash2 } from "lucide-react";
import { UIInput } from "@/components/clawnote/ui/controls";
import { fieldOptionLabel, fieldOptionValue, type CollectionRow, type FieldSchema } from "./types";
import { Select } from "@/components/ui/Select";

export function TableView({ schema, rows, updateRow, deleteRow, readOnly = false, showDetails = false }: {
  schema: FieldSchema[];
  rows: CollectionRow[];
  updateRow: (row: CollectionRow, data: Record<string, unknown>) => void;
  deleteRow: (id: string) => void;
  readOnly?: boolean;
  showDetails?: boolean;
}) {
  return (
    <div className="cn-collection-table" role="region" aria-label="数据库记录" tabIndex={0}>
      <Table aria-label="数据库记录">
        <TableHeader>
          <TableRow>
            {schema.map(field => <TableHeaderCell key={field.id}>{field.name}</TableHeaderCell>)}
            {!readOnly && <TableHeaderCell className="cn-collection-action-header">操作</TableHeaderCell>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(row => (
            <TableRow key={row.id}>
              {schema.map(field => (
                <TableCell key={field.id}>
                  <Cell field={field} row={row} value={row.data?.[field.id]}
                    onChange={value => updateRow(row, { ...row.data, [field.id]: value })} readOnly={readOnly} />
                </TableCell>
              ))}
              {!readOnly && <TableCell>
                <HStack gap={1} vAlign="center">
                  {showDetails && <Button href={`/database/rows/${encodeURIComponent(row.id)}`} isIconOnly
                    label="打开记录" icon={<ExternalLink size={15} />} variant="ghost" />}
                  <Button label="删除记录" isIconOnly icon={<Trash2 size={15} />} variant="ghost" onClick={() => deleteRow(row.id)} />
                </HStack>
              </TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function evaluateFormula(formula: string | undefined, row: CollectionRow) {
  if (!formula) return "";
  try {
    const replaced = formula.replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, (key) => {
      const value = row.data?.[key];
      return typeof value === "number" || /^\d+(\.\d+)?$/.test(String(value)) ? String(value) : "0";
    });
    if (!/^[0-9+\-*/().\s]+$/.test(replaced)) return "公式无效";
    // eslint-disable-next-line no-new-func
    return String(Function(`return (${replaced})`)());
  } catch {
    return "公式错误";
  }
}

function Cell({ field, row, value, onChange, readOnly = false }: { field: FieldSchema; row: CollectionRow; value: unknown; onChange: (value: string) => void; readOnly?: boolean }) {
  if (readOnly) {
    let display = value == null ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);
    if (field.type === "formula") display = evaluateFormula(field.formula, row);
    if (field.type === "checkbox") display = value === true || value === "true" ? "✓" : "—";
    if (field.type === "select") {
      const option = field.options?.find(item => fieldOptionValue(item) === String(value));
      if (option) display = fieldOptionLabel(option);
    }
    return <span className="whitespace-pre-wrap break-words">{display}</span>;
  }
  if (field.type === "select") {
    return (
      <Select
        value={String(value ?? "")}
        onChange={onChange}
        ariaLabel={field.name}
        triggerClassName="min-h-8 px-2 py-1"
        options={[
          { value: "", label: "空" },
          ...(field.options ?? []).map((option) => ({
            value: fieldOptionValue(option),
            label: fieldOptionLabel(option),
          })),
        ]}
      />
    );
  }
  if (field.type === "checkbox") {
    return <UIInput type="checkbox" aria-label={field.name} checked={value === true || value === "true"} onChange={(event) => onChange(event.target.checked ? "true" : "false")} />;
  }
  if (field.type === "rollup") return <Text color="secondary">{String(value ?? "自动汇总")}</Text>;
  if (field.type === "formula") return <code>{evaluateFormula(field.formula, row)}</code>;
  const initial = String(value ?? "");
  return <UIInput key={initial} aria-label={field.name} defaultValue={initial}
    placeholder={field.type === "relation" ? "关联记录 ID" : undefined}
    onBlur={event => { if (event.currentTarget.value !== initial) onChange(event.currentTarget.value); }}
    className="cn-collection-cell-input" />;
}

const statuses = ["未开始", "进行中", "已完成"];

export function BoardView({ rows, updateRow }: {
  rows: CollectionRow[];
  updateRow: (row: CollectionRow, data: Record<string, unknown>) => void;
}) {
  return <div className="cn-collection-board">
    {statuses.map(status => (
      <Card key={status} padding={4} className="cn-route-card">
        <VStack gap={3}>
          <Heading level={3}>{status}</Heading>
          {rows.filter(row => row.data?.status === status).map(row => (
            <Card key={row.id} padding={3} className="cn-route-card">
              <VStack gap={2}>
                <Text weight="medium">{String(row.data?.name ?? "未命名")}</Text>
                <Text color="secondary" type="supporting">{String(row.data?.owner ?? "未分配")}</Text>
                <HStack gap={1} wrap="wrap">
                  {statuses.filter(next => next !== status).map(next => (
                    <Button key={next} label={next} variant="secondary"
                      onClick={() => updateRow(row, { ...row.data, status: next })} />
                  ))}
                </HStack>
              </VStack>
            </Card>
          ))}
        </VStack>
      </Card>
    ))}
  </div>;
}

function RecordCards({ rows, showDate }: { rows: CollectionRow[]; showDate?: boolean }) {
  return <div className="cn-collection-cards">
    {rows.map(row => <Card key={row.id} padding={4} className="cn-route-card">
      <VStack gap={2}>
        {showDate && <Text color="secondary" type="supporting">{String(row.data?.dueDate ?? "无日期")}</Text>}
        <Heading level={3}>{String(row.data?.name ?? "未命名")}</Heading>
        <Text color="secondary">{String(row.data?.status ?? "")}</Text>
      </VStack>
    </Card>)}
  </div>;
}

export function CalendarView({ rows }: { rows: CollectionRow[] }) {
  return <RecordCards rows={rows} showDate />;
}

export function GalleryView({ rows }: { rows: CollectionRow[] }) {
  return <RecordCards rows={rows} />;
}
