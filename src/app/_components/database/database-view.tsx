"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronsLeftRight, ChevronsRightLeft, Pencil } from "lucide-react";
import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import { toAttrs } from "@/lib/database";
import {
  boardLabel,
  capBoardName,
  cleanBoardName,
  groupableProperties,
  groupProperty,
  normalizeDatabase,
  setBoardName,
  setTitle,
  setView,
  setWide,
} from "@/lib/database-model";
import { TextCell } from "./cells";
import { BoardView } from "./board-view";
import { rememberFocus } from "../return-focus";
import { RowDialog } from "./row-dialog";
import { TableView, type Apply } from "./table-view";

const VIEWS = [
  { id: "table", label: "Table" },
  { id: "board", label: "Board" },
] as const;

const GUTTER = 24;

// Lets a database span the scroll area (the closest <main>) instead of the padded text column
// it sits in (its parent element). It measures in a layout effect so a wide database is placed
// before the first paint, and only sets state when the numbers change.
function useBreakout(enabled: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const [nested, setNested] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const inside = !!el?.closest("blockquote, li");
    setNested(inside);
    if (inside) {
      setBox(null);
      return;
    }
    const scroller = el?.closest("main");
    const column = el?.parentElement;
    const query = typeof window.matchMedia === "function" ? window.matchMedia("(min-width: 640px)") : null;
    if (!enabled || !el || !scroller || !column || (query && !query.matches)) {
      setBox(null);
      return;
    }
    const measure = () => {
      if (query && !query.matches) {
        setBox(null);
        return;
      }
      const area = scroller.getBoundingClientRect();
      const text = column.getBoundingClientRect();
      const width = Math.max(0, scroller.clientWidth - GUTTER * 2);
      const style = getComputedStyle(column);
      const left = text.left + parseFloat(style.paddingLeft || "0");
      const next = { left: area.left + GUTTER - left, width };
      setBox((prev) => (prev && prev.left === next.left && prev.width === next.width ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    observer.observe(column);
    if (query?.addEventListener) query.addEventListener("change", measure);
    else query?.addListener(measure);
    return () => {
      observer.disconnect();
      if (query?.removeEventListener) query.removeEventListener("change", measure);
      else query?.removeListener(measure);
    };
  }, [enabled]);
  return [ref, box, nested] as const;
}

const TAB = "-mb-px h-9 border-b-2 px-2 text-sm outline-none transition-colors duration-120 focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-11";

function BoardNameField({ value, onDone }: { value: string; onDone: (name: string | null, refocus: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (name: string | null, refocus = false) => {
    if (finished.current) return;
    finished.current = true;
    onDone(name, refocus);
  };
  return (
    <input
      ref={ref}
      type="text"
      defaultValue={value}
      aria-label="Board name"
      placeholder="Board"
      onChange={(event) => {
        const capped = capBoardName(event.currentTarget.value);
        if (capped !== event.currentTarget.value) event.currentTarget.value = capped;
      }}
      onBlur={(event) => finish(event.currentTarget.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") finish(event.currentTarget.value, true);
        if (event.key === "Escape") {
          event.preventDefault();
          finish(null, true);
        }
      }}
      className={cn(TAB, "w-40 max-w-[60vw] truncate border-foreground bg-transparent font-medium text-foreground [@media(pointer:coarse)]:text-base")}
    />
  );
}

export default function DatabaseView({ node, editor, getPos }: ReactNodeViewProps) {
  const db = useMemo(() => normalizeDatabase(node.attrs), [node.attrs]);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const rowOpener = useRef<HTMLElement | null>(null);
  const showRow = useCallback((rowId: string) => {
    rememberFocus(rowOpener);
    setOpenRow(rowId);
  }, []);
  const [renaming, setRenaming] = useState(false);
  const id = useId();
  const wide = db.views.wide === true;
  const [wrapper, box, nested] = useBreakout(wide);

  const apply = useCallback<Apply>(
    (change) => {
      const pos = getPos();
      const current = pos === undefined ? null : editor.state.doc.nodeAt(pos);
      if (pos === undefined || current?.type.name !== "database") return;
      const next = change(normalizeDatabase(current.attrs));
      editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, toAttrs(next)));
    },
    [editor, getPos]
  );

  const closeRow = useCallback(() => setOpenRow(null), []);
  const groupable = groupableProperties(db);
  const board = db.views.active === "board";

  const refocusTab = useRef(false);
  useEffect(() => {
    if (renaming || !refocusTab.current) return;
    refocusTab.current = false;
    document.getElementById(`${id}-board`)?.focus();
  }, [renaming, id]);

  const finishRename = (name: string | null, refocus: boolean) => {
    refocusTab.current = refocus;
    setRenaming(false);
    if (name === null || cleanBoardName(name) === db.views.boardName) return;
    apply((current) => setBoardName(current, name));
  };

  const onTabKey = (event: KeyboardEvent) => {
    if (event.key === "F2" && board) {
      event.preventDefault();
      setRenaming(true);
      return;
    }
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = VIEWS[(VIEWS.findIndex((view) => view.id === db.views.active) + step + VIEWS.length) % VIEWS.length];
    apply((current) => setView(current, { active: next.id }));
    requestAnimationFrame(() => document.getElementById(`${id}-${next.id}`)?.focus());
  };

  return (
    <NodeViewWrapper
      ref={wrapper}
      className="notes-database my-3"
      data-database=""
      data-wide={box ? "" : undefined}
      style={box ? ({ marginLeft: box.left, width: box.width, maxWidth: "none", "--db-cols": db.properties.length } as React.CSSProperties) : undefined}
    >
      <TextCell
        value={db.title}
        onChange={(title) => apply((current) => setTitle(current, title))}
        label="Database title"
        placeholder="Untitled database"
        className="mb-1 h-auto -ml-2 py-1 text-base font-medium [@media(pointer:coarse)]:h-auto"
      />
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4 border-b">
        <div className="flex gap-1">
          <div role="tablist" aria-label="Database views" onKeyDown={onTabKey} className="flex gap-1">
            {VIEWS.map((view) => {
              const selected = view.id === db.views.active;
              const label = view.id === "board" ? boardLabel(db) : view.label;
              if (view.id === "board" && selected && renaming) {
                return <BoardNameField key={view.id} value={db.views.boardName ?? ""} onDone={finishRename} />;
              }
              return (
                <button
                  key={view.id}
                  id={`${id}-${view.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`${id}-panel`}
                  tabIndex={selected ? 0 : -1}
                  title={view.id === "board" && selected ? "Press F2 to rename" : undefined}
                  onClick={() => apply((current) => setView(current, { active: view.id }))}
                  className={cn(
                    TAB,
                    "max-w-[14rem] truncate",
                    selected
                      ? "border-foreground font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {board && !renaming && (
            <button
              type="button"
              aria-label="Rename board"
              onClick={() => setRenaming(true)}
              className="-mb-px grid h-9 w-9 shrink-0 place-items-center rounded text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
        {board && groupable.length > 0 && (
          <label className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
            Group by
            <select
              value={groupProperty(db)?.name}
              onChange={(event) => apply((current) => setView(current, { groupBy: event.target.value }))}
              className="h-7 rounded border bg-background px-1 text-sm text-foreground [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:text-base"
            >
              {groupable.map((property) => (
                <option key={property.name} value={property.name}>
                  {property.name}
                </option>
              ))}
            </select>
          </label>
        )}
          {!nested && (
          <Toggle
            pressed={wide}
            onPressedChange={(next) => apply((current) => setWide(current, next))}
            aria-label="Full width"
            title={wide ? "Back to page width" : "Use the full width of the page"}
            className="hidden h-8 w-8 min-w-0 shrink-0 place-items-center rounded px-0 focus-visible:ring-offset-0 data-[state=on]:text-foreground sm:grid [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          >
            {wide ? <ChevronsRightLeft aria-hidden className="h-4 w-4" /> : <ChevronsLeftRight aria-hidden className="h-4 w-4" />}
          </Toggle>
          )}
        </div>
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${db.views.active}`}>
        {board ? (
          <BoardView db={db} apply={apply} openRow={showRow} />
        ) : (
          <TableView db={db} apply={apply} openRow={showRow} />
        )}
      </div>
      <RowDialog db={db} rowId={openRow} apply={apply} onClose={closeRow} opener={rowOpener} />
    </NodeViewWrapper>
  );
}
