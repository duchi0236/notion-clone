"use client";


import {UIButton,UIInput} from '@/components/clawnote/ui/controls';
import { CalendarDays, GalleryHorizontal, Inbox, KanbanSquare, Plus, Table2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { confirm } from "@/components/ui/confirm";
import { Select } from "@/components/ui/Select";
import type { Task, TaskView } from "./types";

function EmptyTasks() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-200 bg-white py-16 text-center">
      <Inbox className="h-8 w-8 text-slate-300" />
      <p className="text-sm text-slate-500">还没有任务，点「新增任务」开始</p>
    </div>
  );
}

export function TaskPanel({
  tasks,
  taskView,
  setTaskView,
  createTask,
  updateTask,
  deleteTask,
}: {
  tasks: Task[];
  taskView: TaskView;
  setTaskView: (view: TaskView) => void;
  createTask: () => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
}) {
  return (
    <div className="p-6">
      <div className="mb-5 flex justify-between">
        <div>
          <h2 className="text-2xl font-bold">项目跟进表</h2>
          <p className="text-sm text-slate-500">Table / Board / Gallery / Calendar 多视图。</p>
        </div>
        <UIButton
          onClick={createTask}
          className="rounded-2xl bg-blue-600 px-4 py-2 text-sm text-white transition-transform hover:bg-blue-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-2"
        >
          <Plus className="mr-1 inline h-4 w-4" />新增任务
        </UIButton>
      </div>

      <div className="mb-5 flex gap-2">
        {([
          ["table", Table2, "表格"],
          ["board", KanbanSquare, "看板"],
          ["gallery", GalleryHorizontal, "画廊"],
          ["calendar", CalendarDays, "日历"],
        ] as const).map(([key, Icon, label]) => (
          <UIButton
            key={key}
            onClick={() => setTaskView(key)}
            aria-pressed={taskView === key}
            className={cn(
              "flex items-center gap-2 rounded-2xl border px-3 py-2 text-sm transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-2",
              taskView === key ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-600"
            )}
          >
            <Icon className="h-4 w-4" />{label}
          </UIButton>
        ))}
      </div>

      {taskView === "table" && <TaskTable tasks={tasks} updateTask={updateTask} deleteTask={deleteTask} />}
      {taskView === "board" && <TaskBoard tasks={tasks} updateTask={updateTask} />}
      {taskView === "gallery" && (tasks.length === 0 ? <EmptyTasks /> : <TaskGallery tasks={tasks} />)}
      {taskView === "calendar" && (tasks.length === 0 ? <EmptyTasks /> : <TaskCalendar tasks={tasks} />)}
    </div>
  );
}

function TaskTable({ tasks, updateTask, deleteTask }: { tasks: Task[]; updateTask: (id: string, patch: Partial<Task>) => void; deleteTask: (id: string) => void }) {
  async function removeTask(task: Task) {
    if (await confirm({ title: `删除任务「${task.name || "未命名"}」？`, danger: true, confirmText: "删除" })) {
      deleteTask(task.id);
    }
  }
  if (tasks.length === 0) return <EmptyTasks />;
  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200">
      <table className="w-full bg-white text-sm">
        <thead className="bg-slate-50 text-left text-slate-500">
          <tr>
            {["任务", "负责人", "状态", "优先级", "截止", "进度"].map((head) => <th key={head} className="p-3">{head}</th>)}
            <th className="p-3"><span className="sr-only">操作</span></th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr key={task.id} className="border-t border-slate-100">
              <td className="p-3"><UIInput value={task.name} onChange={(e) => updateTask(task.id, { name: e.target.value })} className="w-full bg-transparent outline-none" /></td>
              <td className="p-3"><UIInput value={task.owner} onChange={(e) => updateTask(task.id, { owner: e.target.value })} className="w-24 bg-transparent outline-none" /></td>
              <td className="p-3">
                <Select
                  className="w-28"
                  value={task.status}
                  onChange={(status) => updateTask(task.id, { status: status as Task["status"] })}
                  ariaLabel={`${task.name}状态`}
                  triggerClassName="min-h-8 px-2 py-1 text-xs"
                  options={["未开始", "进行中", "已完成"].map((status) => ({ value: status, label: status }))}
                />
              </td>
              <td className="p-3">
                <Select
                  className="w-20"
                  value={task.priority}
                  onChange={(priority) => updateTask(task.id, { priority: priority as Task["priority"] })}
                  ariaLabel={`${task.name}优先级`}
                  triggerClassName="min-h-8 px-2 py-1 text-xs"
                  options={["低", "中", "高"].map((priority) => ({ value: priority, label: priority }))}
                />
              </td>
              <td className="p-3"><UIInput type="date" value={task.dueDate} onChange={(e) => updateTask(task.id, { dueDate: e.target.value })} className="bg-transparent" /></td>
              <td className="p-3">
                <UIInput
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={task.progress}
                  onChange={(e) => updateTask(task.id, { progress: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                  className="w-16 rounded-lg border px-2 py-1"
                />%
              </td>
              <td>
                <UIButton
                  onClick={() => void removeTask(task)}
                  aria-label="删除任务"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-50 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50"
                >
                  <Trash2 className="h-4 w-4" />
                </UIButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaskBoard({ tasks, updateTask }: { tasks: Task[]; updateTask: (id: string, patch: Partial<Task>) => void }) {
  const statuses: Task["status"][] = ["未开始", "进行中", "已完成"];
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {statuses.map((status) => {
        const items = tasks.filter((task) => task.status === status);
        return (
          <section key={status} className="w-80 flex-shrink-0 rounded-3xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex justify-between"><h3 className="font-semibold">{status}</h3><span className="text-xs text-slate-500">{items.length}</span></div>
            {items.length === 0 && (
              <p className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">暂无记录</p>
            )}
            {items.map((task) => (
              <div key={task.id} className="mb-3 rounded-2xl border bg-white p-4 shadow-sm">
                <div className="font-medium">{task.name}</div>
                <div className="mt-2 text-xs text-slate-500">{task.owner} · {task.priority} · {task.progress}%</div>
                <div className="mt-3 flex gap-2">{statuses.filter((next) => next !== status).map((next) => <UIButton key={next} onClick={() => updateTask(task.id, { status: next })} className="rounded-lg bg-slate-100 px-2 py-1 text-xs transition-colors hover:bg-slate-200 active:scale-95">→ {next}</UIButton>)}</div>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function TaskGallery({ tasks }: { tasks: Task[] }) {
  return <div className="grid grid-cols-3 gap-4">{tasks.map((task) => <div key={task.id} className="rounded-3xl border border-slate-200 bg-white p-5"><div className="mb-3 h-24 rounded-2xl bg-blue-50" /><h3 className="font-semibold">{task.name}</h3><p className="mt-1 text-sm text-slate-500">{task.owner} · {task.status}</p><div className="mt-3 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-500" style={{ width: `${Math.min(100, task.progress)}%` }} /></div></div>)}</div>;
}

function TaskCalendar({ tasks }: { tasks: Task[] }) {
  return <div className="rounded-3xl border border-slate-200 bg-white p-5">{tasks.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map((task) => <div key={task.id} className="flex items-center gap-4 border-b border-slate-100 py-3 last:border-0"><div className="w-28 rounded-xl bg-blue-50 px-3 py-2 text-center text-sm text-blue-700">{task.dueDate}</div><div className="flex-1"><div className="font-medium">{task.name}</div><div className="text-sm text-slate-500">{task.owner} · {task.status} · {task.priority}</div></div></div>)}</div>;
}
