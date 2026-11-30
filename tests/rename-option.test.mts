import { describe, expect, test } from "bun:test";
import { addRow, boardColumns, cellOf, groupProperty, newDatabase, normalizeDatabase, renameOption, type DatabaseData } from "@/lib/database-model";

function sample(): DatabaseData {
  let db = newDatabase();
  db = { ...db, rows: [] };
  for (const [name, status] of [["A", "Not started"], ["B", "In progress"], ["C", "In progress"], ["D", undefined]] as const) {
    db = addRow(db, status ? { Name: name, Status: status } : { Name: name }).db;
  }
  return db;
}
const status = (db: DatabaseData) => db.properties.find((p) => p.name === "Status")!;

describe("renameOption (board lane rename)", () => {
  test("renames the option and every row that has it, in one result", () => {
    const next = renameOption(sample(), "Status", "In progress", "Doing");
    expect(status(next).options!.map((o) => o.name)).toEqual(["Not started", "Doing", "Done"]);
    expect(next.rows.map((r) => cellOf(r, "Status"))).toEqual(["Not started", "Doing", "Doing", undefined]);
  });

  test("keeps the status group of the renamed option", () => {
    const before = status(sample()).options!.find((o) => o.name === "In progress")!;
    const after = status(renameOption(sample(), "Status", "In progress", "Doing")).options!.find((o) => o.name === "Doing")!;
    expect(after.group).toBe(before.group);
  });

  test("keeps the option's place and the board's group-by", () => {
    const next = renameOption(sample(), "Status", "Done", "Shipped");
    expect(groupProperty(next)?.name).toBe("Status");
    expect(boardColumns(next, groupProperty(next)!).map((c) => c.key)).toEqual([null, "Not started", "In progress", "Shipped"]);
  });

  test("leaves rows in other lanes and the empty lane alone", () => {
    const db = sample();
    const next = renameOption(db, "Status", "In progress", "Doing");
    expect(next.rows[0]).toBe(db.rows[0]);
    expect(next.rows[3]).toBe(db.rows[3]);
    expect("Status" in next.rows[3].cells).toBe(false);
  });

  test("a name already used by another option gets a number", () => {
    const next = renameOption(sample(), "Status", "In progress", "Done");
    expect(status(next).options!.map((o) => o.name)).toEqual(["Not started", "Done 2", "Done"]);
    expect(next.rows.filter((r) => cellOf(r, "Status") === "Done 2").length).toBe(2);
    expect(next.rows.some((r) => cellOf(r, "Status") === "Done")).toBe(false);
  });

  test("an empty or unchanged name changes nothing", () => {
    const db = sample();
    expect(renameOption(db, "Status", "Done", "   ")).toBe(db);
    expect(renameOption(db, "Status", "Done", "Done")).toBe(db);
  });

  test("survives normalizing", () => {
    const next = renameOption(sample(), "Status", "In progress", "Doing");
    const again = normalizeDatabase(JSON.parse(JSON.stringify(next)));
    expect(again.rows.map((r) => cellOf(r, "Status"))).toEqual(["Not started", "Doing", "Doing", undefined]);
  });
});
