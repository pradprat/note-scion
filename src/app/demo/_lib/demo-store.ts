import type { JSONContent } from "@tiptap/core";
import type { UpdateResult } from "@/lib/db";
import { snippetAround } from "@/lib/snippet";
import type { NoteNode, NotePage, NotePatch, SearchHit, TrashItem } from "@/lib/types";
import type { MoveResult } from "../../actions";
import { prepareImage, toDataUrl } from "../../_components/image-upload";
import type { NotesBackend } from "../../_components/backend";

/**
 * The demo's database: every page lives in this browser's localStorage, nothing leaves
 * it. Mirrors what src/lib/db.ts does in Postgres (versions, trash, moves, search) so the
 * shared views behave the same. Another tab on the demo sees changes through the storage
 * event, just as the real app sees Claude's edits.
 */

const KEY = "note-scion:demo:v1";
export const DEMO_BASE = "/demo";

/**
 * Demo URLs. A page is `/demo?page=<id>` rather than `/demo/<id>`: every demo route is then
 * a static file, so visitors never cost a server render.
 */
export function demoHref(path: string): string {
  if (path === "/") return DEMO_BASE;
  const id = /^\/([0-9a-f-]{36})$/i.exec(path)?.[1];
  return id ? `${DEMO_BASE}?page=${id}` : `${DEMO_BASE}${path}`;
}
const TRASH_DAYS = 30;
const SEARCH_LIMIT = 12;

interface StoredPage extends NotePage {
  deletedAt: string | null;
}

interface State {
  pages: StoredPage[];
  /** The sample page that explains Claude, where the demo can simulate an edit from it. */
  claudePageId?: string | null;
}

let state: State | null = null;
let ready: Promise<void> | null = null;
let lastStamp = 0;
let cachedTree: { key: string; tree: NoteNode[] } | null = null;
const listeners = new Set<() => void>();

/** A strictly increasing time, so two saves in one millisecond still differ as versions. */
function stamp(): string {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return new Date(lastStamp).toISOString();
}

function notify() {
  listeners.forEach((listener) => listener());
}

function read(): State | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as State;
    if (!Array.isArray(parsed?.pages)) return null;
    // Demos saved before the guide was tracked: find it by its sample title.
    if (parsed.claudePageId === undefined) {
      parsed.claudePageId = parsed.pages.find((p) => p.title === "Working with Claude")?.id ?? null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function commit(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or a full quota: the demo keeps working until the tab closes.
  }
  notify();
}

function current(): State {
  if (!state) throw new Error("The demo store isn't loaded yet");
  return state;
}

function purge(pages: StoredPage[]): StoredPage[] {
  const cutoff = Date.now() - TRASH_DAYS * 86_400_000;
  const gone = new Set(pages.filter((p) => p.deletedAt && Date.parse(p.deletedAt) < cutoff).map((p) => p.id));
  if (!gone.size) return pages;
  // Sub-pages go with them, as the cascade does in Postgres.
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of pages) {
      if (p.parentId && gone.has(p.parentId) && !gone.has(p.id)) {
        gone.add(p.id);
        grew = true;
      }
    }
  }
  return pages.filter((p) => !gone.has(p.id));
}

/** Loads the saved demo, or writes the sample workspace the first time. */
export function loadDemo(): Promise<void> {
  ready ??= (async () => {
    const saved = read();
    if (saved) {
      state = { ...saved, pages: purge(saved.pages) };
    } else {
      await reseed();
    }
    window.addEventListener("storage", (event) => {
      if (event.key !== KEY) return;
      const fresh = read();
      if (fresh) {
        state = fresh;
        notify();
      } else {
        // Cleared elsewhere: start over here too.
        void reseed();
      }
    });
  })();
  return ready;
}

/** Throws the demo away and writes the sample workspace again. */
export async function reseed(): Promise<void> {
  const { samplePages } = await import("./seed");
  const now = stamp();
  // Phones and tablets get instructions for touch (no hover, no Ctrl K).
  const { pages, claudePageId } = samplePages(window.matchMedia("(hover: none)").matches);
  commit({
    pages: pages.map((page) => ({ ...page, updatedAt: now, mcpEdit: null, deletedAt: null })),
    claudePageId,
  });
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isLoaded = () => state !== null;

/** The page that explains Claude, unless it was deleted for good. */
export const claudePageId = () => current().claudePageId ?? null;

const live = (pages: StoredPage[]) => pages.filter((p) => !p.deletedAt);
const toNode = ({ id, parentId, title, icon, position }: StoredPage): NoteNode => ({
  id,
  parentId,
  title,
  icon,
  position,
});
// Pages saved before `mcpEdit` existed have none: read that as the owner's edit. Ones
// saved before it kept the earlier version have no base to compare with.
const toPage = ({ deletedAt: _deleted, ...page }: StoredPage): NotePage => ({
  ...page,
  mcpEdit: page.mcpEdit ? { ...page.mcpEdit, base: page.mcpEdit.base ?? null } : null,
});

/** The sidebar tree. The same array comes back until a title, icon or place changes. */
export function getTree(): NoteNode[] {
  const nodes = live(current().pages).map(toNode);
  const key = JSON.stringify(nodes);
  if (cachedTree?.key !== key) cachedTree = { key, tree: nodes };
  return cachedTree.tree;
}

/** The stored page; the same object until it is saved again. */
export function peekPage(id: string): NotePage | null {
  const page = current().pages.find((p) => p.id === id && !p.deletedAt);
  return page ? (pageCache.get(page) ?? cachePage(page)) : null;
}

const pageCache = new WeakMap<StoredPage, NotePage>();
function cachePage(page: StoredPage): NotePage {
  const view = toPage(page);
  pageCache.set(page, view);
  return view;
}

export function firstRootId(): string | null {
  const roots = getTree()
    .filter((n) => n.parentId === null)
    .sort((a, b) => a.position - b.position);
  return roots[0]?.id ?? null;
}

function nextPosition(pages: StoredPage[], parentId: string | null, except?: string): number {
  const siblings = live(pages).filter((p) => p.parentId === parentId && p.id !== except);
  return siblings.reduce((max, p) => Math.max(max, p.position), 0) + 1;
}

function descendants(pages: StoredPage[], id: string, sameDelete?: string | null): Set<string> {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of pages) {
      if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) {
        if (sameDelete !== undefined && p.deletedAt !== sameDelete) continue;
        ids.add(p.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** The first run of text in a page that contains `q` (lower case), as Postgres finds it. */
function firstTextWith(node: JSONContent | null | undefined, q: string): string | null {
  if (!node) return null;
  if (typeof node.text === "string") return node.text.toLowerCase().includes(q) ? node.text : null;
  for (const child of node.content ?? []) {
    const hit = firstTextWith(child, q);
    if (hit !== null) return hit;
  }
  return null;
}

let cachedTrash: { state: State; items: TrashItem[] } | null = null;

/** The trash, one entry per delete; the same array until the pages change. */
export function getTrash(): TrashItem[] {
  const now = current();
  if (cachedTrash?.state !== now) cachedTrash = { state: now, items: listTrash(now.pages) };
  return cachedTrash.items;
}

function listTrash(pages: StoredPage[]): TrashItem[] {
  const byId = new Map(pages.map((p) => [p.id, p]));
  return pages
    .filter((p) => {
      if (!p.deletedAt) return false;
      const parent = p.parentId ? byId.get(p.parentId) : undefined;
      return !parent || parent.deletedAt !== p.deletedAt;
    })
    .sort((a, b) => Date.parse(b.deletedAt!) - Date.parse(a.deletedAt!))
    .map((p) => {
      const parent = p.parentId ? byId.get(p.parentId) : undefined;
      return {
        id: p.id,
        title: p.title,
        icon: p.icon,
        deletedAt: p.deletedAt!,
        parentTitle: parent && !parent.deletedAt ? parent.title : null,
        subPageCount: descendants(pages, p.id, p.deletedAt).size - 1,
      };
    });
}

// ------------------------------------------------------ a stand-in for Claude

/** What the simulated Claude adds, one line per click: the first not on the page yet. */
const CLAUDE_TODOS = [
  "Deploy my own copy and connect Claude to it",
  "Ask Claude what's on my reading list",
  "Turn the trip ideas into a plan for each day",
  "Ask Claude to add a packing list for the trip",
  "Have Claude sort the reading list by length",
];
let claudeTurn = 0;

const textOf = (node: { text?: string; content?: unknown[] }): string =>
  (node.text ?? "") + (node.content ?? []).map((child) => textOf(child as typeof node)).join("\n");

/** The next to-do this page doesn't already have, so a reload doesn't repeat one. */
function nextTodo(pageText: string): string {
  const fresh = CLAUDE_TODOS.find((todo) => !pageText.includes(todo));
  return fresh ?? CLAUDE_TODOS[claudeTurn++ % CLAUDE_TODOS.length];
}

/**
 * Writes to a page the way Claude's `update_page` does in append mode: Markdown added to
 * the end of what is stored now, a new version, and the client's name on the edit. The
 * open page receives it as it would a real MCP edit, conflict included.
 */
export async function simulateClaudeEdit(id: string): Promise<void> {
  const { fromMarkdown } = await import("@/lib/markdown");
  const { pages } = current();
  const page = pages.find((p) => p.id === id && !p.deletedAt);
  if (!page) return;
  const todo = nextTodo(page.content ? textOf(page.content) : "");
  const extra = fromMarkdown(`- [ ] ${todo}`).content ?? [];
  const head = [...(page.content?.content ?? [])];
  const last = head[head.length - 1];
  if (last?.type === "paragraph" && !last.content?.length) head.pop();
  // Joins a list already at the end, so repeat clicks read as one list.
  const tail = head[head.length - 1];
  if (tail?.type === "taskList" && extra[0]?.type === "taskList") {
    head[head.length - 1] = { ...tail, content: [...(tail.content ?? []), ...(extra[0].content ?? [])] };
    extra.shift();
  }
  const at = stamp();
  const next: StoredPage = {
    ...page,
    content: { type: "doc", content: [...head, ...extra] },
    updatedAt: at,
    // The first edit since the visitor's last save keeps the page as they left it, as
    // the real database does, so the changes can be shown against it.
    mcpEdit: {
      client: "Claude",
      at,
      base: page.mcpEdit?.base ?? { title: page.title, icon: page.icon, content: page.content },
    },
  };
  commit({ ...current(), pages: pages.map((p) => (p.id === id ? next : p)) });
}

// --------------------------------------------------------------- the backend

class DemoError extends Error {}

const MAX_TITLE = 500;
const DEMO_IMAGE_BYTES = 300_000;
const DEMO_IMAGE_EDGE = 1000;

export function createDemoBackend(): NotesBackend {
  return {
    demo: true,
    href: demoHref,
    // The views subscribe to the store, so changes (from other tabs too) arrive on their own.
    refresh: () => {},
    reset: reseed,

    async createPage(parentId, title) {
      const { pages } = current();
      if (parentId && !live(pages).some((p) => p.id === parentId)) {
        throw new DemoError("The parent page doesn't exist or is in the trash");
      }
      const page: StoredPage = {
        id: crypto.randomUUID(),
        parentId,
        title: (title ?? "").replace(/\n/g, " ").trim().slice(0, MAX_TITLE),
        icon: null,
        position: nextPosition(pages, parentId),
        content: null,
        updatedAt: stamp(),
        mcpEdit: null,
        deletedAt: null,
      };
      commit({ ...current(), pages: [...pages, page] });
      return toNode(page);
    },

    async getPage(id) {
      return peekPage(id);
    },

    async updatePage(id, patch: NotePatch, baseUpdatedAt): Promise<UpdateResult> {
      const { pages } = current();
      const page = pages.find((p) => p.id === id && !p.deletedAt);
      if (!page) return { status: "missing" };
      if (baseUpdatedAt !== null && Date.parse(page.updatedAt) !== Date.parse(baseUpdatedAt)) {
        return { status: "conflict" };
      }
      const next: StoredPage = {
        ...page,
        ...(patch.title !== undefined && { title: patch.title.slice(0, MAX_TITLE) }),
        ...(patch.icon !== undefined && { icon: patch.icon }),
        ...(patch.content !== undefined && { content: patch.content }),
        updatedAt: stamp(),
        // Every write here is the visitor's own, as the owner's are in the real app.
        mcpEdit: null,
      };
      commit({ ...current(), pages: pages.map((p) => (p.id === id ? next : p)) });
      return { status: "saved", updatedAt: next.updatedAt };
    },

    async markReviewed(id) {
      const { pages } = current();
      const page = pages.find((p) => p.id === id && !p.deletedAt);
      if (!page?.mcpEdit?.base) return;
      // The version stays the same, so an open page's next save isn't a conflict.
      const next: StoredPage = { ...page, mcpEdit: { ...page.mcpEdit, base: null } };
      commit({ ...current(), pages: pages.map((p) => (p.id === id ? next : p)) });
    },

    async trashPage(id) {
      const { pages } = current();
      if (!pages.some((p) => p.id === id && !p.deletedAt)) return;
      const doomed = descendants(pages, id, null);
      const at = stamp();
      commit({ ...current(), pages: pages.map((p) => (doomed.has(p.id) ? { ...p, deletedAt: at } : p)) });
    },

    async restorePage(id) {
      const { pages } = current();
      const target = pages.find((p) => p.id === id && p.deletedAt);
      if (!target) return null;
      const back = descendants(pages, id, target.deletedAt);
      let restored = pages.map((p) => (back.has(p.id) ? { ...p, deletedAt: null } : p));
      // Its old parent is gone or still in the trash: it comes back at the top level.
      const parent = target.parentId ? restored.find((p) => p.id === target.parentId) : undefined;
      if (target.parentId && (!parent || parent.deletedAt)) {
        const position = nextPosition(restored, null, id);
        restored = restored.map((p) => (p.id === id ? { ...p, parentId: null, position } : p));
      }
      commit({ ...current(), pages: restored });
      const page = restored.find((p) => p.id === id);
      return page ? toNode(page) : null;
    },

    async deleteForever(id) {
      const { pages } = current();
      if (!pages.some((p) => p.id === id && p.deletedAt)) return;
      const gone = descendants(pages, id);
      commit({ ...current(), pages: pages.filter((p) => !gone.has(p.id)) });
    },

    async emptyTrash() {
      const { pages } = current();
      const trashed = pages.filter((p) => p.deletedAt);
      const gone = new Set<string>();
      for (const p of trashed) descendants(pages, p.id).forEach((d) => gone.add(d));
      commit({ ...current(), pages: pages.filter((p) => !gone.has(p.id)) });
    },

    async movePage(id, parentId, position): Promise<MoveResult> {
      const { pages } = current();
      if (parentId === id) return { ok: false, message: "A page can't be moved inside itself" };
      if (parentId) {
        if (!live(pages).some((p) => p.id === parentId)) {
          return { ok: false, message: "The target page doesn't exist or is in the trash" };
        }
        if (descendants(pages, id).has(parentId)) {
          return { ok: false, message: "A page can't be moved inside its own sub-page" };
        }
      }
      if (!pages.some((p) => p.id === id && !p.deletedAt)) {
        return { ok: false, message: "That page doesn't exist or is in the trash" };
      }
      // Unlike Postgres, the version stays: a move doesn't touch the page body, and a new
      // version would stop an open copy of the page from saving.
      commit({ ...current(), pages: pages.map((p) => (p.id === id ? { ...p, parentId, position } : p)) });
      return { ok: true };
    },

    async addImage(file) {
      // Pages live in localStorage (about 5 MB for everything), so demo pictures stay small.
      const image = await prepareImage(file, DEMO_IMAGE_BYTES, DEMO_IMAGE_EDGE);
      return { ...image, src: await toDataUrl(image.blob) };
    },

    async searchPages(query): Promise<SearchHit[]> {
      const q = query.trim().toLowerCase();
      if (q.length < 2) return [];
      return live(current().pages)
        .map((page) => ({ page, text: firstTextWith(page.content, q) }))
        .filter(({ page, text }) => page.title.toLowerCase().includes(q) || text !== null)
        .sort((a, b) => Date.parse(b.page.updatedAt) - Date.parse(a.page.updatedAt))
        .slice(0, SEARCH_LIMIT)
        .map(({ page, text }) => ({ ...toNode(page), snippet: text ? snippetAround(text, q) : null }));
    },
  };
}
