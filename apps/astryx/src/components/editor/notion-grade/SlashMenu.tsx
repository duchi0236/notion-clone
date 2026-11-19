"use client";


import {UIInput} from '@/components/clawnote/ui/controls';
import {CommandRows} from '@/components/clawnote/ui/CommandRows';
import {HStack,VStack} from '@astryxdesign/core/Stack';
import {Text} from '@astryxdesign/core/Text';
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { SlashCommand, SlashCommandCategory } from "./types";
import { slashCommandIconMap } from "./useSlashCommands";

const categoryOrder: SlashCommandCategory[] = ["常用", "文本", "清单", "媒体", "高级", "AI"];
const RECENT_KEY = "clawnote.recentSlashCommands";

function categoryFor(command: SlashCommand): SlashCommandCategory {
  if (command.category) return command.category;
  if (["p", "h1", "h2", "h3"].includes(command.id)) return "文本";
  if (["todo", "bullet", "number"].includes(command.id)) return "清单";
  if (["table", "image", "upload", "code", "divider"].includes(command.id)) return "媒体";
  return "高级";
}

function normalizeQuery(value: string) {
  return value.replace(/^\/+/, "");
}

export function SlashMenu({ open, query, setQuery, commands, onRun }: { open: boolean; query: string; setQuery: (value: string) => void; commands: SlashCommand[]; onRun: (command: SlashCommand) => void }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(RECENT_KEY);
      if (saved) setRecentIds(JSON.parse(saved));
    } catch {}
  }, []);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const recentCommands = useMemo(() => recentIds.map((id) => commands.find((command) => command.id === id)).filter(Boolean) as SlashCommand[], [recentIds, commands]);

  const grouped = commands.reduce<Record<string, SlashCommand[]>>((acc, command) => {
    const category = categoryFor(command);
    acc[category] = acc[category] ?? [];
    acc[category].push(command);
    return acc;
  }, {});

  if (recentCommands.length && !query.trim()) {
    grouped["常用"] = [...recentCommands, ...(grouped["常用"] ?? []).filter((item) => !recentIds.includes(item.id))].slice(0, 8);
  }

  const visibleCategories = categoryOrder.filter((category) => grouped[category]?.length);
  const flatCommands = visibleCategories.flatMap((category) => grouped[category]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (!flatCommands.length) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((value) => (value + 1) % flatCommands.length);
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((value) => (value - 1 + flatCommands.length) % flatCommands.length);
      }

      if (event.key === "Enter") {
        event.preventDefault();
        execute(flatCommands[selectedIndex]);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [flatCommands, open, selectedIndex]);

  function execute(command: SlashCommand) {
    const nextRecent = [command.id, ...recentIds.filter((id) => id !== command.id)].slice(0, 12);
    setRecentIds(nextRecent);
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(nextRecent));
    } catch {}
    onRun(command);
  }

  if (!open) return null;

  let cursor = -1;

  return (
    <div className="cn-caret-menu" style={{ top: 48, left: 0, width: 460 }}>
      <VStack gap={2}>
        <HStack vAlign="center" gap={2}>
          <Search size={16} />
          <UIInput value={query} onChange={(event) => setQuery(normalizeQuery(event.target.value))} autoFocus placeholder="输入命令：标题、待办、表格、附件、AI..." />
          <Text type="supporting">↑↓</Text>
        </HStack>
        <div className="cn-caret-scroll">
          {commands.length === 0 && <Text type="supporting">没有匹配的命令</Text>}
          {visibleCategories.map((category) => (
            <CommandRows
              key={category}
              title={category}
              hint={category === "常用" ? "最近使用" : undefined}
              rows={grouped[category].map((command) => {
                cursor += 1;
                const index = cursor;
                const Icon = slashCommandIconMap[command.id as keyof typeof slashCommandIconMap];
                return {
                  id: command.id,
                  label: command.title,
                  description: command.description,
                  icon: Icon ? <Icon size={16} /> : <Text type="label">T</Text>,
                  end: command.shortcut ? <Text type="supporting">{command.shortcut}</Text> : undefined,
                  selected: index === selectedIndex,
                  onMouseEnter: () => setSelectedIndex(index),
                  onMouseDown: (event) => {
                    event.preventDefault();
                    execute(command);
                  },
                };
              })}
            />
          ))}
        </div>
        <HStack vAlign="center" justify="between">
          <Text type="supporting">/ 打开命令 · @ 引用文档</Text>
          <Text type="supporting">Enter 执行 · ESC 关闭</Text>
        </HStack>
      </VStack>
    </div>
  );
}
