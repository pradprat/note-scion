"use client";

import { useEffect, useRef, useState } from "react";
import { Maximize2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { addRow, cellOf, deleteRow, setCell, type DatabaseData, type PropertyType } from "@/lib/database-model";
import { Cell } from "./cells";
import { HeaderCell } from "./header-cell";
import { AddPropertyMenu } from "./property-menu";
import { useStableKeys } from "./stable-keys";

export type Apply = (change: (db: DatabaseData) => DatabaseData) => void;

const MIN_WIDTH: Record<PropertyType, number> = {
  title: 12,
  text: 10,
  select: 8,
  status: 8.5,
  date: 8,
  checkbox: 5,
  number: 6,
};
const ACTIONS = 2.5;

const ROW_BUTTON =
  "flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-opacity duration-120 hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10";
const REVEALED = "opacity-0 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100";

export function TableView({ db, apply, openRow }: { db: DatabaseData; apply: Apply; openRow: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const keys = useStableKeys();
  const [moreRight, setMoreRight] = useState(false);
  const measure = () => {
    const el = root.current;
    if (el) setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };
  useEffect(measure);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);
  const widths = db.properties.map((p) => MIN_WIDTH[p.type]);
  const template = `${widths.map((w, i) => `minmax(${w}rem, ${i === 0 ? 2 : 1}fr)`).join(" ")} ${ACTIONS}rem`;
  const min = `${widths.reduce((a, b) => a + b, ACTIONS)}rem`;
  const title = db.properties[0];

  const newRow = () => {
    let id = "";
    apply((current) => {
      const next = addRow(current);
      id = next.id;
      return next.db;
    });
    requestAnimationFrame(() =>
      requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-row="${id}"] input`)?.focus())
    );
  };

  return (
    <div ref={root} data-table-scroll data-more-right={moreRight || undefined} onScroll={measure} className="overflow-x-auto">
      <div style={{ minWidth: min }}>
        <div role="table" aria-label={db.title || "Table"}>
          <div role="row" className="grid border-b" style={{ gridTemplateColumns: template }}>
            {db.properties.map((property) => {
              return (
                <div key={keys.keyOf(property.name)} role="columnheader" className="min-w-0">
                  <HeaderCell property={property} apply={apply} onRenamed={keys.renamed} />
                </div>
              );
            })}
            <div role="columnheader" aria-label="Actions" className="flex items-center justify-center">
              <AddPropertyMenu apply={apply}>
                <button type="button" aria-label="Add a property" title="Add a property" className={ROW_BUTTON}>
                  <Plus aria-hidden size={16} />
                </button>
              </AddPropertyMenu>
            </div>
          </div>

          {db.rows.map((row) => {
            const name = String(cellOf(row, title.name) ?? "") || "Untitled";
            return (
              <div
                key={row.id}
                role="row"
                data-row={row.id}
                className="group/row grid border-b transition-colors duration-120 hover:bg-muted/40"
                style={{ gridTemplateColumns: template }}
              >
                {db.properties.map((property, index) => (
                  <div key={keys.keyOf(property.name)} role="cell" className="flex min-w-0 items-center">
                    <div className="min-w-0 flex-1">
                      <Cell
                        property={property}
                        value={cellOf(row, property.name)}
                        label={`${property.name} for ${name}`}
                        onChange={(value) => apply((current) => setCell(current, row.id, property.name, value))}
                      />
                    </div>
                    {index === 0 && (
                      <button
                        type="button"
                        aria-label={`Open ${name}`}
                        title="Open"
                        onClick={() => openRow(row.id)}
                        className={cn(ROW_BUTTON, REVEALED, "mr-1 shrink-0")}
                      >
                        <Maximize2 aria-hidden size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <div role="cell" className="flex items-center justify-center">
                  <button
                    type="button"
                    aria-label={`Delete ${name}`}
                    title="Delete row"
                    onClick={() => apply((current) => deleteRow(current, row.id))}
                    className={cn(ROW_BUTTON, REVEALED)}
                  >
                    <Trash2 aria-hidden size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={newRow}
          className="mt-1 flex h-8 w-full items-center gap-2 rounded px-2 text-sm text-muted-foreground transition-colors duration-120 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-10"
        >
          <Plus aria-hidden size={14} />
          New row
        </button>
      </div>
    </div>
  );
}
