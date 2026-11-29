import type { Node as PMNode } from "@tiptap/pm/model";

export interface Unit {
  pos: number;
  node: PMNode;
  key: string;
}

const LISTS = new Set(["bulletList", "orderedList", "taskList"]);

const isBlank = (node: PMNode) => node.type.name === "paragraph" && node.content.size === 0;

export function unitsOf(doc: PMNode): Unit[] {
  const units: Unit[] = [];
  doc.forEach((block, offset) => {
    if (LISTS.has(block.type.name)) {
      block.forEach((item, itemOffset) => {
        units.push({ pos: offset + 1 + itemOffset, node: item, key: keyOf(item) });
      });
    } else if (!isBlank(block)) {
      units.push({ pos: offset, node: block, key: keyOf(block) });
    }
  });
  return units;
}

const keyOf = (node: PMNode) => JSON.stringify(node.toJSON());

export interface Change {
  kind: "added" | "changed" | "removed";
  units: Unit[];
  atEnd: boolean;
  at: number;
}

const MAX_CELLS = 2_000_000;

export function diffUnits(before: Unit[], after: Unit[], endPos: number): Change[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start].key === after[start].key) start++;
  let endB = before.length;
  let endA = after.length;
  while (endB > start && endA > start && before[endB - 1].key === after[endA - 1].key) {
    endB--;
    endA--;
  }

  const midB = before.slice(start, endB);
  const midA = after.slice(start, endA);
  const pairs = matchKeys(
    midB.map((unit) => unit.key),
    midA.map((unit) => unit.key)
  );

  const changes: Change[] = [];
  let i = 0;
  let j = 0;
  const gap = (toI: number, toJ: number) => {
    const removed = midB.slice(i, toI);
    const added = midA.slice(j, toJ);
    const paired = Math.min(removed.length, added.length);
    const nextAfter = after[start + toJ];
    const here = added[0]?.pos ?? nextAfter?.pos ?? endPos;
    if (paired) changes.push({ kind: "changed", units: added.slice(0, paired), atEnd: false, at: here });
    if (added.length > paired) {
      const rest = added.slice(paired);
      changes.push({ kind: "added", units: rest, atEnd: start + toJ === after.length, at: rest[0].pos });
    }
    if (removed.length > paired) {
      changes.push({ kind: "removed", units: removed.slice(paired), atEnd: false, at: here });
    }
  };
  for (const [pi, pj] of pairs) {
    gap(pi, pj);
    i = pi + 1;
    j = pj + 1;
  }
  gap(midB.length, midA.length);
  return changes;
}

export function matchKeys(a: string[], b: string[]): [number, number][] {
  if (!a.length || !b.length || a.length * b.length > MAX_CELLS) return [];
  const cols = b.length + 1;
  const table = new Uint32Array((a.length + 1) * cols);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * cols + j] =
        a[i] === b[j] ? table[(i + 1) * cols + j + 1] + 1 : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return pairs;
}

const NAMES: Record<string, [string, string]> = {
  paragraph: ["paragraph", "paragraphs"],
  heading: ["heading", "headings"],
  listItem: ["list item", "list items"],
  taskItem: ["to-do", "to-dos"],
  blockquote: ["quote", "quotes"],
  codeBlock: ["code block", "code blocks"],
  horizontalRule: ["divider", "dividers"],
  noteImage: ["image", "images"],
  table: ["table", "tables"],
  database: ["database", "databases"],
  pageLink: ["page link", "page links"],
  toggle: ["toggle", "toggles"],
};

const nameOf = (node: PMNode, count: number) => {
  const [one, many] = NAMES[node.type.name] ?? ["block", "blocks"];
  return count === 1 ? one : many;
};

const SNIPPET = 48;

export function snippetOf(node: PMNode): string {
  const text = node.textContent.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= SNIPPET) return text;
  const cut = text.slice(0, SNIPPET - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > SNIPPET * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

const VERBS = { added: "Added", changed: "Changed", removed: "Removed" } as const;

export function describe(change: Change): string {
  const { units, kind } = change;
  const first = units[0].node;
  const sameKind = units.every((unit) => unit.node.type.name === first.type.name);
  const where = change.atEnd ? " at the end" : "";
  if (units.length === 1) {
    const name = nameOf(first, 1);
    const article = /^[aeiou]/.test(name) ? "an" : "a";
    const snippet = snippetOf(first);
    return `${VERBS[kind]} ${article} ${name}${where}${snippet ? `: “${snippet}”` : ""}`;
  }
  const name = sameKind ? nameOf(first, units.length) : "blocks";
  return `${VERBS[kind]} ${units.length} ${name}${where}`;
}

export function summarize(changes: Change[]): string {
  return changes
    .map((change) => {
      const first = change.units[0].node;
      const sameKind = change.units.every((unit) => unit.node.type.name === first.type.name);
      const name = sameKind ? nameOf(first, change.units.length) : change.units.length === 1 ? "block" : "blocks";
      return `${change.kind} ${change.units.length} ${name}`;
    })
    .join(", ");
}
