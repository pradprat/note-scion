import { Node } from "@tiptap/core";
import { fullDate, parseISODate } from "./dates";

const MENTION = /^@(\d{4}-\d{2}-\d{2})(?![\w-])/;
const ANY_MENTION = /(?:^|[^\w@.-])@\d{4}-\d{2}-\d{2}(?![\w-])/;

export const DateMention = Node.create({
  name: "dateMention",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      date: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-date"),
        renderHTML: (attributes) => ({ "data-date": attributes.date }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-date]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", HTMLAttributes, `@${fullDate(node.attrs.date)}`];
  },

  renderText: ({ node }) => fullDate(node.attrs.date),

  markdownTokenName: "dateMention",

  markdownTokenizer: {
    name: "dateMention",
    level: "inline",
    start: (src) => {
      const match = ANY_MENTION.exec(src);
      if (!match) return -1;
      return match.index + match[0].indexOf("@");
    },
    tokenize(src, tokens) {
      const before = tokens?.at(-1)?.raw?.slice(-1);
      if (before && /[\w@.-]/.test(before)) return undefined;
      const match = MENTION.exec(src);
      if (!match || !parseISODate(match[1])) return undefined;
      return { type: "dateMention", raw: match[0], date: match[1] };
    },
  },

  parseMarkdown: (token, helpers) => helpers.createNode("dateMention", { date: token.date as string }),

  renderMarkdown: (node) => `@${node.attrs?.date}`,
});
