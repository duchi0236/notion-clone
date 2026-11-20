import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Selector } from "@astryxdesign/core/Selector";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Heading, Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { CalendarDays, GalleryHorizontal, Kanban, Plus, Table2 } from "lucide-react";
import { BoardView, CalendarView, GalleryView, TableView } from "@/components/database/DatabaseViews";
import { SchemaEditor } from "@/components/database/SchemaEditor";
import type { DatabaseView } from "@/components/database/types";
import { useDatabaseWorkspace } from "@/components/database/useDatabaseWorkspace";
import { UIInput } from "@/components/clawnote/ui/controls";
import { confirm } from "@/components/ui/confirm";
import { UtilityNotice, UtilityPage } from "../pro/WorkspaceUtilities";

const views = [
  { id: "table", label: "表格", Icon: Table2 },
  { id: "board", label: "看板", Icon: Kanban },
  { id: "calendar", label: "日历", Icon: CalendarDays },
  { id: "gallery", label: "画廊", Icon: GalleryHorizontal },
] as const;

export function DatabasePage() {
  const database = useDatabaseWorkspace();
  const selected = database.selected;

  async function removeRow(id: string) {
    if (await confirm({ title: "删除这条记录？", confirmText: "删除", danger: true })) await database.deleteRow(id);
  }

  return (
    <UtilityPage workbench title="独立数据库" icon={<Table2 size={16} />} description="查看和编辑工作区里的数据库与记录。" className="cn-route-wide">
      <UtilityNotice notice={database.error ? { text: database.error, error: true } : null} />
      <div className="cn-database-layout">
        <nav aria-label="数据库目录" className="cn-route-surface cn-route-rail">
          <Button label="新建数据库" icon={<Plus size={16} />} variant="primary" className="cn-route-primary"
            isDisabled={database.loading} onClick={() => void database.createCollection()} />
          {database.collections.map(item => <Button key={item.id} label={item.name} tooltip={item.name} icon={<Table2 size={15} />}
            aria-current={item.id === database.selectedId ? "page" : undefined} variant="ghost" onClick={() => database.setSelectedId(item.id)} />)}
        </nav>
        {!selected ? <Card padding={5} className="cn-route-surface cn-route-card cn-database-empty">
          <Text role="status" color="secondary">{database.loading ? "正在读取数据库…" : database.error ? "数据库暂时无法读取。" : "请选择或新建数据库。"}</Text>
        </Card> : <VStack gap={4} className="cn-route-main">
          <HStack gap={3} wrap="wrap" vAlign="end" justify="between">
            <UIInput key={`${selected.id}:${selected.name}`} aria-label="数据库名称" isLabelHidden={false} defaultValue={selected.name}
              onBlur={event => {
                const name = event.currentTarget.value;
                if (name !== selected.name) void database.updateCollection({ name });
              }} />
            <HStack gap={2} wrap="wrap" vAlign="center">
              <Badge label={`${database.rows.length} 条记录`} />
              <Button label="新增记录" icon={<Plus size={15} />} variant="primary" className="cn-route-primary" onClick={() => void database.createRow()} />
            </HStack>
          </HStack>
          <div className="cn-route-fields">
            <TextInput label="筛选记录" value={database.filter} onChange={database.setFilter} />
            {selected.schema.length > 0 && <Selector label="记录排序字段" value={database.sortBy} onChange={database.setSortBy}
              options={selected.schema.map(field => ({ value: field.id, label: field.name }))} />}
          </div>
          <Collapsible defaultIsOpen={false} className="cn-route-surface cn-route-card cn-db-schema" trigger={<span className="cn-disclosure-label">字段设置</span>}>
            <SchemaEditor schema={selected.schema} addField={database.addField} updateField={database.updateField} deleteField={database.deleteField} />
          </Collapsible>
          <TabList role="tablist" aria-label="数据库视图" className="cn-database-tabs" value={database.view} onChange={value => database.setView(value as DatabaseView)}>
            {views.map(({ id, label, Icon }) => <Tab key={id} id={`db-${id}`} panelId="database-view" value={id} label={label} icon={<Icon size={15} />} />)}
          </TabList>
          <section id="database-view" role="tabpanel" aria-labelledby={`db-${database.view}`}>
            {!database.rows.length && <Card padding={4} className="cn-route-surface cn-route-card"><Text color="secondary">暂无符合条件的记录。</Text></Card>}
            {database.view === "table" && <>
              {selected.schema.length > 1 && <Text color="secondary" type="supporting" className="cn-collection-scroll-hint">左右滑动可查看其他字段。</Text>}
              <TableView schema={selected.schema} rows={database.rows} updateRow={database.updateRow} deleteRow={removeRow} showDetails />
            </>}
            {database.view === "board" && <BoardView rows={database.rows} updateRow={database.updateRow} />}
            {database.view === "calendar" && <CalendarView rows={database.rows} />}
            {database.view === "gallery" && <GalleryView rows={database.rows} />}
          </section>
        </VStack>}
      </div>
    </UtilityPage>
  );
}
