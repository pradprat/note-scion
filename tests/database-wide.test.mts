import { describe, expect, test } from "bun:test";
import { fromMarkdown, toMarkdown } from "@/lib/markdown";
import { newDatabase, normalizeDatabase, setView, setWide } from "@/lib/database-model";
import { toAttrs } from "@/lib/database";

const roundTrip = (markdown: string) => toMarkdown(fromMarkdown(markdown));
const fenced = (views: string) =>
  "```note-database\n" +
  `{"title":"T","properties":[{"name":"Name","type":"title"}],"rows":[],"views":${views}}\n` +
  "```\n";

describe("database full width (views.wide)", () => {
  test("a database without the field is not wide", () => {
    const db = normalizeDatabase(newDatabase());
    expect(db.views.wide).toBeUndefined();
    expect("wide" in db.views).toBe(false);
  });

  test("setWide sets it to true and clearing drops the key", () => {
    const db = normalizeDatabase(newDatabase());
    const on = setWide(db, true);
    expect(on.views.wide).toBe(true);
    const off = setWide(on, false);
    expect("wide" in off.views).toBe(false);
    expect(off.views).toEqual(db.views);
  });

  test("it survives normalizing, switching view and the group by", () => {
    let db = setWide(normalizeDatabase(newDatabase()), true);
    db = setView(db, { active: "board" });
    db = normalizeDatabase(toAttrs(db));
    expect(db.views).toMatchObject({ active: "board", groupBy: "Status", wide: true });
  });

  test("only the boolean true counts; junk is dropped", () => {
    for (const junk of [false, "true", 1, "yes", null, {}, [], 0]) {
      const db = normalizeDatabase({ ...newDatabase(), views: { active: "table", wide: junk } });
      expect("wide" in db.views).toBe(false);
    }
    expect(normalizeDatabase({ ...newDatabase(), views: { wide: true } }).views.wide).toBe(true);
  });

  test("a wide flag in the Markdown JSON is read back and written again", () => {
    const md = fenced('{"active":"table","wide":true}');
    const again = roundTrip(md);
    expect(again).toContain('"wide":true');
    expect(roundTrip(again)).toBe(again);
  });

  test("a stored false or junk flag is not written back", () => {
    expect(roundTrip(fenced('{"active":"table","wide":false}'))).not.toContain("wide");
    expect(roundTrip(fenced('{"active":"table","wide":"true"}'))).not.toContain("wide");
  });

  test("it does not disturb the board name", () => {
    const db = normalizeDatabase({ ...newDatabase(), views: { active: "board", boardName: "Roadmap", wide: true } });
    expect(db.views).toMatchObject({ boardName: "Roadmap", wide: true });
  });
});
