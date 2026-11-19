"use client";


import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { UIInput } from "@/components/clawnote/ui/controls";
import { Plus, Trash2 } from "lucide-react";
import { fieldOptionLabel, type FieldOption, type FieldSchema, type FieldType } from "./types";

const fieldTypes: FieldType[] = ["text", "select", "date", "number", "person", "people", "checkbox", "relation", "rollup", "formula"];
const fieldTypeLabels: Record<FieldType, string> = {
  text: "文本",
  select: "单选",
  date: "日期",
  number: "数字",
  people: "人员",
  person: "人员",
  checkbox: "复选框",
  relation: "关联",
  rollup: "汇总",
  formula: "公式",
};

export function SchemaEditor({
  schema,
  addField,
  updateField,
  deleteField,
}: {
  schema: FieldSchema[];
  addField: (type?: FieldType) => void;
  updateField: (id: string, patch: Partial<FieldSchema>) => void;
  deleteField: (id: string) => void;
}) {
  function updateOptions(field: FieldSchema, rawValue: string) {
    const names = rawValue.split(/[,，]/).map((item) => item.trim()).filter(Boolean);
    const objectMode = (field.options ?? []).some((option) => typeof option !== "string");
    const options: FieldOption[] = names.map((name, index) => {
      const existing = field.options?.[index];
      if (existing && typeof existing !== "string") return { ...existing, name };
      if (objectMode) return { id: `${field.id}_option_${index + 1}`, name, color: "gray" };
      return name;
    });
    updateField(field.id, { options });
  }

  return (
    <VStack gap={3} className="cn-schema-editor">
      <HStack gap={2} wrap="wrap">
        <Button label="文本字段" icon={<Plus size={14} />} onClick={() => addField("text")} />
        <Button label="关联字段" onClick={() => addField("relation")} />
        <Button label="公式字段" onClick={() => addField("formula")} />
      </HStack>
      {schema.map(field => (
        <div key={field.id} className="cn-schema-field">
          <div className="cn-schema-controls">
            <SchemaInput label="字段名称" value={field.name} save={name => updateField(field.id, { name })} />
            <Selector label="字段类型" value={field.type} onChange={type => updateField(field.id, { type: type as FieldType })}
              options={fieldTypes.map(value => ({ value, label: fieldTypeLabels[value] }))} />
            <Button label="删除字段" icon={<Trash2 size={15} />} isIconOnly variant="ghost" onClick={() => deleteField(field.id)} />
          </div>
          {field.type === "select" && <SchemaInput label="选项（逗号分隔）"
            value={(field.options ?? []).map(fieldOptionLabel).join(", ")} save={value => updateOptions(field, value)} />}
          {field.type === "relation" && <SchemaInput label="关联数据库 ID"
            value={field.relationCollectionId ?? ""} save={relationCollectionId => updateField(field.id, { relationCollectionId })} />}
          {field.type === "rollup" && <div className="cn-route-fields">
            <SchemaInput label="关联字段 ID" value={field.relationFieldId ?? ""}
              save={relationFieldId => updateField(field.id, { relationFieldId })} />
            <SchemaInput label="汇总字段 ID" value={field.rollupFieldId ?? ""}
              save={rollupFieldId => updateField(field.id, { rollupFieldId })} />
          </div>}
          {field.type === "formula" && <SchemaInput label="公式" value={field.formula ?? ""}
            save={formula => updateField(field.id, { formula })} />}
        </div>
      ))}
    </VStack>
  );
}

function SchemaInput({ label, value, save }: { label: string; value: string; save: (value: string) => void }) {
  return <UIInput key={value} aria-label={label} isLabelHidden={false} defaultValue={value} onBlur={event => {
    if (event.currentTarget.value !== value) save(event.currentTarget.value);
  }} />;
}
