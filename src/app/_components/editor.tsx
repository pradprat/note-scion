"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import { Placeholder } from "@tiptap/extensions";
import { ClaudeChanges, ClaudeMarks } from "./claude-changes";
import { Selection } from "@tiptap/pm/state";
import { toast } from "@/lib/toast";
import type { EditorView } from "@tiptap/pm/view";
import { noteExtensions } from "@/lib/schema";
import { PageLink } from "@/lib/page-link";
import { DateMention } from "@/lib/date-mention";
import { Toggle } from "@/lib/toggle";
import { Database } from "@/lib/database";
import { NoteImage } from "@/lib/image";
import { SlashCommand, slashKey } from "./slash-command";
import { PageBlock } from "./page-link-view";
import { DateChip, DateCommand, dateKey } from "./date-mention";
import { ToggleBehavior, ToggleBlock } from "./toggle-view";
import { DatabaseBlock } from "./database/database-block";
import { ImageBlock } from "./image-view";
import { useBackend } from "./backend";
import { isImageFile } from "./image-upload";

type ChromeComponent = ComponentType<{ editor: Editor }>;
const loadChrome = () => import("./editor-chrome").then((module) => module.default as ChromeComponent);

function useEditorChrome(enabled: boolean): ChromeComponent | null {
  const [chrome, setChrome] = useState<ChromeComponent | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void loadChrome().then((component) => {
      if (live) setChrome(() => component);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return chrome;
}

function leavesTop(view: EditorView, event: KeyboardEvent): boolean {
  if (event.key !== "ArrowUp" && event.key !== "Backspace") return false;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return false;
  const { state } = view;
  if (!state.selection.empty || slashKey.getState(state)?.active || dateKey.getState(state)?.active) return false;
  const { $from } = state.selection;
  if ($from.start() !== Selection.atStart(state.doc).$from.start()) return false;

  if (event.key === "ArrowUp") return view.endOfTextblock("up");

  if ($from.parentOffset !== 0 || $from.depth !== 1 || $from.parent.type.name !== "paragraph") return false;
  if ($from.parent.content.size === 0 && state.doc.childCount > 1) {
    view.dispatch(state.tr.delete($from.before(), $from.after()));
  }
  return true;
}

function imageFiles(files: FileList | null | undefined): File[] {
  return files ? Array.from(files).filter(isImageFile) : [];
}

function insertImage(view: EditorView, image: { src: string; width: number; height: number }) {
  const type = view.state.schema.nodes.noteImage;
  if (!type) return;
  const node = type.create({ src: image.src, alt: "Pasted image", width: image.width, height: image.height });
  const { selection } = view.state;
  const { $from } = selection;
  const emptyLine = selection.empty && $from.parent.isTextblock && $from.parent.content.size === 0 && $from.depth === 1;
  const at = emptyLine ? $from.before() : selection.empty && $from.depth >= 1 ? $from.after(1) : selection.to;
  let tr = view.state.tr;
  if (emptyLine) tr = tr.replaceWith($from.before(), $from.after(), node);
  else tr = tr.insert(at, node);
  const end = at + node.nodeSize;
  if (end >= tr.doc.content.size) tr = tr.insert(end, view.state.schema.nodes.paragraph.create());
  tr = tr.setSelection(Selection.near(tr.doc.resolve(Math.min(end, tr.doc.content.size)), 1));
  view.dispatch(tr.scrollIntoView());
}

export default function NoteEditor({
  content,
  onChange,
  onReady,
  onExitTop,
  onCreateChild,
  onOpenPage,
}: {
  content: JSONContent | null;
  onChange: (content: JSONContent) => void;
  onReady?: (editor: Editor) => void;
  onExitTop?: () => void;
  onCreateChild?: () => Promise<string | null>;
  onOpenPage?: (id: string) => void;
}) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onExitTopRef = useRef(onExitTop);
  onExitTopRef.current = onExitTop;
  const onCreateChildRef = useRef(onCreateChild);
  onCreateChildRef.current = onCreateChild;
  const onOpenPageRef = useRef(onOpenPage);
  onOpenPageRef.current = onOpenPage;
  const { addImage } = useBackend();
  const addImageRef = useRef(addImage);
  addImageRef.current = addImage;

  const addImages = useCallback(async (view: EditorView, files: File[]) => {
    for (const file of files) {
      const note = toast.loading("Adding image…");
      try {
        insertImage(view, await addImageRef.current(file));
        toast.dismiss(note);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "The image couldn't be added.", { id: note });
      }
    }
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ...noteExtensions.filter(
        (extension) =>
          extension !== PageLink && extension !== DateMention && extension !== Toggle && extension !== Database && extension !== NoteImage
      ),
      DateChip,
      DatabaseBlock,
      ImageBlock,
      ToggleBlock,
      ToggleBehavior,
      PageBlock.configure({
        createChild: () => onCreateChildRef.current?.() ?? Promise.resolve(null),
        openPage: (id) => onOpenPageRef.current?.(id),
      }),
      Placeholder.configure({
        placeholder: ({ node, pos, editor }) => {
          if (node.type.name === "heading") return "Heading";
          if (node.type.name === "toggleSummary") {
            const level = editor.state.doc.resolve(pos).parent.attrs.level as number;
            return level ? `Toggle heading ${level}` : "Toggle";
          }
          return "Type '/' for commands";
        },
      }),
      SlashCommand,
      DateCommand,
      ClaudeChanges,
    ],
    content: content ?? "",
    editorProps: {
      attributes: { class: "notes-editor", "aria-label": "Page content" },
      scrollMargin: { top: 64, bottom: 32, left: 0, right: 0 },
      scrollThreshold: { top: 64, bottom: 32, left: 0, right: 0 },
      handleKeyDown: (view, event) => {
        if (!onExitTopRef.current || !leavesTop(view, event)) return false;
        event.preventDefault();
        onExitTopRef.current();
        return true;
      },
      handlePaste: (view, event) => {
        const files = imageFiles(event.clipboardData?.files);
        if (!files.length || event.clipboardData?.getData("text/plain")) return false;
        event.preventDefault();
        void addImages(view, files);
        return true;
      },
      handleDrop: (view, event) => {
        const files = imageFiles(event.dataTransfer?.files);
        if (!files.length) return false;
        event.preventDefault();
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (at) view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(at.pos))));
        void addImages(view, files);
        return true;
      },
      handleClick: (_view, _pos, event) => {
        if (!(event.metaKey || event.ctrlKey)) return false;
        const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
        if (!link || link.closest("[data-page-link]")) return false;
        window.open(link.href, "_blank", "noopener,noreferrer");
        return true;
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(editor.getJSON()),
  });

  const Chrome = useEditorChrome(Boolean(editor));

  useEffect(() => {
    if (editor && onReady) onReady(editor);
  }, [editor, onReady]);

  if (!editor) return <div className="notes-editor min-h-40" aria-hidden />;

  return (
    <div className="relative">
      {Chrome && <Chrome editor={editor} />}
      <ClaudeMarks editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}
