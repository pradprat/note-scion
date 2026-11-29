import { wrappingInputRule } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Blockquote } from "@tiptap/extension-blockquote";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { DateMention } from "./date-mention";
import { PageLink } from "./page-link";
import { Toggle, ToggleSummary } from "./toggle";
import { Database } from "./database";
import { NoteImage } from "./image";

export const noteExtensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
    codeBlock: { enableTabIndentation: true, tabSize: 2 },
    blockquote: false,
  }),
  Blockquote.extend({
    addInputRules() {
      return [wrappingInputRule({ find: /^\s*"\s$/, type: this.type })];
    },
  }),
  TaskList,
  TaskItem.configure({ nested: true, a11y: { checkboxLabel: (node) => node.textContent || "Empty to-do" } }),
  TableKit.configure({ table: { resizable: false, renderWrapper: true } }),
  PageLink,
  DateMention,
  ToggleSummary,
  Toggle,
  Database,
  NoteImage,
];
