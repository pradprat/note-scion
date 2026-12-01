import { describe, expect, test } from "bun:test";
import {
  addProperty,
  addRow,
  boardColumns,
  cellOf,
  groupProperty,
  moveOptionTo,
  newDatabase,
  normalizeDatabase,
  type DatabaseData,
} from "@/lib/database-model";
import { fromMarkdown, toMarkdown } from "@/lib/markdown";
import { databaseJson } from "@/lib/database";

function sample(): DatabaseData {
  let db = { ...newDatabase(), rows: [] as DatabaseData["rows"] };
  for (const [name, status] of [["A", "Not started"], ["B", "Done"], ["C", undefined], ["D", "In progress"]] as const) {
    db = addRow(db, status ? { Name: name, Status: status } : { Name: name }).db;
  }
  return db;
}
const prop = (db: DatabaseData, name = "Status") => db.properties.find((p) => p.name === name)!;
const names = (db: DatabaseData, name = "Status") => prop(db, name).options!.map((o) => o.name);
const base = ["Not started", "In progress", "Done"];

describe("moveOptionTo", () => {
  test("moves the first lane to the middle and to the end", () => {
    expect(names(moveOptionTo(sample(), "Status", "Not started", 1))).toEqual(["In progress", "Not started", "Done"]);
    expect(names(moveOptionTo(sample(), "Status", "Not started", 2))).toEqual(["In progress", "Done", "Not started"]);
  });

  test("moves a middle lane to the first place and the last lane to the first place", () => {
    expect(names(moveOptionTo(sample(), "Status", "In progress", 0))).toEqual(["In progress", "Not started", "Done"]);
    expect(names(moveOptionTo(sample(), "Status", "Done", 0))).toEqual(["Done", "Not started", "In progress"]);
  });

  test("moving to its own index is a no-op that returns the same object", () => {
    const db = sample();
    expect(moveOptionTo(db, "Status", "In progress", 1)).toBe(db);
  });

  test("out-of-range and odd indexes are clamped", () => {
    expect(names(moveOptionTo(sample(), "Status", "Not started", 99))).toEqual(["In progress", "Done", "Not started"]);
    expect(names(moveOptionTo(sample(), "Status", "Done", -5))).toEqual(["Done", "Not started", "In progress"]);
    expect(names(moveOptionTo(sample(), "Status", "Done", Number.NaN))).toEqual(["Done", "Not started", "In progress"]);
  });

  test("an unknown option or property changes nothing", () => {
    const db = sample();
    expect(moveOptionTo(db, "Status", "Nope", 0)).toBe(db);
    expect(moveOptionTo(db, "Nope", "Done", 0)).toBe(db);
    expect(moveOptionTo(db, "Name", "Done", 0)).toBe(db);
  });

  test("status groups travel with their options", () => {
    const before = Object.fromEntries(prop(sample()).options!.map((o) => [o.name, o.group]));
    const after = prop(moveOptionTo(sample(), "Status", "Done", 0)).options!;
    expect(Object.fromEntries(after.map((o) => [o.name, o.group]))).toEqual(before);
  });

  test("cells, rows, views and the other properties are untouched", () => {
    const db = { ...sample(), views: { boardName: "Flow", wide: true as const } };
    const out = moveOptionTo(db, "Status", "Done", 0);
    expect(out.rows).toBe(db.rows);
    expect(out.views).toBe(db.views);
    expect(out.title).toBe(db.title);
    expect(out.properties.filter((p) => p.name !== "Status")).toEqual(db.properties.filter((p) => p.name !== "Status"));
    expect(db.properties.find((p) => p.name === "Status")!.options!.map((o) => o.name)).toEqual(base);
  });

  test("the board lanes follow the new order, the No lane stays first, cards stay in their lanes", () => {
    const db = moveOptionTo(sample(), "Status", "Done", 0);
    const columns = boardColumns(db, groupProperty(db)!);
    expect(columns.map((c) => c.key)).toEqual([null, "Done", "Not started", "In progress"]);
    expect(columns.map((c) => c.rows.map((r) => cellOf(r, "Name")))).toEqual([["C"], ["B"], ["A"], ["D"]]);
  });

  test("a select property reorders the same way", () => {
    let { db } = addProperty(sample(), "select", "Priority");
    db = { ...db, properties: db.properties.map((p) => (p.name === "Priority" ? { ...p, options: [{ name: "Low" }, { name: "Mid" }, { name: "High" }] } : p)) };
    const out = moveOptionTo(db, "Priority", "High", 0);
    expect(prop(out, "Priority").options).toEqual([{ name: "High" }, { name: "Low" }, { name: "Mid" }]);
    expect(names(out)).toEqual(base);
  });

  test("the order survives normalisation, JSON and the Markdown round trip", () => {
    const db = moveOptionTo(sample(), "Status", "Done", 0);
    expect(names(normalizeDatabase(JSON.parse(JSON.stringify(db))))).toEqual(["Done", "Not started", "In progress"]);
    const out = toMarkdown(fromMarkdown("```note-database\n" + databaseJson(db) + "\n```\n"));
    const json = out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1);
    expect(names(normalizeDatabase(JSON.parse(json)))).toEqual(["Done", "Not started", "In progress"]);
    expect(toMarkdown(fromMarkdown(out))).toBe(out);
  });
});
