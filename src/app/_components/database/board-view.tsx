"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { ArrowRightLeft, GripVertical, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  addLane,
  addProperty,
  addRow,
  boardColumns,
  cellOf,
  freeOptionName,
  groupProperty,
  moveOptionTo,
  moveRow,
  renameOption,
  setCell,
  type DatabaseData,
  type DbRow,
} from "@/lib/database-model";
import { AddLane } from "./add-lane";
import { CellSummary, StatusIcon } from "./cells";
import { LaneTitle } from "./lane-title";
import { useLaneReorder } from "./lane-reorder";
import { useStableKeys } from "./stable-keys";
import type { Apply } from "./table-view";

interface Drop {
  column: string | null;
  before: string | null;
}

export function BoardView({ db, apply, openRow }: { db: DatabaseData; apply: Apply; openRow: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const refocus = useRef<string | null>(null);
  const dragging = useRef<string | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [adding, setAdding] = useState(false);
  const draft = useRef<HTMLElement>(null);
  const focusLane = useRef<string | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const property = groupProperty(db);
  const keys = useStableKeys();
  const [announced, setAnnounced] = useState("");
  const helpId = useId();
  const laneNames = (property?.options ?? []).map((o) => o.name);
  const reorder = useLaneReorder(
    root,
    laneNames,
    (name, to) => property && apply((now) => moveOptionTo(now, property.name, name, to)),
    setAnnounced
  );

  const [moreRight, setMoreRight] = useState(false);
  const measure = () => {
    const el = root.current;
    if (el) setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };
  // Lanes and cards change the scroll width without resizing the board, so measure after every render,
  // but keep one observer for the board's own size.
  useEffect(measure);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Scroll only the board sideways, never the page: scrollIntoView also moves the page when a phone keyboard opens.
  const reveal = (lane: HTMLElement | null) => {
    const board = root.current;
    if (!board || !lane) return;
    const a = lane.getBoundingClientRect();
    const b = board.getBoundingClientRect();
    if (a.left < b.left) board.scrollLeft += a.left - b.left;
    else if (a.right > b.right) board.scrollLeft += a.right - b.right;
  };

  useEffect(() => {
    if (adding) reveal(draft.current);
  }, [adding]);

  useEffect(() => () => clearTimeout(focusTimer.current), []);

  useEffect(() => {
    if (!focusLane.current) return;
    const lane = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-lane]") ?? []).find(
      (el) => el.dataset.lane === focusLane.current
    );
    if (!lane) return;
    lane.querySelector<HTMLElement>("h4 button")?.focus({ preventScroll: true });
    reveal(lane);
    focusLane.current = null;
  });

  useEffect(() => {
    if (!refocus.current) return;
    root.current?.querySelector<HTMLElement>(`[data-card="${refocus.current}"] select`)?.focus();
    refocus.current = null;
  });

  if (!property) {
    return (
      <div className="px-2 py-6 text-sm text-muted-foreground">
        <p>A board needs a status or select property to group the rows by.</p>
        <button
          type="button"
          onClick={() => apply((current) => addProperty(current, "status", "Status").db)}
          className="mt-3 inline-flex h-8 items-center gap-2 rounded-md border px-3 text-foreground transition-colors duration-120 hover:bg-accent [@media(pointer:coarse)]:h-10"
        >
          <Plus aria-hidden size={14} />
          Add a status property
        </button>
      </div>
    );
  }

  const title = db.properties[0];
  const columns = boardColumns(db, property).filter((column) => column.key !== null || column.rows.length > 0);
  const shown = db.properties.filter((p) => p !== title && p.name !== property.name).slice(0, 3);

  const addCard = (key: string | null) => {
    let id = "";
    apply((current) => {
      const next = addRow(current);
      id = next.id;
      return key === null ? next.db : setCell(next.db, next.id, property.name, key);
    });
    openRow(id);
  };

  const target = (event: DragEvent<HTMLElement>, column: string | null): Drop => {
    const cards = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-card]"));
    const next = cards.find((card) => {
      const box = card.getBoundingClientRect();
      return event.clientY < box.top + box.height / 2 && card.dataset.card !== dragging.current;
    });
    return { column, before: next?.dataset.card ?? null };
  };

  const renameLane = (from: string, to: string) =>
    apply((now) => {
      const next = renameOption(now, property.name, from, to);
      const index = now.properties.find((p) => p.name === property.name)?.options?.findIndex((o) => o.name === from) ?? -1;
      const renamed = next.properties.find((p) => p.name === property.name)?.options?.[index]?.name;
      if (renamed && renamed !== from) keys.renamed(from, renamed);
      return next;
    });

  const createLane = (to: string, how: "enter" | "escape" | "blur") => {
    setAdding(false);
    if (how === "enter") {
      focusLane.current = freeOptionName(db, property.name, to);
      clearTimeout(focusTimer.current);
      focusTimer.current = setTimeout(() => (focusLane.current = null), 1000);
    }
    apply((now) => addLane(now, property.name, to).db);
  };

  const clear = () => {
    dragging.current = null;
    setLifted(null);
    setDrop(null);
  };

  const card = (row: DbRow) => {
    const name = String(cellOf(row, title.name) ?? "") || "Untitled";
    const current = (cellOf(row, property.name) as string | undefined) ?? "";
    const chips = shown.filter((p) => cellOf(row, p.name) !== undefined);
    return (
      <div key={row.id}>
        {drop?.before === row.id && <div className="mb-2 h-0.5 rounded bg-foreground/40" />}
        <div
          data-card={row.id}
          draggable
          onDragStart={(event) => {
            dragging.current = row.id;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", name);
            setTimeout(() => dragging.current === row.id && setLifted(row.id));
          }}
          onDragEnd={clear}
          className={cn(
            "group/card relative rounded-md border bg-background transition-opacity duration-120",
            lifted === row.id && "opacity-40"
          )}
        >
          <button
            type="button"
            onClick={() => openRow(row.id)}
            aria-label={`Open ${name}`}
            className="block w-full cursor-pointer rounded-md px-2.5 py-2 pr-9 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className={cn("block text-sm leading-snug", name === "Untitled" && "text-muted-foreground")}>
              {name}
            </span>
            {chips.length > 0 && (
              <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                {chips.map((p) => (
                  <CellSummary key={p.name} property={p} value={cellOf(row, p.name)} />
                ))}
              </span>
            )}
          </button>
          <label
            title="Move to"
            className="absolute right-1 top-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity duration-120 focus-within:opacity-100 focus-within:ring-2 focus-within:ring-ring hover:bg-accent hover:text-foreground group-hover/card:opacity-100 [@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
          >
            <ArrowRightLeft aria-hidden size={14} />
            <select
              aria-label={`Move ${name} to`}
              value={current}
              onChange={(event) => {
                apply((now) => moveRow(now, row.id, property.name, event.target.value || null));
                refocus.current = row.id;
                setTimeout(() => (refocus.current = null), 500);
              }}
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              <option value="">No {property.name}</option>
              {property.options?.map((option) => (
                <option key={option.name} value={option.name}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    );
  };

  return (
    <div ref={root} data-more-right={moreRight || undefined} onScroll={measure} className="notes-board relative flex items-start gap-3 overflow-x-auto pb-2">
      {columns.map((column) => {
        const name = column.key ?? `No ${property.name}`;
        const over = drop?.column === column.key;
        return (
          <section
            key={column.key === null ? "\0none" : keys.keyOf(column.key)}
            data-lane={column.key ?? undefined}
            aria-label={`${name}, ${column.rows.length} ${column.rows.length === 1 ? "card" : "cards"}`}
            onDragOver={(event) => {
              if (!dragging.current) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              const next = target(event, column.key);
              if (!drop || drop.column !== next.column || drop.before !== next.before) setDrop(next);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null);
            }}
            onDrop={(event) => {
              event.preventDefault();
              const id = dragging.current;
              const landing = target(event, column.key);
              clear();
              if (id) apply((now) => moveRow(now, id, property.name, column.key, landing.before));
            }}
            className={cn(
              "group/lane w-64 shrink-0 rounded-lg bg-muted/50 p-2 transition-colors duration-120 [@media(max-width:480px)]:w-60",
              over && "bg-muted",
              reorder.drag?.name === column.key && "opacity-40"
            )}
          >
            <header className="mb-2 flex items-center gap-1.5 px-1">
              {column.key !== null && (
                <button
                  type="button"
                  data-grip
                  draggable={false}
                  aria-label={`Move lane ${column.key}`}
                  aria-describedby={helpId}
                  title="Drag to move this lane. Keyboard: Enter, then arrow keys"
                  onPointerDown={(event) => reorder.start(event, column.key!)}
                  onKeyDown={(event) => reorder.key(event, column.key!)}
                  onBlur={reorder.blur}
                  style={{ touchAction: "none" }}
                  className={cn(
                    "-ml-1 flex h-7 w-5 shrink-0 cursor-grab select-none items-center justify-center rounded text-muted-foreground opacity-0 outline-none transition-opacity duration-120 hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/lane:opacity-100 [@media(hover:none)]:opacity-100 [@media(pointer:coarse)]:focus-visible:ring-inset [@media(pointer:coarse)]:-ml-3 [@media(pointer:coarse)]:-mr-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11",
                    reorder.grabbed === column.key && "bg-accent opacity-100 ring-2 ring-inset ring-ring"
                  )}
                >
                  <GripVertical aria-hidden size={14} />
                </button>
              )}
              {column.key !== null && property.type === "status" && <StatusIcon group={column.group} />}
              {column.key === null ? (
                <h4 className="min-w-0 flex-1 truncate text-sm font-medium">{name}</h4>
              ) : (
                <LaneTitle name={column.key} onRename={(to) => renameLane(column.key!, to)} />
              )}
              <span className="text-xs tabular-nums text-muted-foreground">{column.rows.length}</span>
              <button
                type="button"
                aria-label={`Add a card to ${name}`}
                title="Add a card"
                onClick={() => addCard(column.key)}
                className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors duration-120 hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10"
              >
                <Plus aria-hidden size={14} />
              </button>
            </header>
            <div className="min-h-8 space-y-2">
              {column.rows.map(card)}
              {over && drop.before === null && <div className="h-0.5 rounded bg-foreground/40" />}
            </div>
          </section>
        );
      })}
      {adding && (
        <section
          ref={draft}
          aria-label="New lane"
          className="w-64 shrink-0 rounded-lg bg-muted/50 p-2 [@media(max-width:480px)]:w-60"
        >
          <header className="flex items-center gap-1.5 px-1">
            {property.type === "status" && <StatusIcon group="todo" />}
            <LaneTitle name={freeOptionName(db, property.name)} onRename={createLane} onCancel={(how) => {
                setAdding(false);
                if (how !== "blur") requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-add-lane]")?.focus());
              }} />
            <span className="text-xs tabular-nums text-muted-foreground">0</span>
          </header>
        </section>
      )}
      <AddLane onAdd={() => setAdding(true)} />
      {reorder.drag?.bar != null && (
        <div aria-hidden className="pointer-events-none absolute inset-y-0 z-10 w-1 -translate-x-1/2 rounded bg-foreground/60" style={{ left: reorder.drag.bar }} />
      )}
      {reorder.drag && (
        <div
          ref={reorder.ghost}
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-50 max-w-56 truncate rounded-md border bg-background px-2.5 py-1 text-sm font-medium shadow-md"
        >
          {reorder.drag.name}
        </div>
      )}
      <span id={helpId} className="sr-only">
        Drag to reorder, or press Enter, move with the arrow keys, then Enter again to drop.
      </span>
      <span role="status" aria-live="polite" className="sr-only">
        {announced}
      </span>
    </div>
  );
}
