import { Node } from "@tiptap/core";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import { newDatabase, normalizeDatabase, type DatabaseData } from "./database-model";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    database: {
      insertDatabase: () => ReturnType;
    };
  }
}

export const toAttrs = (db: DatabaseData) => ({
  title: db.title,
  properties: db.properties,
  rows: db.rows,
  views: db.views,
});

export const fromAttrs = (attrs: Record<string, unknown>): DatabaseData => normalizeDatabase(attrs);

const INFO = "note-database";
const FENCE = new RegExp(`^ {0,3}(\`{3,}|~{3,})${INFO}[ \\t]*\\n([\\s\\S]*?)\\n {0,3}\\1[ \\t]*(?:\\n|$)`);
const ANY_FENCE = new RegExp(`^ {0,3}(?:\`{3,}|~{3,})${INFO}[ \\t]*$`, "m");

export function databaseJson(db: DatabaseData): string {
  const lines = (items: unknown[]) =>
    items.length ? `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(",\n")}\n  ]` : "[]";
  return [
    "{",
    `  "title": ${JSON.stringify(db.title)},`,
    `  "properties": ${lines(db.properties)},`,
    `  "rows": ${lines(db.rows)},`,
    `  "views": ${JSON.stringify(db.views)}`,
    "}",
  ].join("\n");
}

export const Database = Node.create({
  name: "database",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      title: { default: "", rendered: false },
      properties: { default: [], rendered: false },
      rows: { default: [], rendered: false },
      views: { default: { active: "table" }, rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-database]",
        getAttrs: (element) => {
          try {
            return toAttrs(normalizeDatabase(JSON.parse(element.getAttribute("data-database") ?? "")));
          } catch {
            return false;
          }
        },
      },
    ];
  },

  renderHTML({ node }) {
    return ["div", { "data-database": JSON.stringify(toAttrs(fromAttrs(node.attrs))) }];
  },

  renderText: ({ node }) => {
    const db = fromAttrs(node.attrs);
    return `${db.title || "Database"} (${db.rows.length} ${db.rows.length === 1 ? "row" : "rows"})`;
  },

  markdownTokenName: "database",

  markdownTokenizer: {
    name: "database",
    level: "block",
    start: (src) => ANY_FENCE.exec(src)?.index ?? -1,
    tokenize(src) {
      const match = FENCE.exec(src);
      if (!match) return undefined;
      try {
        const data: unknown = JSON.parse(match[2]);
        if (typeof data !== "object" || data === null || Array.isArray(data)) return undefined;
        return { type: "database", raw: match[0], data };
      } catch {
        return undefined;
      }
    },
  },

  parseMarkdown: (token, helpers) => helpers.createNode("database", toAttrs(normalizeDatabase(token.data))),

  renderMarkdown: (node) => `\`\`\`${INFO}\n${databaseJson(fromAttrs(node.attrs ?? {}))}\n\`\`\``,

  addCommands() {
    return {
      insertDatabase:
        () =>
        ({ state, tr, dispatch }) => {
          const plan = planDatabaseInsert(state);
          if (!plan) return false;
          if (dispatch) {
            tr.replaceWith(plan.from, plan.to, Fragment.from(plan.nodes));
            if (plan.caret !== null) tr.setSelection(TextSelection.create(tr.doc, plan.caret));
            dispatch(tr.scrollIntoView());
          }
          return true;
        },
    };
  },
});

export interface DatabasePlan {
  from: number;
  to: number;
  nodes: PMNode[];
  caret: number | null;
}

export function planDatabaseInsert(state: EditorState): DatabasePlan | null {
  const { $from } = state.selection;
  if ($from.depth < 1) return null;
  const parent = $from.node(-1);
  const database = state.schema.nodes.database.create(toAttrs(newDatabase()));
  const index = $from.index(-1);
  const empty = $from.parent.isTextblock && $from.parent.content.size === 0;
  const replace = empty && parent.canReplaceWith(index, index + 1, database.type);
  const at = replace ? index : $from.indexAfter(-1);
  if (!replace && !parent.canReplaceWith(at, at, database.type)) return null;

  const from = replace ? $from.before() : $from.after();
  const last = (replace ? index + 1 : at) >= parent.childCount;
  return {
    from,
    to: replace ? $from.after() : from,
    nodes: last ? [database, state.schema.nodes.paragraph.create()] : [database],
    caret: last ? from + database.nodeSize + 1 : null,
  };
}
