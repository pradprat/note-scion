import type { JSONContent } from "@tiptap/core";
import { normalizeDatabase } from "./database-model";
import { cleanLine, jsonSafe } from "./text-clean";
import type { NotePatch } from "./types";

export const MAX_PAGE_TITLE = 500;
const MAX_ICON = 16;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function withNormalizedDatabase(value: Record<string, unknown>): Record<string, unknown> {
  if (value.type !== "database" || !isObject(value.attrs)) return value;
  const db = normalizeDatabase(value.attrs);
  return { ...value, attrs: { title: db.title, properties: db.properties, rows: db.rows, views: db.views } };
}

function clean(value: unknown): unknown {
  if (typeof value === "string") return jsonSafe(value);
  if (Array.isArray(value)) return value.map(clean);
  if (!isObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(withNormalizedDatabase(value))) {
    Object.defineProperty(out, jsonSafe(key), { value: clean(item), enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/**
 * The one place a page write is cleaned, for every writer (the editor's autosave and MCP both end in
 * `updatePage`): titles and icons are capped by code points with unsafe characters replaced, every database
 * block goes through `normalizeDatabase` (names, cell keys, row ids, cell text), and every string and key in
 * the body is free of what `jsonb` rejects (NUL, lone surrogates).
 */
export function sanitisePatch(patch: NotePatch): NotePatch {
  const out: NotePatch = {};
  if (patch.title !== undefined) out.title = cleanLine(patch.title, MAX_PAGE_TITLE);
  if (patch.icon !== undefined) out.icon = patch.icon === null ? null : cleanLine(patch.icon, MAX_ICON);
  if (patch.content !== undefined) out.content = clean(patch.content) as JSONContent;
  return out;
}
