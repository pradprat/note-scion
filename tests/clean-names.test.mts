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
