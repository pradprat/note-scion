import { describe, expect, test } from "bun:test";
import { fromMarkdown, toMarkdown } from "@/lib/markdown";
import {
  addOption,
  addProperty,
  addRow,
  cleanName,
  newDatabase,
  normalizeDatabase,
  renameOption,
  renameProperty,
  setTitle,
} from "@/lib/database-model";

const wellFormed = (text: string) => !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(text);
const noControls = (text: string) => !/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/.test(text);
const points = (text: string) => Array.from(text).length;

describe("cleanName", () => {
  test("a normal name is unchanged", () => {
    expect(cleanName("Due date", "x")).toBe("Due date");
    expect(cleanName("日本語 📅 ok", "x")).toBe("日本語 📅 ok");
  });

  test("an emoji at the cap is kept whole or dropped, never split", () => {
    const at119 = cleanName("x".repeat(119) + "😀", "f");
    expect(wellFormed(at119)).toBe(true);
    expect(points(at119)).toBe(120);
    const at120 = cleanName("x".repeat(120) + "😀", "f");
    expect(at120).toBe("x".repeat(120));
    const long = cleanName("😀".repeat(130), "f");
    expect(points(long)).toBe(120);
    expect(wellFormed(long)).toBe(true);
  });

  test("lone surrogates are replaced, NUL, control, bidi and separator characters become spaces", () => {
    expect(cleanName("a\ud83db", "f")).toBe("a b");
    expect(cleanName("a\ude00b", "f")).toBe("a b");
    expect(cleanName("a\u0000b\u0007c", "f")).toBe("a b c");
    expect(cleanName("a\u202eb\u2066c\u2029d\ufeffe", "f")).toBe("a b c d e");
    expect(cleanName("a\nb\tc", "f")).toBe("a b c");
  });

  test("a name that cleans to nothing falls back", () => {
    expect(cleanName("\u0000\u202e  ", "Fallback")).toBe("Fallback");
    expect(cleanName(undefined, "Fallback")).toBe("Fallback");
    expect(cleanName("__proto__", "f")).toBe("__proto___");
  });

  test("it is idempotent", () => {
    for (const input of ["x".repeat(119) + "😀😀", "a\ud83d\u0000b", "  spaced   out  ", "\u202eRTL"]) {
      const once = cleanName(input, "f");
      expect(cleanName(once, "f")).toBe(once);
    }
  });
});

describe("names reaching the database JSON", () => {
  const cap = "x".repeat(119) + "😀";

  test("renaming a column or an option never leaves a bad character", () => {
    let db = newDatabase();
    db = renameProperty(db, "Date", cap + "😀");
    db = renameOption(db, "Status", "Done", "\u0000" + cap + "😀");
    const names = [...db.properties.map((p) => p.name), ...db.properties.flatMap((p) => (p.options ?? []).map((o) => o.name))];
    for (const name of names) {
      expect(wellFormed(name)).toBe(true);
      expect(noControls(name)).toBe(true);
      expect(points(name)).toBeLessThanOrEqual(120);
    }
    expect(JSON.stringify(db)).not.toContain("\\ud83d\"");
  });

  test("adding a property or an option cleans the name", () => {
    let db = addProperty(newDatabase(), "text", "a\ud83db").db;
    expect(db.properties.at(-1)!.name).toBe("a b");
    db = addOption(db, "Status", "x\u0000y");
    expect(db.properties.find((p) => p.name === "Status")!.options!.some((o) => o.name === "x y")).toBe(true);
  });

  test("a select value and the row cell that holds it are cleaned the same way", () => {
    const db = normalizeDatabase({
      ...newDatabase(),
      rows: [{ id: "r1", cells: { Name: "A", Status: "In\u0000 progress\ud83d" } }],
    });
    expect(db.rows[0].cells.Status).toBe("In progress");
  });

  test("the database title is capped by code points at 200 and cleaned, without trimming", () => {
    const long = setTitle(newDatabase(), "y".repeat(199) + "😀😀").title;
    expect(points(long)).toBe(200);
    expect(wellFormed(long)).toBe(true);
    expect(setTitle(newDatabase(), "a\u0000b\ud83d").title).toBe("a b ");
    expect(setTitle(newDatabase(), "My list ").title).toBe("My list ");
    expect(normalizeDatabase({ ...newDatabase(), title: "z".repeat(199) + "😀" }).title).toHaveLength(201);
  });

  test("an emoji name survives a Markdown round trip for a property and an option", () => {
    let db = renameProperty(newDatabase(), "Date", "Due 📅");
    db = renameOption(db, "Status", "Not started", "Soon 🚀");
    db = addRow(db, { Name: "x", Status: "Soon 🚀" }).db;
    const json = JSON.stringify(db);
    const md = "```note-database\n" + json + "\n```\n";
    const again = toMarkdown(fromMarkdown(md));
    const body = /```note-database\n([\s\S]*?)\n```/.exec(again)![1];
    const back = normalizeDatabase(JSON.parse(body));
    expect(back.properties.map((p) => p.name)).toContain("Due 📅");
    expect(back.properties.find((p) => p.name === "Status")!.options!.map((o) => o.name)).toContain("Soon 🚀");
    expect(toMarkdown(fromMarkdown(again))).toBe(again);
  });
});

describe("stored names that the cleaner changes keep their cells", () => {
  const stored = (names: string[], cells: Record<string, string>[], views: Record<string, unknown> = {}) => ({
    title: "T",
    properties: [{ name: "Name", type: "title" }, ...names.map((name) => ({ name, type: "text" }))],
    rows: cells.map((c, i) => ({ id: `r${i}`, cells: { Name: `row ${i}`, ...c } })),
    views,
  });

  test("a direction mark in a stored name keeps all cells and the group by", () => {
    const status = "Status\u200e";
    const db = normalizeDatabase({
      title: "T",
      properties: [
        { name: "Name", type: "title" },
        { name: status, type: "status", options: [{ name: "Done\u200f", group: "done" }, { name: "Todo" }] },
      ],
      rows: [
        { id: "a", cells: { Name: "A", [status]: "Done\u200f" } },
        { id: "b", cells: { Name: "B", [status]: "Todo" } },
      ],
      views: { active: "board", groupBy: status },
    });
    expect(db.properties[1].name).toBe("Status");
    expect(db.rows.map((r) => r.cells.Status)).toEqual(["Done", "Todo"]);
    expect(db.views.groupBy).toBe("Status");
    expect(db.properties[1].options!.map((o) => o.name)).toEqual(["Done", "Todo"]);
  });

  test("a name over 120 characters, with a lone surrogate or NUL, keeps its cells", () => {
    const long = "L".repeat(130);
    const bad = "Bad\ud83dname";
    const nul = "Nul\u0000name";
    const db = normalizeDatabase(stored([long, bad, nul], [{ [long]: "1", [bad]: "2", [nul]: "3" }]));
    expect(db.properties.map((p) => p.name)).toEqual(["Name", "L".repeat(120), "Bad name", "Nul name"]);
    expect(Object.values(db.rows[0].cells)).toEqual(["row 0", "1", "2", "3"]);
  });

  test("two raw names that clean to the same string keep their own cells", () => {
    const db = normalizeDatabase(stored(["Tag\u200e", "Tag\u200f", "Tag"], [{ "Tag\u200e": "a", "Tag\u200f": "b", Tag: "c" }]));
    expect(db.properties.map((p) => p.name)).toEqual(["Name", "Tag", "Tag 2", "Tag 3"]);
    expect(db.rows[0].cells).toEqual({ Name: "row 0", Tag: "a", "Tag 2": "b", "Tag 3": "c" });
  });

  test("a duplicated plain name does not copy its cells into both properties", () => {
    const db = normalizeDatabase(stored(["Tag", "Tag"], [{ Tag: "only" }]));
    expect(db.rows[0].cells).toEqual({ Name: "row 0", Tag: "only" });
  });

  test("input that already uses the cleaned name still works", () => {
    const db = normalizeDatabase(stored(["Status\u200e"], [{ Status: "x" }], { groupBy: "Status" }));
    expect(db.rows[0].cells.Status).toBe("x");
    const both = normalizeDatabase(stored(["Tag\u200e", "Tag"], [{ Tag: "mine" }]));
    expect(both.rows[0].cells).toEqual({ Name: "row 0", "Tag 2": "mine" });
  });

  test("an option value with a direction mark stays in its lane and adds no option", () => {
    const db = normalizeDatabase({
      title: "T",
      properties: [{ name: "Name", type: "title" }, { name: "S", type: "select", options: [{ name: "Alpha" }] }],
      rows: [{ id: "a", cells: { Name: "A", S: "Alpha\u200e" } }],
      views: { active: "board", groupBy: "S" },
    });
    expect(db.rows[0].cells.S).toBe("Alpha");
    expect(db.properties[1].options!.map((o) => o.name)).toEqual(["Alpha"]);
  });

  test("old data round trips and normalizing twice changes nothing", () => {
    const once = normalizeDatabase(stored(["Status\u200e", "x".repeat(130)], [{ "Status\u200e": "s", ["x".repeat(130)]: "t" }], { groupBy: "Status\u200e" }));
    const twice = normalizeDatabase(JSON.parse(JSON.stringify(once)));
    expect(twice).toEqual(once);
    expect(Object.values(once.rows[0].cells)).toEqual(["row 0", "s", "t"]);
  });
});
