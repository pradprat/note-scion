import { describe, expect, test } from "bun:test";
import { addRow, boardColumns, cellOf, newDatabase, stepCard, type DatabaseData } from "@/lib/database-model";

function sample(): DatabaseData {
  let db = { ...newDatabase(), rows: [] as DatabaseData["rows"] };
  for (const [name, status] of [
    ["A", "Not started"],
    ["B", "Not started"],
    ["C", "Not started"],
    ["D", "In progress"],
    ["E", undefined],
  ] as const) {
    db = addRow(db, status ? { Name: name, Status: status } : { Name: name }).db;
  }
  return db;
}
const idOf = (db: DatabaseData, name: string) => db.rows.find((r) => cellOf(r, "Name") === name)!.id;
const lanes = (db: DatabaseData) =>
  boardColumns(db, db.properties.find((p) => p.name === "Status")!).map((c) => [c.key, c.rows.map((r) => cellOf(r, "Name"))]);
const shown = [null, "Not started", "In progress", "Done"];

describe("stepCard", () => {
  test("moves a card up and down within its lane", () => {
    const db = sample();
    const up = stepCard(db, "Status", idOf(db, "C"), "up", shown)!;
    expect(lanes(up.db)[1]).toEqual(["Not started", ["A", "C", "B"]]);
    expect(up).toMatchObject({ column: "Not started", index: 1, count: 3 });
    const down = stepCard(db, "Status", idOf(db, "A"), "down", shown)!;
    expect(lanes(down.db)[1]).toEqual(["Not started", ["B", "A", "C"]]);
    expect(down.index).toBe(1);
  });

  test("moves the second-last card down to the end", () => {
    const db = sample();
    const next = stepCard(db, "Status", idOf(db, "B"), "down", shown)!;
    expect(lanes(next.db)[1]).toEqual(["Not started", ["A", "C", "B"]]);
    expect(next.index).toBe(2);
  });

  test("returns null at the ends of a lane and of the board", () => {
    const db = sample();
    expect(stepCard(db, "Status", idOf(db, "A"), "up", shown)).toBeNull();
    expect(stepCard(db, "Status", idOf(db, "C"), "down", shown)).toBeNull();
    expect(stepCard(db, "Status", idOf(db, "E"), "left", shown)).toBeNull();
    expect(stepCard(db, "Status", idOf(db, "D"), "right", [null, "Not started", "In progress"])).toBeNull();
  });

  test("moves a card to the same place in the next lane, or to its end", () => {
    const db = sample();
    const right = stepCard(db, "Status", idOf(db, "B"), "right", shown)!;
    expect(lanes(right.db)[1]).toEqual(["Not started", ["A", "C"]]);
    expect(lanes(right.db)[2]).toEqual(["In progress", ["D", "B"]]);
    expect(right).toMatchObject({ column: "In progress", index: 1, count: 2 });
    const left = stepCard(db, "Status", idOf(db, "D"), "left", shown)!;
    expect(lanes(left.db)[1]).toEqual(["Not started", ["D", "A", "B", "C"]]);
    expect(cellOf(left.db.rows.find((r) => r.id === idOf(db, "D"))!, "Status")).toBe("Not started");
  });

  test("moves a card into the empty last lane and out to the No Status lane", () => {
    const db = sample();
    const done = stepCard(db, "Status", idOf(db, "D"), "right", shown)!;
    expect(lanes(done.db)[3]).toEqual(["Done", ["D"]]);
    const none = stepCard(db, "Status", idOf(db, "A"), "left", shown)!;
    expect(lanes(none.db)[0]).toEqual([null, ["A", "E"]]);
    expect(cellOf(none.db.rows.find((r) => r.id === idOf(db, "A"))!, "Status")).toBeUndefined();
  });

  test("skips lanes that are not shown", () => {
    const db = sample();
    expect(stepCard(db, "Status", idOf(db, "A"), "left", ["Not started", "In progress", "Done"])).toBeNull();
  });

  test("returns null for an unknown row or property", () => {
    const db = sample();
    expect(stepCard(db, "Status", "nope", "up", shown)).toBeNull();
    expect(stepCard(db, "Nope", idOf(db, "A"), "down", shown)).toBeNull();
  });
});
