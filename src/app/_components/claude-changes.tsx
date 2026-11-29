"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Extension, type Editor, type JSONContent } from "@tiptap/react";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { describe, diffUnits, summarize, unitsOf } from "@/lib/block-diff";

/**
 * What an MCP client (Claude) changed on the page since the owner last saved it. The
 * blocks it added or changed get a quiet rule in the margin, and the save status lists
 * the changes in words. Nothing here touches the document: the marks are decorations,
 * so they never save, and they follow the blocks as the owner types around them.
 */

export interface ClaudeChange {
  /** In words: "Added a to-do at the end: “Book the cabin”". */
  text: string;
  /** Where it is in the page now, kept current as the page is edited. */
  at: number;
}

interface ChangesState {
  decorations: DecorationSet;
  changes: ClaudeChange[];
  /** Short, for a screen reader: "added 1 to-do". */
  summary: string;
}

const EMPTY: ChangesState = { decorations: DecorationSet.empty, changes: [], summary: "" };

export const claudeChangesKey = new PluginKey<ChangesState>("claudeChanges");

/** Measure the page against this earlier body (null: nothing to show). */
export function setChangesBase(editor: Editor, base: JSONContent | null | undefined) {
  if (editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(claudeChangesKey, { base: base ?? null }).setMeta("addToHistory", false));
}

function measure(state: EditorState, base: JSONContent | null): ChangesState {
  if (!base) return EMPTY;
  let before;
  try {
    before = state.schema.nodeFromJSON(base.type ? base : { type: "doc", ...base });
  } catch {
    // Written by another version of the schema: there's nothing sound to compare with.
    return EMPTY;
  }
  const { doc } = state;
  const found = diffUnits(unitsOf(before), unitsOf(doc), doc.content.size);
  const marks = found
    .filter((change) => change.kind !== "removed")
    .flatMap((change) =>
      change.units.map((unit) => Decoration.node(unit.pos, unit.pos + unit.node.nodeSize, { "data-claude-changed": "" }))
    );
  return {
    decorations: DecorationSet.create(doc, marks),
    changes: found.map((change) => ({ text: describe(change), at: change.at })),
    summary: summarize(found),
  };
}

export const ClaudeChanges = Extension.create({
  name: "claudeChanges",
  addProseMirrorPlugins() {
    return [
      new Plugin<ChangesState>({
        key: claudeChangesKey,
        state: {
          init: () => EMPTY,
          apply(tr, value, _old, state) {
            const meta = tr.getMeta(claudeChangesKey) as { base: JSONContent | null } | undefined;
            if (meta) return measure(state, meta.base);
            if (!tr.docChanged || value === EMPTY) return value;
            return {
              ...value,
              decorations: value.decorations.map(tr.mapping, tr.doc),
              changes: value.changes.map((change) => ({ ...change, at: tr.mapping.map(change.at, -1) })),
            };
          },
        },
        props: {
          decorations: (state) => claudeChangesKey.getState(state)?.decorations,
        },
      }),
    ];
  },
});

/** The changes as they stand, for the save status. */
export function useClaudeChanges(editor: Editor | null): ChangesState {
  return useSyncExternalStore(
    (listener) => {
      if (!editor) return () => {};
      editor.on("transaction", listener);
      return () => void editor.off("transaction", listener);
    },
    () => (editor && !editor.isDestroyed ? (claudeChangesKey.getState(editor.state) ?? EMPTY) : EMPTY),
    () => EMPTY
  );
}

/** Puts the cursor in the changed block and brings it to the middle of the screen. */
export function goToChange(editor: Editor, at: number) {
  const { view, state } = editor;
  const pos = Math.min(at, state.doc.content.size);
  const selection = TextSelection.near(state.doc.resolve(Math.min(pos + 1, state.doc.content.size)));
  view.dispatch(state.tr.setSelection(selection));
  view.dom.focus({ preventScroll: true });
  const dom = view.nodeDOM(pos);
  const target = dom instanceof HTMLElement ? dom : view.domAtPos(selection.from).node.parentElement;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
}

/** Brings a change to the middle of the screen without moving focus or the cursor. */
export function revealChange(editor: Editor, at: number) {
  const dom = editor.view.nodeDOM(Math.min(at, editor.state.doc.content.size));
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (dom instanceof HTMLElement) dom.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
}

interface Mark {
  top: number;
  height: number;
}

/**
 * The rules in the margin, one per run of changed blocks. Drawn in one column beside the
 * page, measured from the marked blocks, so a changed list item and a changed paragraph
 * line up, and blocks that touch share one rule.
 */
export function ClaudeMarks({ editor }: { editor: Editor }) {
  const [marks, setMarks] = useState<Mark[]>([]);
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const origin = layer.current?.getBoundingClientRect();
        if (!origin || editor.isDestroyed) return;
        const next: Mark[] = [];
        for (const element of Array.from(editor.view.dom.querySelectorAll<HTMLElement>("[data-claude-changed]"))) {
          const box = element.getBoundingClientRect();
          // Inside a closed toggle: nothing on screen to mark.
          if (!box.height) continue;
          const top = box.top - origin.top;
          const last = next[next.length - 1];
          if (last && top - (last.top + last.height) < 12) {
            last.height = Math.max(last.height, top + box.height - last.top);
          } else {
            next.push({ top, height: box.height });
          }
        }
        setMarks((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
      });
    };
    update();
    editor.on("transaction", update);
    const resize = new ResizeObserver(update);
    resize.observe(editor.view.dom);
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("transaction", update);
      resize.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [editor]);

  return (
    <div ref={layer} aria-hidden className="pointer-events-none absolute inset-x-0 top-0">
      {/* Keyed by order, so a rule that moves as text above it grows doesn't fade in again. */}
      {marks.map((mark, index) => (
        <div key={index} className="notes-claude-mark" style={{ top: mark.top, height: mark.height }} />
      ))}
    </div>
  );
}
