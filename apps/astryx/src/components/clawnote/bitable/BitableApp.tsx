"use client";
import { UIButton,UIInput } from '@/components/clawnote/ui/controls';
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { HStack,VStack } from "@astryxdesign/core/Stack";
import { Tab,TabList } from "@astryxdesign/core/TabList";
import { Heading,Text } from "@astryxdesign/core/Text";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";
import { Copy,LayoutGrid,MoreHorizontal,Pencil,Plus,Table2,Trash2 } from "lucide-react";
import { useCallback,useEffect,useMemo,useRef,useState } from "react";
import { uid } from "../pro/api";
import { bitableApi } from "./api";
import { CalendarBitableView } from "./CalendarBitableView";
import { DashboardView } from "./DashboardView";
import { exportRowsToXlsx } from "./excel";
import { FieldEditor } from "./FieldEditor";
import { applyView,OPTION_COLOR_KEYS } from "./fieldMeta";
import { FormView } from "./FormView";
import { GalleryView } from "./GalleryView";
import { GanttView } from "./GanttView";
import { GridView } from "./GridView";
import { KanbanView } from "./KanbanView";
import { LinkPicker } from "./LinkPicker";
import { RecordDrawer } from "./RecordDrawer";
import { Toolbar } from "./Toolbar";
import type { Automation,BaseSummary,Field,Row,Table,View,ViewType } from "./types";
import { newId,primaryField } from "./types";

const VIEW_LABELS: Record<ViewType, string> = { grid: "表格", kanban: "看板", gallery: "画册", form: "表单", calendar: "日历", gantt: "甘特", dashboard: "仪表盘" };

export default function BitableApp({navigationTarget}: {navigationTarget?: HTMLElement | null}) {
  const [bases, setBases] = useState<BaseSummary[]>([]);
  const [activeBaseId, setActiveBaseId] = useState<string | null>(null);
  const [tables, setTables] = useState<Table[]>([]);
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [fieldDraft, setFieldDraft] = useState<{ field: Field; isNew: boolean } | null>(null);
  const [addViewOpen, setAddViewOpen] = useState(false);
  const [recordRowId, setRecordRowId] = useState<string | null>(null);
  const [linkCtx, setLinkCtx] = useState<{ rowId: string; field: Field } | null>(null);
  const resizeTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const addViewMenuRef = useRef<HTMLDivElement>(null);
  const addViewTriggerRef = useRef<HTMLButtonElement>(null);

  // ---- Load bases ----------------------------------------------------------
  useEffect(() => {
    void (async () => {
      const res = await bitableApi.listBases();
      setBases(res?.bases ?? []);
      if (res?.bases?.length) setActiveBaseId(res.bases[0].id);
      setLoading(false);
    })();
  }, []);

  // ---- Load active base detail --------------------------------------------
  const loadBase = useCallback(async (baseId: string) => {
    const res = await bitableApi.getBase(baseId);
    if (res?.base) {
      setTables(res.base.tables);
      setActiveTableId((cur) => (res.base.tables.some((t) => t.id === cur) ? cur : res.base.tables[0]?.id ?? null));
    }
  }, []);
  useEffect(() => {
    if (activeBaseId) void loadBase(activeBaseId);
  }, [activeBaseId, loadBase]);

  const activeTable = tables.find((t) => t.id === activeTableId) ?? null;
  const activeView: View | null =
    activeTable?.views.find((v) => v.id === activeViewId) ?? activeTable?.views[0] ?? null;

  useEffect(() => {
    if (activeTable && !activeTable.views.some((v) => v.id === activeViewId)) {
      setActiveViewId(activeTable.views[0]?.id ?? null);
    }
  }, [activeTable, activeViewId]);

  // ---- Cross-table context (link / lookup resolution) ----------------------
  const ctx = useMemo(() => {
    const tablesById: Record<string, Table> = {};
    for (const t of tables) tablesById[t.id] = t;
    return {
      tablesById,
      primaryValue: (tableId: string, rowId: string) => {
        const t = tablesById[tableId];
        if (!t) return "";
        const pf = primaryField(t.schema);
        const r = t.rows.find((x) => x.id === rowId);
        return r ? String(r.data[pf.id] ?? "") : "";
      },
    };
  }, [tables]);

  // ---- Local table mutation + persistence ---------------------------------
  function patchTableLocal(tableId: string, updater: (t: Table) => Table) {
    setTables((ts) => ts.map((t) => (t.id === tableId ? updater(t) : t)));
  }
  function persistSchemaViews(tableId: string, schema?: Field[], views?: View[]) {
    void bitableApi.updateTable(tableId, { schema, views });
  }

  // ---- 轻量自动化：单遍执行（动作不再级联触发其它规则，避免循环）----------
  // 按类型把动作值轻度归一（数字/勾选），select 存的是选项 id、原样返回。
  function coerceActionValue(schema: Field[], fieldId: string, value: unknown): unknown {
    const f = schema.find((x) => x.id === fieldId);
    if (!f) return value;
    if (["number", "currency", "rating", "progress"].includes(f.type)) {
      const n = Number(value);
      return Number.isNaN(n) ? null : n;
    }
    if (f.type === "checkbox") return ["true", "1", "是", "✓", "yes"].includes(String(value).trim().toLowerCase()) || value === true;
    return value;
  }
  // 返回自动化命中后要补写的字段 patch。kind=created 时 fieldEquals 按 seed 值判断。
  function automationPatch(table: Table, rowData: Record<string, unknown>, kind: "created" | "updated", changedFieldId?: string): Record<string, unknown> {
    const patch: Record<string, unknown> = {};
    for (const a of (table.automations ?? []).filter((x) => x.enabled)) {
      if (a.trigger.type === "rowCreated") {
        if (kind !== "created") continue;
      } else {
        if (kind === "updated" && a.trigger.fieldId !== changedFieldId) continue;
        if (String(rowData[a.trigger.fieldId] ?? "") !== String(a.trigger.value ?? "")) continue;
      }
      if (a.action.fieldId === changedFieldId) continue; // 不覆盖刚被用户改的字段
      patch[a.action.fieldId] = coerceActionValue(table.schema, a.action.fieldId, a.action.value);
    }
    return patch;
  }

  // Rows
  async function addRow(seed: Record<string, unknown> = {}) {
    if (!activeTable) return;
    const auto = automationPatch(activeTable, seed, "created");
    const data = { ...seed, ...auto };
    const tempId = uid("row");
    const row: Row = { id: tempId, data, sortIndex: activeTable.rows.length };
    patchTableLocal(activeTable.id, (t) => ({ ...t, rows: [...t.rows, row] }));
    const res = await bitableApi.createRow(activeTable.id, data);
    if (res?.row) patchTableLocal(activeTable.id, (t) => ({ ...t, rows: t.rows.map((r) => (r.id === tempId ? res.row : r)) }));
  }
  function updateCell(rowId: string, fieldId: string, value: unknown) {
    if (!activeTable) return;
    const cur = activeTable.rows.find((r) => r.id === rowId);
    const nextData = { ...(cur?.data ?? {}), [fieldId]: value };
    const auto = automationPatch(activeTable, nextData, "updated", fieldId);
    const patch = { [fieldId]: value, ...auto };
    patchTableLocal(activeTable.id, (t) => ({
      ...t,
      rows: t.rows.map((r) => (r.id === rowId ? { ...r, data: { ...r.data, ...patch } } : r)),
    }));
    void bitableApi.updateRow(rowId, { data: patch });
  }
  // 看板拖拽等的批量排序/改组：本地即时应用 + 一次事务持久化
  function applyReorder(updates: { id: string; sortIndex: number; data?: Record<string, unknown> }[]) {
    if (!activeTable || updates.length === 0) return;
    patchTableLocal(activeTable.id, (t) => ({
      ...t,
      rows: t.rows.map((r) => {
        const u = updates.find((x) => x.id === r.id);
        return u ? { ...r, sortIndex: u.sortIndex, data: u.data ? { ...r.data, ...u.data } : r.data } : r;
      }),
    }));
    void bitableApi.reorderRows(activeTable.id, updates);
  }
  async function deleteRow(rowId: string) {
    if (!activeTable) return;
    patchTableLocal(activeTable.id, (t) => ({ ...t, rows: t.rows.filter((r) => r.id !== rowId) }));
    setRecordRowId(null);
    await bitableApi.deleteRow(rowId);
  }

  // Views
  function patchView(patch: Partial<View>) {
    if (!activeTable || !activeView) return;
    const views = activeTable.views.map((v) => (v.id === activeView.id ? { ...v, ...patch } : v));
    patchTableLocal(activeTable.id, (t) => ({ ...t, views }));
    persistSchemaViews(activeTable.id, undefined, views);
  }
  function addView(type: ViewType) {
    if (!activeTable) return;
    const id = newId("view");
    const count = activeTable.views.filter((v) => v.type === type).length;
    const view: View = { id, name: count ? `${VIEW_LABELS[type]} ${count + 1}` : VIEW_LABELS[type], type };
    const views = [...activeTable.views, view];
    patchTableLocal(activeTable.id, (t) => ({ ...t, views }));
    persistSchemaViews(activeTable.id, undefined, views);
    setActiveViewId(id);
    setAddViewOpen(false);
  }
  function renameView(viewId: string, name: string) {
    if (!activeTable) return;
    const views = activeTable.views.map((v) => (v.id === viewId ? { ...v, name } : v));
    patchTableLocal(activeTable.id, (t) => ({ ...t, views }));
    persistSchemaViews(activeTable.id, undefined, views);
  }
  function duplicateView(viewId: string) {
    if (!activeTable) return;
    const src = activeTable.views.find((v) => v.id === viewId);
    if (!src) return;
    const id = newId("view");
    const copy: View = { ...src, id, name: `${src.name} 副本` };
    const idx = activeTable.views.findIndex((v) => v.id === viewId);
    const views = [...activeTable.views.slice(0, idx + 1), copy, ...activeTable.views.slice(idx + 1)];
    patchTableLocal(activeTable.id, (t) => ({ ...t, views }));
    persistSchemaViews(activeTable.id, undefined, views);
    setActiveViewId(id);
  }
  function deleteView(viewId: string) {
    if (!activeTable || activeTable.views.length <= 1) return;
    const views = activeTable.views.filter((v) => v.id !== viewId);
    patchTableLocal(activeTable.id, (t) => ({ ...t, views }));
    persistSchemaViews(activeTable.id, undefined, views);
    if (activeViewId === viewId) setActiveViewId(views[0]?.id ?? null);
  }

  // Fields
  function saveField(field: Field) {
    if (!activeTable || !fieldDraft) return;
    const schema = fieldDraft.isNew
      ? [...activeTable.schema, field]
      : activeTable.schema.map((f) => (f.id === field.id ? field : f));
    patchTableLocal(activeTable.id, (t) => ({ ...t, schema }));
    persistSchemaViews(activeTable.id, schema, undefined);
    setFieldDraft(null);
  }
  function deleteField(fieldId: string) {
    if (!activeTable) return;
    const schema = activeTable.schema.filter((f) => f.id !== fieldId);
    const views = activeTable.views.map((v) => ({
      ...v,
      hiddenFieldIds: (v.hiddenFieldIds ?? []).filter((x) => x !== fieldId),
      groupFieldId: v.groupFieldId === fieldId ? null : v.groupFieldId,
    }));
    patchTableLocal(activeTable.id, (t) => ({ ...t, schema, views }));
    persistSchemaViews(activeTable.id, schema, views);
    setFieldDraft(null);
  }
  function resizeField(fieldId: string, width: number) {
    if (!activeTable) return;
    const schema = activeTable.schema.map((f) => (f.id === fieldId ? { ...f, width } : f));
    patchTableLocal(activeTable.id, (t) => ({ ...t, schema }));
    clearTimeout(resizeTimers.current[fieldId]);
    resizeTimers.current[fieldId] = setTimeout(() => persistSchemaViews(activeTable.id, schema, undefined), 500);
  }

  // Bases & tables
  async function createBase() {
    const res = await bitableApi.createBase("新建多维表格");
    if (res?.base) {
      setBases((b) => [...b, res.base]);
      setActiveBaseId(res.base.id);
    }
  }
  async function deleteBase(id: string) {
    setBases((b) => b.filter((x) => x.id !== id));
    if (activeBaseId === id) {
      const next = bases.find((x) => x.id !== id);
      setActiveBaseId(next?.id ?? null);
      if (!next) setTables([]);
    }
    await bitableApi.deleteBase(id);
  }
  async function createTable() {
    if (!activeBaseId) return;
    const res = await bitableApi.createTable(activeBaseId);
    if (res?.table) {
      setTables((t) => [...t, res.table]);
      setActiveTableId(res.table.id);
      setBases((bs) => bs.map((b) => (b.id === activeBaseId ? { ...b, tables: [...b.tables, { id: res.table.id, name: res.table.name, icon: res.table.icon }] } : b)));
    }
  }
  async function deleteTable(id: string) {
    if (tables.length <= 1) return;
    setTables((t) => t.filter((x) => x.id !== id));
    if (activeTableId === id) setActiveTableId(tables.find((x) => x.id !== id)?.id ?? null);
    await bitableApi.deleteTable(id);
  }

  // Link picker
  function openLinkPicker(rowId: string, field: Field) {
    setLinkCtx({ rowId, field });
  }

  // ---- Excel 导出 / 导入 / 自动化持久化 -------------------------------------
  function handleExport() {
    if (!activeTable || !activeView) return;
    const hidden = new Set(activeView.hiddenFieldIds ?? []);
    const fields = activeTable.schema.filter((f) => !hidden.has(f.id));
    exportRowsToXlsx(`${activeTable.name}-${activeView.name}`, fields, viewRows, ctx);
  }

  // 表头按字段名映射；未匹配的表头自动建文本字段；select/multiSelect 自动补建选项。
  async function handleImport(headers: string[], records: Record<string, string>[]) {
    if (!activeTable || !activeBaseId) return;
    // 工作副本（options 需要就地补建，先浅拷贝避免污染 state）
    const schema: Field[] = activeTable.schema.map((f) => ({ ...f, options: f.options ? [...f.options] : f.options }));
    let schemaChanged = false;
    const mapping = new Map<string, Field>();
    for (const h of headers) {
      const exist = schema.find((f) => f.name === h);
      if (exist) mapping.set(h, exist);
      else {
        const nf: Field = { id: newId("fld"), name: h, type: "text", width: 160 };
        schema.push(nf);
        mapping.set(h, nf);
        schemaChanged = true;
      }
    }
    const ensureOption = (f: Field, name: string) => {
      let opt = f.options?.find((o) => o.name === name);
      if (!opt) {
        opt = { id: newId("opt"), name, color: OPTION_COLOR_KEYS[(f.options?.length ?? 0) % OPTION_COLOR_KEYS.length] };
        f.options = [...(f.options ?? []), opt];
        schemaChanged = true;
      }
      return opt.id;
    };
    const parseVal = (f: Field, raw: string): unknown => {
      const v = raw.trim();
      switch (f.type) {
        case "number":
        case "currency":
        case "rating":
        case "progress": {
          const n = Number(v.replace(/[,¥$%\s]/g, ""));
          return v === "" || Number.isNaN(n) ? null : n;
        }
        case "checkbox":
          return ["✓", "true", "1", "是", "yes"].includes(v.toLowerCase());
        case "select":
          return v ? ensureOption(f, v) : "";
        case "multiSelect":
          return v ? v.split(/[,，、;；]/).map((s) => s.trim()).filter(Boolean).map((n) => ensureOption(f, n)) : [];
        case "date":
        case "text":
        case "longText":
        case "url":
        case "email":
        case "phone":
        case "person":
          return v;
        default:
          return undefined; // formula/lookup/attachment/元数据等不可导入
      }
    };
    if (schemaChanged) {
      patchTableLocal(activeTable.id, (t) => ({ ...t, schema }));
      persistSchemaViews(activeTable.id, schema, undefined);
    }
    for (const rec of records) {
      const data: Record<string, unknown> = {};
      mapping.forEach((f, h) => {
        const v = parseVal(f, rec[h] ?? "");
        if (v !== undefined) data[f.id] = v;
      });
      await bitableApi.createRow(activeTable.id, data);
    }
    await loadBase(activeBaseId); // 拉全量，带回服务端生成的元数据
  }

  function patchAutomations(next: Automation[]) {
    if (!activeTable) return;
    patchTableLocal(activeTable.id, (t) => ({ ...t, automations: next }));
    void bitableApi.updateTable(activeTable.id, { automations: next });
  }

  // ---- Derived rows for the active view ------------------------------------
  const visibleFields = useMemo(() => {
    if (!activeTable || !activeView) return [];
    const hidden = new Set(activeView.hiddenFieldIds ?? []);
    return activeTable.schema.filter((f) => !hidden.has(f.id));
  }, [activeTable, activeView]);

  const viewRows = useMemo(() => {
    if (!activeTable || !activeView) return [];
    return applyView(activeTable.rows, activeTable.schema, activeView.filters ?? [], activeView.sorts ?? [], search, activeView.filterGroup);
  }, [activeTable, activeView, search]);

  // ---- Render --------------------------------------------------------------
  if (loading) return <VStack gap={0} hAlign="center" vAlign="center" className="cn-bitable-state"><Text type="supporting">加载中…</Text></VStack>;

  if (!bases.length) {
    return (
      <VStack gap={3} hAlign="center" vAlign="center" className="cn-bitable-state">
        <LayoutGrid size={40} strokeWidth={1.5} />
        <Text type="body" color="secondary">还没有多维表格</Text>
        <Button label="新建多维表格" variant="primary" onClick={createBase} />
      </VStack>
    );
  }

  const linkTarget = linkCtx?.field.linkTableId ? ctx.tablesById[linkCtx.field.linkTableId] : null;
  const recordRow = activeTable?.rows.find((r) => r.id === recordRowId) ?? null;

  const tableNavigation = (
      <VStack as="aside" gap={2} className="cn-bitable-sidebar">
        <HStack gap={2} vAlign="center" justify="between" className="cn-bitable-nav-label">
          <Text type="supporting" weight="semibold">工作簿</Text>
          <UIButton onClick={createBase} aria-label="新建多维表格" title="新建多维表格">
            <Plus size={16} strokeWidth={1.5} />
          </UIButton>
        </HStack>
        <VStack gap={1} hAlign="stretch" className="cn-bitable-nav-list">
          {bases.map((b) => (
            <div key={b.id} className="cn-nav-row group">
              <UIButton
                onClick={() => setActiveBaseId(b.id)}
                data-active={activeBaseId === b.id}
                className="cn-nav-item"
              >
                <span className="cn-nav-glyph">{b.icon}</span>
                <span className="cn-nav-label">{b.name}</span>
              </UIButton>
              <UIButton
                onClick={() => deleteBase(b.id)}
                className="cn-nav-delete"
                aria-label="删除"
                title="删除"
              >
                <Trash2 size={14} strokeWidth={1.5} />
              </UIButton>
            </div>
          ))}
        </VStack>

        <HStack gap={2} vAlign="center" justify="between" className="cn-bitable-nav-label">
          <Text type="supporting" weight="semibold">数据表</Text>
          <UIButton onClick={createTable} aria-label="新建数据表" title="新建数据表">
            <Plus size={16} strokeWidth={1.5} />
          </UIButton>
        </HStack>
        <VStack gap={1} hAlign="stretch" className="cn-bitable-nav-list cn-bitable-nav-tables">
          {tables.map((t) => (
            <div key={t.id} className="cn-nav-row group">
              <UIButton
                onClick={() => setActiveTableId(t.id)}
                data-active={activeTableId === t.id}
                className="cn-nav-item"
              >
                <span className="cn-nav-glyph"><Table2 size={16} strokeWidth={1.5} /></span>
                <span className="cn-nav-label">{t.name}</span>
                <span className="cn-nav-count">{t.rows.length}</span>
              </UIButton>
              {tables.length > 1 && (
                <UIButton onClick={() => deleteTable(t.id)} className="cn-nav-delete" aria-label="删除数据表" title="删除">
                  <Trash2 size={14} strokeWidth={1.5} />
                </UIButton>
              )}
            </div>
          ))}
        </VStack>
      </VStack>
  );

  return (
    <HStack gap={0} vAlign="stretch" className="cn-bitable">
      {/* Left rail: bases + tables */}
      {navigationTarget ? createPortal(tableNavigation, navigationTarget) : tableNavigation}


      {/* Main */}
      <VStack gap={0} className="cn-bitable-main">
        <HStack as="header" gap={4} vAlign="center" justify="between" className="cn-module-topbar">
          <HStack gap={2} vAlign="center" className="cn-module-heading">
            <Table2 size={16} strokeWidth={1.5} />
            <Text type="label" weight="medium" maxLines={1}>{activeTable?.name || "多维表格"}</Text>
          </HStack>
          <Text type="supporting" className="cn-header-caption">{activeTable ? `${activeTable.rows.length} 条记录` : "选择或创建数据表"}</Text>
        </HStack>
        {activeTable && activeView ? (
          <>
            {/* View tabs */}
            <TabList className="cn-view-tabs" aria-label="数据视图" value={activeView.id} onChange={setActiveViewId}>
              {activeTable.views.map((v) => (
                <ViewTab
                  key={v.id}
                  view={v}
                  active={activeView.id === v.id}
                  canDelete={activeTable.views.length > 1}
                  onActivate={() => setActiveViewId(v.id)}
                  onRename={(name) => renameView(v.id, name)}
                  onDuplicate={() => duplicateView(v.id)}
                  onDelete={() => deleteView(v.id)}
                />
              ))}
              <DropdownMenu isMenuOpen={addViewOpen} onOpenChange={setAddViewOpen} menuWidth={176}
                button={{label:"新增视图",variant:"ghost",icon:<Plus size={14}/>}}
                items={(["grid","kanban","gallery","calendar","gantt","form","dashboard"] as ViewType[]).map(type=>({label:VIEW_LABELS[type],onClick:()=>addView(type)}))}/>

            </TabList>

            <Toolbar
              view={activeView}
              schema={activeTable.schema}
              search={search}
              onSearch={setSearch}
              onPatchView={patchView}
              onExport={handleExport}
              onImport={handleImport}
              automations={activeTable.automations ?? []}
              onPatchAutomations={patchAutomations}
            />

            <VStack key={activeView.id} gap={0} className="cn-bitable-stage">
              {activeView.type === "grid" && (
                <GridView
                  fields={visibleFields}
                  rows={viewRows}
                  ctx={ctx}
                  schema={activeTable.schema}
                  groupField={activeTable.schema.find((f) => f.id === activeView.rowGroupFieldId) ?? null}
                  aggregations={activeView.aggregations}
                  formats={activeView.formats}
                  onUpdateCell={updateCell}
                  onAddRow={() => addRow()}
                  onOpenRecord={setRecordRowId}
                  onAddField={() => setFieldDraft({ field: { id: newId("fld"), name: "", type: "text", width: 160 }, isNew: true })}
                  onEditField={(fid) => {
                    const f = activeTable.schema.find((x) => x.id === fid);
                    if (f) setFieldDraft({ field: f, isNew: false });
                  }}
                  onResizeField={resizeField}
                  onSetAgg={(fieldId, agg) => patchView({ aggregations: { ...(activeView.aggregations ?? {}), [fieldId]: agg } })}
                  onPickLink={openLinkPicker}
                />
              )}
              {activeView.type === "kanban" && (
                <KanbanView
                  fields={visibleFields}
                  rows={viewRows}
                  schema={activeTable.schema}
                  groupField={activeTable.schema.find((f) => f.id === activeView.groupFieldId) ?? null}
                  ctx={ctx}
                  onUpdateCell={updateCell}
                  onOpenRecord={setRecordRowId}
                  onAddRow={(gv) => addRow(activeView.groupFieldId && gv ? { [activeView.groupFieldId]: gv } : {})}
                  onReorder={applyReorder}
                />
              )}
              {activeView.type === "dashboard" && (
                <DashboardView table={activeTable} view={activeView} rows={viewRows} ctx={ctx} onPatchView={patchView} />
              )}
              {activeView.type === "gallery" && (
                <GalleryView fields={visibleFields} rows={viewRows} schema={activeTable.schema} ctx={ctx} onOpenRecord={setRecordRowId} onAddRow={() => addRow()} />
              )}
              {activeView.type === "form" && (
                <FormView fields={activeTable.schema} tableName={activeTable.name} onSubmit={(data) => addRow(data)} />
              )}
              {activeView.type === "calendar" && (
                <CalendarBitableView
                  rows={viewRows}
                  schema={activeTable.schema}
                  dateFieldId={activeView.dateFieldId}
                  onSetDateField={(id) => patchView({ dateFieldId: id })}
                  onOpenRecord={setRecordRowId}
                  onAddRow={(seed) => addRow(seed)}
                />
              )}
              {activeView.type === "gantt" && (
                <GanttView
                  rows={viewRows}
                  schema={activeTable.schema}
                  startFieldId={activeView.dateFieldId}
                  endFieldId={activeView.endDateFieldId}
                  onSetStartField={(id) => patchView({ dateFieldId: id })}
                  onSetEndField={(id) => patchView({ endDateFieldId: id || null })}
                  onOpenRecord={setRecordRowId}
                />
              )}
            </VStack>
          </>
        ) : (
          <VStack gap={4} hAlign="center" vAlign="center" className="cn-bitable-stage">
            <Card padding={6} className="cn-bitable-empty">
              <VStack gap={3} hAlign="center">
                <Table2 size={24} strokeWidth={1.5} />
                <Heading level={3}>创建第一张数据表</Heading>
                <Text type="large" color="secondary" justify="center">数据表用于管理记录和字段，创建后可切换表格、看板、日历、甘特图与仪表盘视图。</Text>
                <Button label="新建数据表" variant="primary" icon={<Plus size={16} strokeWidth={1.5} />} onClick={createTable} />
              </VStack>
            </Card>
          </VStack>
        )}
      </VStack>

      {/* Modals */}
      {fieldDraft && activeTable && (
        <FieldEditor
          field={fieldDraft.field}
          tables={tables}
          currentTableId={activeTable.id}
          onSave={saveField}
          onDelete={fieldDraft.isNew ? undefined : () => deleteField(fieldDraft.field.id)}
          onClose={() => setFieldDraft(null)}
        />
      )}
      {recordRow && activeTable && (
        <RecordDrawer
          table={activeTable}
          ctx={ctx}
          rowId={recordRow.id}
          orderedRowIds={viewRows.some((r) => r.id === recordRow.id) ? viewRows.map((r) => r.id) : [recordRow.id, ...viewRows.map((r) => r.id)]}
          onClose={() => setRecordRowId(null)}
          onUpdateCell={updateCell}
          onDelete={(id) => deleteRow(id)}
          onNavigate={setRecordRowId}
        />
      )}
      {linkCtx && linkTarget && (
        <LinkPicker
          targetTable={linkTarget}
          selectedIds={(activeTable?.rows.find((r) => r.id === linkCtx.rowId)?.data[linkCtx.field.id] as string[]) ?? []}
          onChange={(ids) => updateCell(linkCtx.rowId, linkCtx.field.id, ids)}
          onClose={() => setLinkCtx(null)}
        />
      )}
    </HStack>
  );
}

// 视图标签：单击激活、双击重命名、⋯ 菜单提供 重命名 / 复制 / 删除
function ViewTab({
  view,
  active,
  canDelete,
  onActivate,
  onRename,
  onDuplicate,
  onDelete,
}: {
  view: View;
  active: boolean;
  canDelete: boolean;
  onActivate: () => void;
  onRename: (name: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(view.name);
  // Hooks must run unconditionally before any early return (Rules of Hooks).
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  if (editing) {
    return (
      <UIInput
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { onRename(draft.trim() || view.name); setEditing(false); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { onRename(draft.trim() || view.name); setEditing(false); }
          if (e.key === "Escape") { setDraft(view.name); setEditing(false); }
        }}
        className="my-1 w-28 rounded-md border border-blue-400 px-2 py-1 text-sm outline-none ring-2 ring-blue-100"
      />
    );
  }

  return (
    <div
      className={cn(
        "cn-view-tab group/vt relative flex items-center gap-1.5 rounded-t-lg py-1.5 pl-3 pr-1.5 text-sm transition-[color,border]",
        active ? "font-medium text-slate-900" : "text-slate-500 hover:text-slate-800",
      )}
    >
      <Tab value={view.id} label={view.name} onDoubleClick={()=>{setDraft(view.name);setEditing(true)}}
        endContent={view.name !== VIEW_LABELS[view.type] ? <span className="text-xs text-slate-400">{VIEW_LABELS[view.type]}</span> : undefined}/>
      <DropdownMenu isMenuOpen={menu} onOpenChange={setMenu} menuWidth={160}
        renderTrigger={props=><UIButton {...props} aria-label="视图操作" className="cn-view-menu-trigger"><MoreHorizontal size={14}/></UIButton>}
        items={[
          {label:"重命名",icon:<Pencil size={14}/>,onClick:()=>{setDraft(view.name);setEditing(true)}},
          {label:"复制",icon:<Copy size={14}/>,onClick:onDuplicate},
          ...(canDelete?[{label:"删除",icon:<Trash2 size={14}/>,variant:"destructive" as const,onClick:onDelete}]:[])
        ]}/>

    </div>
  );
}
