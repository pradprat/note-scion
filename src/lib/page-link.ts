import { Node, mergeAttributes } from "@tiptap/core";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

const LINE = `^ {0,3}\\[((?:\\\\.|[^\\]\\\\\\n])*)\\]\\((?:https?://[^\\s/)]+)?(?:/notes)?/(${UUID})\\)[ \\t]*`;
const PAGE_LINE = new RegExp(`${LINE}(?:\\n|$)`, "i");
const ANY_PAGE_LINE = new RegExp(`${LINE}$`, "im");

function linkText(label: string): string {
  return label.replace(/[\\[\]]/g, "\\$&").replace(/\s+/g, " ").trim() || "Untitled";
}

export const PageLink = Node.create({
  name: "pageLink",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-page-link"),
        renderHTML: (attributes) => ({ "data-page-link": attributes.id }),
      },
      label: { default: null, rendered: false },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-page-link]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes),
      ["a", { href: `/${node.attrs.id}` }, node.attrs.label || "Untitled"],
    ];
  },

  markdownTokenName: "pageLink",

  markdownTokenizer: {
    name: "pageLink",
    level: "block",
    start: (src) => ANY_PAGE_LINE.exec(src)?.index ?? -1,
    tokenize(src) {
      const match = PAGE_LINE.exec(src);
      if (!match) return undefined;
      return { type: "pageLink", raw: match[0], text: match[1], id: match[2].toLowerCase() };
    },
  },

  parseMarkdown: (token, helpers) =>
    helpers.createNode("pageLink", { id: token.id as string, label: token.text ?? null }),

  renderMarkdown: (node) => `[${linkText(node.attrs?.label ?? "")}](/${node.attrs?.id})`,
});
