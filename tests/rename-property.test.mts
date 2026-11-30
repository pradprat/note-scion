import { describe, expect, test } from "bun:test";
import { addRow, newDatabase, normalizeDatabase, renameProperty, setCell, type DatabaseData } from "@/lib/database-model";

function sample(): DatabaseData {
  let db = newDatabase();
  const first = addRow(db, { Name: "Write", Status: "Not started", Date: "2026-12-02" });
  db = first.db;
  return setCell(db, first.id, "Date", "2026-12-03");
}

describe("renameProperty", () => {
  test("renames the label and moves each row's value with it", () => {
    const db = sample();
    const next = renameProperty(db, "Date", "Due");
    expect(next.properties.map((p) => p.name)).toEqual(["Name", "Status", "Due"]);
    const row = next.rows.find((r) => r.cells.Name === "Write")!;
    expect(row.cells.Due).toBe("2026-12-03");
    expect("Date" in row.cells).toBe(false);
  });

  test("renaming the title column keeps the row titles", () => {
    const next = renameProperty(sample(), "Name", "Task");
    expect(next.properties[0]).toEqual({ name: "Task", type: "title" });
    expect(next.rows.some((r) => r.cells.Task === "Write")).toBe(true);
  });

  test("follows the board's group-by property", () => {
    const next = renameProperty(sample(), "Status", "Stage");
    expect(next.views.groupBy).toBe("Stage");
  });

  test("a name already used in the database gets a number", () => {
    const next = renameProperty(sample(), "Date", "Status");
    expect(next.properties.map((p) => p.name)).toEqual(["Name", "Status", "Status 2"]);
  });

  test("an empty name changes nothing", () => {
    const db = sample();
    expect(renameProperty(db, "Date", "   ")).toBe(db);
  });

  test("keeps the same name or an unknown column as it is", () => {
    const db = sample();
    expect(renameProperty(db, "Date", "Date")).toBe(db);
    expect(renameProperty(db, "Nope", "Other")).toBe(db);
  });

  test("a long name is cut to the limit and survives normalizing", () => {
    const next = renameProperty(sample(), "Date", "x".repeat(300));
    const again = normalizeDatabase(JSON.parse(JSON.stringify(next)));
    expect(again.properties[2].name).toBe(next.properties[2].name);
    expect(next.properties[2].name.length).toBe(120);
  });
});
