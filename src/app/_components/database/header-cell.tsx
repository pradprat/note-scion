"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { renameProperty, type DbProperty } from "@/lib/database-model";
import { PROPERTY_ICONS, PropertyMenu } from "./property-menu";
import type { Apply } from "./table-view";

const LABEL =
  "flex h-8 w-full min-w-0 items-center gap-1.5 rounded px-2 text-left text-xs font-medium text-muted-foreground [@media(pointer:coarse)]:h-11";

export function HeaderCell({
  property,
  apply,
  onRenamed,
}: {
  property: DbProperty;
  apply: Apply;
  onRenamed: (from: string, to: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(property.name);
  const cancelled = useRef(false);
  const cell = useRef<HTMLDivElement>(null);
  const Icon = PROPERTY_ICONS[property.type];

  const start = () => {
    cancelled.current = false;
    setDraft(property.name);
    setEditing(true);
  };

  const finish = (save: boolean) => {
    if (!editing) return;
    setEditing(false);
    if (save && !cancelled.current && draft.trim() && draft.trim() !== property.name) {
      apply((db) => {
        const next = renameProperty(db, property.name, draft);
        const renamed = next.properties[db.properties.findIndex((p) => p.name === property.name)]?.name;
        if (renamed && renamed !== property.name) onRenamed(property.name, renamed);
        return next;
      });
    }
    requestAnimationFrame(() => cell.current?.querySelector<HTMLElement>("button")?.focus());
  };

  if (editing) {
    return (
      <div ref={cell} className={cn(LABEL, "bg-accent")}>
        <Icon aria-hidden size={14} className="shrink-0" />
        <input
          autoFocus
          value={draft}
          aria-label={`Rename ${property.name}`}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => finish(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              finish(true);
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              cancelled.current = true;
              finish(false);
            }
          }}
          className="min-w-0 flex-1 text-ellipsis bg-transparent text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:text-base"
        />
      </div>
    );
  }

  return (
    <div ref={cell} className="min-w-0">
      <PropertyMenu property={property} apply={apply} onRenamed={onRenamed}>
        <button
          type="button"
          className={cn(
            LABEL,
            "transition-colors duration-120 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
          )}
          aria-label={`${property.name}, ${property.type} property. Edit. Double-click or press F2 to rename`}
          aria-keyshortcuts="F2"
          onDoubleClick={start}
          onKeyDown={(event) => {
            if (event.key === "F2") {
              event.preventDefault();
              start();
            }
          }}
        >
          <Icon aria-hidden size={14} className="shrink-0" />
          <span className="truncate">{property.name}</span>
        </button>
      </PropertyMenu>
    </div>
  );
}
