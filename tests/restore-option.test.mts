import { describe, expect, test } from "bun:test";
import { addRow, cellOf, deleteOption, newDatabase, restoreOption, setCell, type DatabaseData } from "@/lib/database-model";

function sample(): DatabaseData {
  let db = { ...newDatabase(), rows: [] as DatabaseData["rows"] };
  for (const [name, status] of [["A", "In progress"], ["B", "In progress"], ["C", "Done"]] as const) {
    db = addRow(db, { Name: name, Status: status }).db;
  }
  return db;
}
const options = (db: DatabaseData) => db.properties.find((p) => p.name === "Status")!.options!;
const status = (db: DatabaseData, i: number) => cellOf(db.rows[i], "Status");

describe("restoreOption", () => {
  test("undoes a deleted lane: same place, same group, same cards", () => {
    const db = sample();
    const option = options(db)[1];
    const ids = db.rows.filter((r) => cellOf(r, "Status") === option.name).map((r) => r.id);
    const back = restoreOption(deleteOption(db, "Status", option.name), "Status", option, 1, ids);
    expect(options(back)).toEqual(options(db));
    expect(back.rows).toEqual(db.rows);
  });

  test("leaves a card that was given another value in the meantime", () => {
    const db = sample();
    const option = options(db)[1];
    const ids = [db.rows[0].id, db.rows[1].id];
    let gone = deleteOption(db, "Status", option.name);
    gone = setCell(gone, db.rows[0].id, "Status", "Done");
    const back = restoreOption(gone, "Status", option, 1, ids);
    expect(status(back, 0)).toBe("Done");
    expect(status(back, 1)).toBe("In progress");
  });

  test("does not add a second option when one of that name came back, and clamps the index", () => {
    const db = sample();
    const option = options(db)[1];
    const back = restoreOption(db, "Status", option, 1, []);
    expect(options(back)).toEqual(options(db));
    const end = restoreOption(deleteOption(db, "Status", option.name), "Status", option, 99, []);
    expect(options(end).map((o) => o.name)).toEqual(["Not started", "Done", "In progress"]);
  });

  test("ignores missing rows and an unknown property", () => {
    const db = sample();
    expect(restoreOption(db, "Nope", options(db)[0], 0, [])).toBe(db);
    const option = options(db)[2];
    const back = restoreOption(deleteOption(db, "Status", option.name), "Status", option, 2, ["missing", db.rows[2].id]);
    expect(status(back, 2)).toBe("Done");
  });
});
