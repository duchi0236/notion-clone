"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiResult } from "@/components/clawnote/pro/api";
import type { Collection, CollectionRow, DatabaseView, FieldSchema, FieldType } from "./types";

const defaultSchema: FieldSchema[] = [
  { id: "name", name: "名称", type: "text" },
  { id: "status", name: "状态", type: "select", options: ["未开始", "进行中", "已完成"] },
  { id: "owner", name: "负责人", type: "text" },
  { id: "dueDate", name: "截止日期", type: "date" },
  { id: "progress", name: "进度", type: "number" },
];

export function useDatabaseWorkspace() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<DatabaseView>("table");
  const [filter, setFilter] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const api = useCallback(async <T,>(url: string, init?: RequestInit) => {
    const result = await apiResult<T>(url, init);
    setError(result.ok ? "" : result.error);
    return result.ok ? result.data : null;
  }, []);

  const load = useCallback(async () => {
    const result = await api<{ collections: Collection[] }>("/api/collections");
    setLoading(false);
    if (!result) return;
    const items = result.collections ?? [];
    setCollections(items);
    setSelectedId(current => items.some(item => item.id === current) ? current : items[0]?.id ?? null);
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  const selected = useMemo(() => collections.find((item) => item.id === selectedId), [collections, selectedId]);
  const effectiveSortBy = selected?.schema.some((field) => field.id === sortBy)
    ? sortBy
    : selected?.schema[0]?.id ?? "";

  const rows = useMemo(() => {
    const base = selected?.rows ?? [];
    const q = filter.trim().toLowerCase();
    const filtered = q ? base.filter((row) => JSON.stringify(row.data).toLowerCase().includes(q)) : base;
    return [...filtered].sort((a, b) => String(a.data?.[effectiveSortBy] ?? "").localeCompare(String(b.data?.[effectiveSortBy] ?? "")));
  }, [selected?.rows, filter, effectiveSortBy]);

  async function createCollection() {
    const res = await api<{ collection: Collection }>("/api/collections", {
      method: "POST",
      body: JSON.stringify({ name: "新数据库", type: "TABLE", schema: defaultSchema }),
    });
    if (res?.collection) {
      await load();
      setSelectedId(res.collection.id);
    }
  }

  async function updateCollection(patch: Partial<Collection>) {
    if (!selected) return;
    const res = await api<{ collection: Collection }>(`/api/collections/${selected.id}`, {
      method: "PUT",
      body: JSON.stringify(patch),
    });
    if (res?.collection) await load();
  }

  async function addField(type: FieldType = "text") {
    if (!selected) return;
    const field: FieldSchema = { id: `field_${Date.now()}`, name: "新字段", type, options: type === "select" ? ["未开始", "进行中", "已完成"] : undefined };
    await updateCollection({ schema: [...selected.schema, field] });
  }

  async function updateField(fieldId: string, patch: Partial<FieldSchema>) {
    if (!selected) return;
    const schema = selected.schema.map((field) => field.id === fieldId ? { ...field, ...patch } : field);
    await updateCollection({ schema });
  }

  async function deleteField(fieldId: string) {
    if (!selected) return;
    const schema = selected.schema.filter((field) => field.id !== fieldId);
    await updateCollection({ schema });
  }

  async function createRow() {
    if (!selected) return;
    const data: Record<string, unknown> = {};
    selected.schema.forEach((field) => {
      data[field.id] = field.id === "name" ? "未命名记录" : "";
    });
    if (await api(`/api/collections/${selected.id}/rows`, { method: "POST", body: JSON.stringify({ data }) })) await load();
  }

  async function updateRow(row: CollectionRow, data: Record<string, unknown>) {
    if (await api(`/api/collection-rows/${row.id}`, { method: "PUT", body: JSON.stringify({ data }) })) await load();
  }

  async function deleteRow(rowId: string) {
    if (await api(`/api/collection-rows/${rowId}`, { method: "DELETE" })) await load();
  }

  return { collections, selected, selectedId, setSelectedId, view, setView, filter, setFilter, sortBy: effectiveSortBy, setSortBy, rows, error, loading, load, createCollection, updateCollection, createRow, updateRow, deleteRow, addField, updateField, deleteField };
}
