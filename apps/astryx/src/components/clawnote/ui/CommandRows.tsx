"use client";

import { List, ListItem } from "@astryxdesign/core/List";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import type { MouseEvent, ReactNode, Ref } from "react";

export type CommandRow = {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  end?: ReactNode;
  selected?: boolean;
  danger?: boolean;
  marker?: boolean;
  itemRef?: Ref<HTMLLIElement>;
  onMouseDown?: (event: MouseEvent<HTMLLIElement>) => void;
  onClick?: () => void;
  onMouseEnter?: () => void;
};

export function CommandRows({ title, hint, rows }: { title?: string; hint?: string; rows: CommandRow[] }) {
  if (!rows.length) return null;
  return (
    <VStack gap={1}>
      {(title || hint) && (
        <HStack vAlign="center" justify="between">
          {title ? <Text type="supporting" weight="medium">{title}</Text> : <span />}
          {hint ? <Text type="supporting">{hint}</Text> : null}
        </HStack>
      )}
      <List density="compact" edge="flush">
        {rows.map((row) => (
          <ListItem
            key={row.id}
            id={row.id}
            ref={row.itemRef}
            role="option"
            aria-selected={row.selected || undefined}
            label={row.label}
            description={row.description}
            startContent={row.icon}
            endContent={row.end}
            isSelected={row.selected}
            data-cmd={row.marker ? "" : undefined}
            data-tone={row.danger ? "danger" : undefined}
            onMouseDown={row.onMouseDown}
            onClick={row.onClick}
            onMouseEnter={row.onMouseEnter}
          />
        ))}
      </List>
    </VStack>
  );
}
