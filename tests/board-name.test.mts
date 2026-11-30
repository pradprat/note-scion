import { describe, expect, test } from "bun:test";
import { fromMarkdown, toMarkdown } from "@/lib/markdown";
import { boardLabel, normalizeDatabase, newDatabase, setBoardName, setView } from "@/lib/database-model";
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
});
