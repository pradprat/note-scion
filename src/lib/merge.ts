import type { JSONContent } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { matchKeys, snippetOf } from "./block-diff";

/**
 * "Keep both" after a save conflict: your edits and the other ones, put together on top
 * of the version you both started from. It works block by block (a list counts as one
 * block) and only when the two sets of edits touch different blocks; otherwise it says
 * where they meet, and you choose a version as before.
 */

export type MergeResult = { ok: true; content: JSONContent } | { ok: false; reason: string };

interface Hunk {
  /** The blocks of the shared version this edit replaces: [start, end). */
  start: number;
  end: number;
  blocks: PMNode[];
}

/** The page's blocks without the empty line the editor keeps at the end. */
function blocksOf(doc: PMNode): PMNode[] {
  const blocks: PMNode[] = [];
  doc.forEach((block) => blocks.push(block));
  while (blocks.length) {
    const last = blocks[blocks.length - 1];
    if (last.type.name !== "paragraph" || last.content.size) break;
    blocks.pop();
  }
  return blocks;
}

const keyOf = (node: PMNode) => JSON.stringify(node.toJSON());

/** Blocks named by what they are: quoting their first words would point at one item. */
const WHOLE: Record<string, string> = {
  bulletList: "the same list",
  orderedList: "the same numbered list",
  taskList: "the same to-do list",
  table: "the same table",
  database: "the same database",
  toggle: "the same toggle",
  blockquote: "the same quote",
};

function whereTheyMeet(block: PMNode | undefined): string {
  if (!block) return "Both versions changed the same part of the page.";
  const whole = WHOLE[block.type.name];
  if (whole) return `Both versions changed ${whole}.`;
  const snippet = snippetOf(block);
  return snippet ? `Both versions changed “${snippet}”.` : "Both versions changed the same part of the page.";
}

function hunks(base: PMNode[], other: PMNode[]): Hunk[] {
  const pairs = matchKeys(base.map(keyOf), other.map(keyOf));
  const result: Hunk[] = [];
  let i = 0;
  let j = 0;
  const gap = (toI: number, toJ: number) => {
    if (toI > i || toJ > j) result.push({ start: i, end: toI, blocks: other.slice(j, toJ) });
  };
  for (const [pi, pj] of pairs) {
    gap(pi, pj);
    i = pi + 1;
    j = pj + 1;
  }
  gap(base.length, other.length);
  return result;
}

/** Two edits meet when they replace the same blocks, or both add at the same place. */
const meet = (a: Hunk, b: Hunk) => (a.start < b.end && b.start < a.end) || a.start === b.start;

export function mergeBlocks(base: PMNode, mine: PMNode, theirs: PMNode): MergeResult {
  const shared = blocksOf(base);
  const ours = hunks(shared, blocksOf(mine));
  const other = hunks(shared, blocksOf(theirs));

  for (const a of ours) {
    for (const b of other) {
      if (!meet(a, b)) continue;
      // The very same edit on both sides is no conflict.
      if (a.start === b.start && a.end === b.end && a.blocks.map(keyOf).join() === b.blocks.map(keyOf).join()) continue;
      return { ok: false, reason: whereTheyMeet(shared[Math.min(a.start, b.start)]) };
    }
  }

  // Same edit on both sides: apply it once.
  const all = [...ours, ...other.filter((b) => !ours.some((a) => a.start === b.start && a.end === b.end))];
  all.sort((a, b) => a.start - b.start || a.end - b.end);
  const out: PMNode[] = [];
  let at = 0;
  for (const hunk of all) {
    out.push(...shared.slice(at, hunk.start), ...hunk.blocks);
    at = hunk.end;
  }
  out.push(...shared.slice(at));
  return { ok: true, content: { type: "doc", content: out.map((node) => node.toJSON() as JSONContent) } };
}
