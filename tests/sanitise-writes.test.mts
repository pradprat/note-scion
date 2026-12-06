import { beforeEach, describe, expect, test } from "bun:test";
import { installFakeDb } from "./support/fake-db.mts";

const db = installFakeDb();

const { sanitisePatch } = await import("@/lib/clean-patch");
const { cleanCellText, cleanRowId, jsonSafe } = await import("@/lib/text-clean");
const { normalizeDatabase, setCell } = await import("@/lib/database-model");
const { createPage, loadPage, updatePage } = await import("@/lib/db");
const { POST } = await import("@/app/api/mcp/route");

const NUL = String.fromCharCode(0);
const BEL = String.fromCharCode(7);
const LRM = String.fromCharCode(0x200e);
const RLO = String.fromCharCode(0x202e);
const HIGH = String.fromCharCode(0xd83d);
const LOW = String.fromCharCode(0xde00);
const FFFD = String.fromCharCode(0xfffd);
const EMOJI = String.fromCodePoint(0x1f600);

const wellFormed = (text: string) => !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text);
const points = (text: string) => Array.from(text).length;
const tableOf = (cells: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  normalizeDatabase({
    properties: [{ name: "Name", type: "title" }, { name: "Notes", type: "text" }],
    rows: [{ id: "r1", cells }],
    ...extra,
  });

describe("cell text", () => {
  test("a NUL, other control characters and a lone surrogate are cleaned, tab, newline and direction marks stay", () => {
    expect(cleanCellText("a" + NUL + "b" + BEL + "c", 100)).toBe("abc");
    expect(cleanCellText("a" + HIGH + "b", 100)).toBe("a" + FFFD + "b");
    expect(cleanCellText("a" + LOW + "b", 100)).toBe("a" + FFFD + "b");
    expect(cleanCellText("line1\nline2\tx\r\n", 100)).toBe("line1\nline2\tx\r\n");
    expect(cleanCellText("abc" + LRM + "def", 100)).toBe("abc" + LRM + "def");
  });

  test("the cap counts code points, so an emoji is kept whole or dropped, never split", () => {
    const long = cleanCellText(EMOJI.repeat(30_000), 20_000);
    expect(points(long)).toBe(20_000);
    expect(wellFormed(long)).toBe(true);
    const edge = cleanCellText("x".repeat(19_999) + EMOJI + "tail", 20_000);
    expect(points(edge)).toBe(20_000);
    expect(wellFormed(edge)).toBe(true);
  });

  test("a text or title cell in a database is cleaned on load and by setCell", () => {
    const loaded = tableOf({ Name: "A" + NUL + "B", Notes: "x" + HIGH + "y" });
    expect(loaded.rows[0].cells).toEqual({ Name: "AB", Notes: "x" + FFFD + "y" });
    const next = setCell(loaded, "r1", "Notes", "n" + NUL + "ote\nok");
    expect(next.rows[0].cells.Notes).toBe("note\nok");
  });

  test("a cell that is only control characters is empty", () => {
    expect(tableOf({ Notes: NUL + BEL }).rows[0].cells).toEqual({});
  });
});

describe("row ids", () => {
  test("unsafe characters are dropped and the cap counts code points", () => {
    expect(cleanRowId("r" + NUL + "1" + RLO, 60)).toBe("r1");
    const id = cleanRowId("x".repeat(59) + EMOJI + EMOJI, 60);
    expect(points(id)).toBe(60);
    expect(wellFormed(id)).toBe(true);
    expect(cleanRowId("  ", 60)).toBe("");
    expect(cleanRowId(42, 60)).toBe("");
  });

  test("a row whose id is empty after cleaning gets a new id, and ids that clean to the same text stay distinct", () => {
    const loaded = normalizeDatabase({
      properties: [{ name: "Name", type: "title" }],
      rows: [{ id: NUL }, { id: "a" + NUL }, { id: "a" }, { id: "a" + LRM }],
    });
    const ids = loaded.rows.map((row) => row.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids[1]).toBe("a");
    expect(ids.every((id) => id.length > 0 && !id.includes(NUL))).toBe(true);
  });

  test("a normal id is unchanged", () => {
    expect(normalizeDatabase({ properties: [], rows: [{ id: "r1" }] }).rows[0].id).toBe("r1");
  });
});

describe("cell keys", () => {
  const stored = (raw: string, cells: Record<string, unknown>) =>
    normalizeDatabase({ properties: [{ name: "Name", type: "title" }, { name: raw, type: "text" }], rows: [{ id: "r", cells }] });

  test("a cell stored under the old raw name still loads under the cleaned name", () => {
    const loaded = stored("Due" + LRM + " date", { Name: "T", ["Due" + LRM + " date"]: "friday" });
    expect(loaded.properties[1].name).toBe("Due date");
    expect(loaded.rows[0].cells).toEqual({ Name: "T", "Due date": "friday" });
  });

  test("a cell stored under both the raw and the cleaned key keeps the cleaned (newer) value", () => {
    const loaded = stored("Due" + LRM, { Name: "T", ["Due" + LRM]: "old raw", Due: "new cleaned" });
    expect(loaded.properties[1].name).toBe("Due");
    expect(loaded.rows[0].cells.Due).toBe("new cleaned");
  });

  test("two names that clean to the same text become A and A 2 and each keeps its own cell", () => {
    const loaded = normalizeDatabase({
      properties: [{ name: "Name", type: "title" }, { name: "A" + LRM, type: "text" }, { name: "A" + RLO, type: "text" }],
      rows: [{ id: "r", cells: { Name: "T", ["A" + LRM]: "one", ["A" + RLO]: "two" } }],
    });
    expect(loaded.properties.map((p) => p.name)).toEqual(["Name", "A", "A 2"]);
    expect(loaded.rows[0].cells).toEqual({ Name: "T", A: "one", "A 2": "two" });
  });

  test("a cleaned database is unchanged by cleaning it again", () => {
    const once = stored("Due" + LRM, { Name: "T", ["Due" + LRM]: "x" + NUL });
    expect(normalizeDatabase(once)).toEqual(once);
  });
});

describe("sanitisePatch", () => {
  test("title and icon are cleaned by code points", () => {
    const patch = sanitisePatch({ title: "a" + NUL + "b" + RLO + EMOJI.repeat(600), icon: "x" + HIGH });
    expect(patch.title!.startsWith("a b ")).toBe(true);
    expect(points(patch.title!)).toBe(500);
    expect(wellFormed(patch.title!)).toBe(true);
    expect(patch.icon).toBe("x ");
    expect(sanitisePatch({ icon: null }).icon).toBeNull();
    expect(sanitisePatch({}).title).toBeUndefined();
  });

  test("body strings and keys lose only what jsonb rejects, other text is untouched", () => {
    const content = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "keep  spaces\t" + LRM + " and\nlines" }, { type: "text", text: "a" + NUL + "b" + HIGH }] },
        { type: "paragraph", attrs: { ["k" + NUL]: "v" + NUL } },
      ],
    };
    const before = JSON.stringify(content);
    const clean = sanitisePatch({ content }).content as unknown as typeof content;
    expect(clean.content[0].content![0].text).toBe("keep  spaces\t" + LRM + " and\nlines");
    expect(clean.content[0].content![1].text).toBe("ab" + FFFD);
    expect(clean.content[1].attrs).toEqual({ k: "v" });
    expect(JSON.stringify(content)).toBe(before);
  });

  test("a database block in the body goes through normalizeDatabase: names, cell keys, row ids and cell text", () => {
    const attrs = {
      title: "T" + NUL,
      properties: [{ name: "Name", type: "title" }, { name: "Due" + LRM, type: "text" }],
      rows: [{ id: "r" + NUL, cells: { Name: "x" + NUL, ["Due" + LRM]: "friday" } }],
      views: { active: "table" },
    };
    const clean = sanitisePatch({ content: { type: "doc", content: [{ type: "database", attrs }] } }).content!;
    const out = clean.content![0].attrs as { title: string; properties: { name: string }[]; rows: { id: string; cells: Record<string, string> }[] };
    expect(out.title).toBe("T ");
    expect(out.properties.map((p) => p.name)).toEqual(["Name", "Due"]);
    expect(out.rows[0].id).toBe("r");
    expect(out.rows[0].cells).toEqual({ Name: "x", Due: "friday" });
    expect(sanitisePatch({ content: clean }).content).toEqual(clean);
  });

  test("a __proto__ key from JSON stays an own key and does not change the prototype", () => {
    const content = JSON.parse('{"type":"doc","attrs":{"__proto__":{"polluted":true}}}');
    const clean = sanitisePatch({ content }).content as unknown as { attrs: object };
    expect(Object.getPrototypeOf(clean.attrs)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(clean.attrs)).toEqual(["__proto__"]);
  });

  test("jsonSafe keeps ordinary text", () => {
    expect(jsonSafe("plain " + EMOJI + " text")).toBe("plain " + EMOJI + " text");
  });
});

describe("the write boundary (updatePage)", () => {
  beforeEach(() => db.reset());

  test("whoever writes, the stored title, icon and body are clean", async () => {
    const node = await createPage(null);
    await updatePage(node.id, { title: "T" + NUL + "x", icon: "i" + HIGH, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a" + NUL + "b" }] }] } }, "owner");
    const page = (await loadPage(node.id))!;
    expect(page.title).toBe("T x");
    expect(page.icon).toBe("i ");
    expect(JSON.stringify(page.content)).not.toContain("\\u0000");
    expect((page.content as { content: { content: { text: string }[] }[] }).content[0].content[0].text).toBe("ab");
  });

  test("a clean write is stored exactly as given", async () => {
    const node = await createPage(null);
    const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "plain  text " + EMOJI }] }] };
    await updatePage(node.id, { title: "  Spaced  title ", content }, "owner");
    const page = (await loadPage(node.id))!;
    expect(page.title).toBe("  Spaced  title ");
    expect(page.content).toEqual(content);
  });

  let nextId = 1;
  const call = async (name: string, args: Record<string, unknown>) => {
    const response = await POST(
      new Request("http://notes.test/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${process.env.NOTES_MCP_TOKEN}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method: "tools/call", params: { name, arguments: args } }),
      })
    );
    return (await response.json()) as { result?: { content: { text: string }[]; isError?: boolean } };
  };

  test("an MCP title, icon and database block with unsafe characters are stored clean", async () => {
    process.env.NOTES_MCP_TOKEN = "t".repeat(40);
    const node = await createPage(null);
    const database = JSON.stringify({
      title: "Tasks",
      properties: [{ name: "Name", type: "title" }, { name: "Status" + LRM, type: "status" }],
      rows: [{ id: "r" + NUL + "1", cells: { Name: "Write" + NUL, ["Status" + LRM]: "Done" + NUL } }],
      views: { active: "board", groupBy: "Status" + LRM },
    });
    const reply = await call("update_page", {
      id: node.id,
      title: "Plan" + NUL + RLO + "1",
      markdown: "```note-database\n" + database + "\n```",
    });
    expect(reply.result?.isError).toBeFalsy();
    const page = (await loadPage(node.id))!;
    expect(page.title).toBe("Plan  1");
    const attrs = (page.content as { content: { attrs: { properties: { name: string }[]; rows: { id: string; cells: Record<string, string> }[]; views: { groupBy: string } } }[] }).content[0].attrs;
    expect(attrs.properties.map((p) => p.name)).toEqual(["Name", "Status"]);
    expect(attrs.rows[0].id).toBe("r1");
    expect(attrs.rows[0].cells).toEqual({ Name: "Write", Status: "Done" });
    expect(attrs.views.groupBy).toBe("Status");
    expect(JSON.stringify(page.content)).not.toContain("\\u0000");
  });
});
