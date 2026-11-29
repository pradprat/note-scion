import type { JSONContent } from "@tiptap/core";

/** A page as the sidebar needs it: everything except the body. */
export interface NoteNode {
  id: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  position: number;
}

export interface NotePage extends NoteNode {
  content: JSONContent | null;
  updatedAt: string;
  /** Set when the last edit to the title, icon or body came over MCP, not from the owner. */
  mcpEdit: McpEdit | null;
}

export interface McpEdit {
  /** The client's registered name ("Claude", "Claude Code"); null for the static token. */
  client: string | null;
  at: string;
  /**
   * The page as the owner last left it, before the first MCP edit since then: what the
   * changes are measured against. Null once the owner has reviewed them, and on pages
   * edited before it was kept.
   */
  base: McpBase | null;
}

export interface McpBase {
  title: string;
  icon: string | null;
  content: JSONContent | null;
}

export interface NotePatch {
  title?: string;
  icon?: string | null;
  content?: JSONContent;
}

/** One delete in the trash: the page that was deleted, with what it took along. */
export interface TrashItem {
  id: string;
  title: string;
  icon: string | null;
  deletedAt: string;
  /** Title of the page it was inside, if that page still exists. */
  parentTitle: string | null;
  subPageCount: number;
}

/** Where a search matched inside a page's text, split so the match can be marked. */
export interface Snippet {
  before: string;
  match: string;
  after: string;
}

/** A page found by search; `snippet` is set when the match is in its text, not its title. */
export interface SearchHit extends NoteNode {
  snippet: Snippet | null;
}
