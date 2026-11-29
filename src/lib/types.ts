import type { JSONContent } from "@tiptap/core";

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
  mcpEdit: McpEdit | null;
}

export interface McpEdit {
  client: string | null;
  at: string;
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

export interface TrashItem {
  id: string;
  title: string;
  icon: string | null;
  deletedAt: string;
  parentTitle: string | null;
  subPageCount: number;
}

export interface Snippet {
  before: string;
  match: string;
  after: string;
}

export interface SearchHit extends NoteNode {
  snippet: Snippet | null;
}
