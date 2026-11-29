import { getSchema, type JSONContent } from "@tiptap/core";
import type { Schema } from "@tiptap/pm/model";
import { noteExtensions } from "./schema";

let schema: Schema | null = null;

const sortKeys = (_key: string, value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
    : value;

function asEditorHolds(content: JSONContent): unknown {
  try {
    schema ??= getSchema(noteExtensions);
    return schema.nodeFromJSON(content).toJSON();
  } catch {
    return content;
  }
}

export function comparable(content: JSONContent | null | undefined): string {
  const held = content ? (asEditorHolds({ type: "doc", ...content }) as JSONContent) : null;
  const blocks = [...(held?.content ?? [])];
  while (blocks.length) {
    const last = blocks[blocks.length - 1];
    if (last.type !== "paragraph" || last.content?.length) break;
    blocks.pop();
  }
  return JSON.stringify(blocks, sortKeys);
}
