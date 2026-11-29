import type { Editor, JSONContent } from "@tiptap/react";
import { Selection, TextSelection, type Transaction } from "@tiptap/pm/state";

const EMPTY_DOC: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };

export function applyRemoteContent(editor: Editor, content: JSONContent | null): void {
  const { state } = editor;
  let next;
  try {
    next = editor.schema.nodeFromJSON(content ?? EMPTY_DOC);
    next.check();
  } catch {
    editor.commands.setContent(content ?? "", { emitUpdate: false });
    return;
  }

  const start = state.doc.content.findDiffStart(next.content);
  if (start == null) return;
  let { a: endA, b: endB } = state.doc.content.findDiffEnd(next.content)!;
  const overlap = start - Math.min(endA, endB);
  if (overlap > 0) {
    endA += overlap;
    endB += overlap;
  }

  const before = state.selection;
  let tr: Transaction = state.tr.replace(start, endA, next.slice(start, endB));
  if (!tr.doc.eq(next)) {
    tr = state.tr.replaceWith(0, state.doc.content.size, next.content);
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(before.head, tr.doc.content.size))));
  } else if (before.to <= start) {
    tr.setSelection(Selection.fromJSON(tr.doc, before.toJSON()));
  }

  tr.setMeta("addToHistory", false).setMeta("preventUpdate", true);
  editor.view.dispatch(tr);
}
