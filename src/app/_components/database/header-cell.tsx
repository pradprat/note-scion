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
  const open = useRef(false);
  const text = useRef(property.name);
  const cell = useRef<HTMLDivElement>(null);
  const Icon = PROPERTY_ICONS[property.type];

  const start = () => {
    open.current = true;
    text.current = property.name;
    setDraft(property.name);
    setEditing(true);
  };

  const finish = (how: "enter" | "escape" | "blur") => {
    if (!open.current) return;
    open.current = false;
    setEditing(false);
    const name = text.current.trim();
    if (how !== "escape" && name && name !== property.name) {
      apply((db) => {
        const next = renameProperty(db, property.name, name);
        const renamed = next.properties[db.properties.findIndex((p) => p.name === property.name)]?.name;
        if (renamed && renamed !== property.name) onRenamed(property.name, renamed);
        return next;
      });
    }
    if (how !== "blur") requestAnimationFrame(() => cell.current?.querySelector<HTMLElement>("button")?.focus());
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
          onChange={(event) => {
            text.current = event.target.value;
            setDraft(event.target.value);
          }}
          onBlur={() => finish("blur")}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              finish("enter");
            } else if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              finish("escape");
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
