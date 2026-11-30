import { describe, expect, test } from "bun:test";
import {
  addLane,
  addProperty,
  addRow,
  boardColumns,
  cellOf,
  freeOptionName,
  groupProperty,
  newDatabase,
  normalizeDatabase,
  type DatabaseData,
} from "@/lib/database-model";
import { fromMarkdown, toMarkdown } from "@/lib/markdown";
import { databaseJson } from "@/lib/database";

function sample(): DatabaseData {
  let db = { ...newDatabase(), rows: [] as DatabaseData["rows"] };
  for (const [name, status] of [["A", "Not started"], ["B", "Done"], ["C", undefined]] as const) {
    db = addRow(db, status ? { Name: name, Status: status } : { Name: name }).db;
  }
  return db;
}
const prop = (db: DatabaseData, name = "Status") => db.properties.find((p) => p.name === name)!;
const names = (db: DatabaseData, name = "Status") => prop(db, name).options!.map((o) => o.name);

describe("addLane", () => {
  test("appends a status option named 'New lane' in group todo, after the last lane", () => {
    const { db, name } = addLane(sample(), "Status");
    expect(name).toBe("New lane");
    expect(names(db)).toEqual(["Not started", "In progress", "Done", "New lane"]);
    expect(prop(db).options!.at(-1)).toEqual({ name: "New lane", group: "todo" });
  });

  test("a status lane can start in another group", () => {
    expect(prop(addLane(sample(), "Status", "Review", "doing").db).options!.at(-1)).toEqual({ name: "Review", group: "doing" });
  });

  test("a select option has no group", () => {
    const added = addProperty(sample(), "select", "Priority");
    const { db } = addLane(added.db, "Priority", "High", "done");
    expect(prop(db, "Priority").options).toEqual([{ name: "High" }]);
  });

  test("duplicate names are numbered, also when pressed twice in a row", () => {
    const first = addLane(sample(), "Status");
    const second = addLane(first.db, "Status");
    const third = addLane(second.db, "Status");
    expect([first.name, second.name, third.name]).toEqual(["New lane", "New lane 2", "New lane 3"]);
    expect(names(third.db).slice(-3)).toEqual(["New lane", "New lane 2", "New lane 3"]);
    expect(addLane(sample(), "Status", "Done").name).toBe("Done 2");
  });

  test("an empty or blank name falls back to 'New lane'", () => {
    expect(addLane(sample(), "Status", "   ").name).toBe("New lane");
    expect(addLane(sample(), "Status", "").name).toBe("New lane");
  });

  test("the name is cleaned: spaces collapsed, trimmed, capped at 120", () => {
    expect(addLane(sample(), "Status", "  a \n  b  ").name).toBe("a b");
    expect(addLane(sample(), "Status", "x".repeat(300)).name).toHaveLength(120);
  });

  test("freeOptionName previews the name addLane gives", () => {
    const db = addLane(sample(), "Status").db;
    expect(freeOptionName(db, "Status")).toBe("New lane 2");
    expect(addLane(db, "Status").name).toBe("New lane 2");
  });

  test("a property that cannot hold options, or does not exist, changes nothing", () => {
    const db = sample();
    expect(addLane(db, "Name")).toEqual({ db, name: "" });
    expect(addLane(db, "Nope")).toEqual({ db, name: "" });
  });

  test("keeps rows, other properties, group-by and the other lanes' cards untouched", () => {
    const before = sample();
    const { db } = addLane(before, "Status");
    expect(db.rows).toEqual(before.rows);
    expect(db.views).toEqual(before.views);
    expect(db.properties.filter((p) => p.name !== "Status")).toEqual(before.properties.filter((p) => p.name !== "Status"));
    expect(groupProperty(db)?.name).toBe("Status");
  });

  test("the new lane is an empty lane after the others, and does not move the 'No Status' lane", () => {
    const { db } = addLane(sample(), "Status");
    const columns = boardColumns(db, groupProperty(db)!);
    expect(columns.map((c) => c.key)).toEqual([null, "Not started", "In progress", "Done", "New lane"]);
    expect(columns.at(-1)!.rows).toEqual([]);
    expect(columns[0].rows.map((r) => cellOf(r, "Name"))).toEqual(["C"]);
  });

  test("an empty lane survives normalisation and the Markdown round trip", () => {
    const { db } = addLane(sample(), "Status", "Later");
    expect(names(normalizeDatabase(JSON.parse(JSON.stringify(db))))).toContain("Later");
    const markdown = "```note-database\n" + databaseJson(db) + "\n```\n";
    const out = toMarkdown(fromMarkdown(markdown));
    expect(out).toContain('"name":"Later"');
    expect(toMarkdown(fromMarkdown(out))).toBe(out);
  });

  test("a board with no options at all gets its first lane", () => {
    const empty = { ...sample(), properties: sample().properties.map((p) => (p.name === "Status" ? { ...p, options: [] } : p)) };
    expect(names(addLane(empty, "Status", "First").db)).toEqual(["First"]);
  });
});
