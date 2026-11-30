import { describe, expect, test } from "bun:test";
import { fromMarkdown, toMarkdown } from "@/lib/markdown";
import { boardLabel, capBoardName, cleanBoardName, normalizeDatabase, newDatabase, setBoardName, setView } from "@/lib/database-model";
import { toAttrs, databaseJson } from "@/lib/database";

const roundTrip = (markdown: string) => toMarkdown(fromMarkdown(markdown));

describe("board name", () => {
  test("a board with no name is called Board", () => {
    const db = normalizeDatabase(newDatabase());
    expect(db.views.boardName).toBeUndefined();
    expect(boardLabel(db)).toBe("Board");
  });

  test("setBoardName trims, collapses spaces, caps the length and falls back on empty", () => {
    const db = normalizeDatabase(newDatabase());
    expect(setBoardName(db, "  Sprint   42 ").views.boardName).toBe("Sprint 42");
    expect(setBoardName(db, "x".repeat(200)).views.boardName).toHaveLength(60);
    expect(setBoardName(setBoardName(db, "Sprint"), "   ").views.boardName).toBeUndefined();
    expect(setBoardName(db, "Board").views.boardName).toBeUndefined();
  });

  test("the name survives normalizing, switching view and group by", () => {
    let db = setBoardName(normalizeDatabase(newDatabase()), "Roadmap");
    db = setView(db, { active: "board" });
    db = normalizeDatabase(toAttrs(db));
    expect(db.views).toMatchObject({ active: "board", boardName: "Roadmap", groupBy: "Status" });
  });

  test("a name written into the Markdown JSON is read back and written again", () => {
    const db = setBoardName(setView(normalizeDatabase(newDatabase()), { active: "board" }), "Roadmap");
    const markdown = "```note-database\n" + databaseJson(db) + "\n```\n";
    const out = roundTrip(markdown);
    expect(out).toContain('"boardName":"Roadmap"');
    expect(roundTrip(out)).toBe(out);
  });

  test("a database written without a name still loads, and junk names are dropped", () => {
    const base = { views: { active: "board", groupBy: "Status" } };
    expect(normalizeDatabase(base).views.boardName).toBeUndefined();
    expect(normalizeDatabase({ views: { ...base.views, boardName: 7 } }).views.boardName).toBeUndefined();
    expect(normalizeDatabase({ views: { ...base.views, boardName: "" } }).views.boardName).toBeUndefined();
  });

  const lone = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

  test("the cap counts characters, so an emoji at character 60 is kept whole or dropped, never split", () => {
    const at60 = cleanBoardName("x".repeat(59) + "😀")!;
    expect(Array.from(at60)).toHaveLength(60);
    expect(at60.endsWith("😀")).toBe(true);
    expect(lone.test(at60)).toBe(false);
    const past = cleanBoardName("x".repeat(59) + "😀😀😀")!;
    expect(Array.from(past)).toHaveLength(60);
    expect(lone.test(past)).toBe(false);
    expect(Array.from(cleanBoardName("😀".repeat(100))!)).toHaveLength(60);
    expect(Array.from(capBoardName("😀".repeat(100)))).toHaveLength(60);
  });

  test("a lone surrogate in the input is removed", () => {
    expect(cleanBoardName("a\ud83db")).toBe("a b");
    expect(cleanBoardName("a\ude00b")).toBe("a b");
    expect(lone.test(cleanBoardName("x".repeat(70) + "\ud83d")!)).toBe(false);
    expect(JSON.stringify(cleanBoardName("ok\ud83d"))).not.toContain("\\ud83d");
  });

  test("NUL, control and bidi characters are removed", () => {
    expect(cleanBoardName("a\u0000b")).toBe("a b");
    expect(cleanBoardName("tab\there\nnew\u0007bell\u007f")).toBe("tab here new bell");
    expect(cleanBoardName("evil\u202etxt\u2066x\u200f")).toBe("evil txt x");
    expect(cleanBoardName("\u0000\u0001\u202e")).toBeUndefined();
  });

  test("clearing the name omits the key instead of leaving undefined", () => {
    const named = setBoardName(normalizeDatabase(newDatabase()), "Roadmap");
    for (const empty of ["", "  ", "Board"]) {
      expect("boardName" in setBoardName(named, empty).views).toBe(false);
    }
  });

  test("an emoji name at the cap survives the Markdown and JSON round trip", () => {
    const name = "x".repeat(59) + "😀";
    const db = setBoardName(setView(normalizeDatabase(newDatabase()), { active: "board" }), name);
    const out = roundTrip("```note-database\n" + databaseJson(db) + "\n```\n");
    expect(out).toContain(name);
    expect(roundTrip(out)).toBe(out);
    expect(lone.test(out)).toBe(false);
  });

  test("a name made only of broken surrogates in stored JSON is dropped on load", () => {
    const loaded = normalizeDatabase({ views: { active: "board", boardName: "x".repeat(59) + "\ud83d" } });
    expect(lone.test(loaded.views.boardName ?? "")).toBe(false);
  });
});
