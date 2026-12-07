import { beforeEach, describe, expect, test } from "bun:test";
import { installFakeDb, type FakeRow } from "./support/fake-db.mts";

const db = installFakeDb();
const { movePage } = await import("@/lib/db");

const A = "0a000000-0000-4000-8000-00000000000a";
const B = "0b000000-0000-4000-8000-00000000000b";
const C = "0c000000-0000-4000-8000-00000000000c";
const D = "0d000000-0000-4000-8000-00000000000d";

function add(id: string, parentId: string | null, position: number): FakeRow {
  const row: FakeRow = {
    id, parent_id: parentId, title: id.slice(0, 2), icon: null, content: null, position,
    created_at: new Date(), updated_at: new Date(), deleted_at: null, mcp_editor: null, mcp_edited_at: null, mcp_base: null,
  };
  db.pages.push(row);
  return row;
}

beforeEach(() => {
  db.reset();
  add(A, null, 1);
  add(B, A, 1);
  add(C, B, 1);
  add(D, null, 2);
});

const parentOf = (id: string) => db.page(id)?.parent_id;

describe("movePage ids in any letter case", () => {
  test("moving a page into itself is refused when the ids differ only in case", async () => {
    await expect(movePage(A, A.toUpperCase())).rejects.toThrow("A page can't be moved inside itself");
    await expect(movePage(A.toUpperCase(), A)).rejects.toThrow("A page can't be moved inside itself");
    await expect(movePage(A.toUpperCase(), A.toUpperCase())).rejects.toThrow("A page can't be moved inside itself");
    expect(parentOf(A)).toBeNull();
  });

  test("moving a page into its own sub-page is refused with an upper-case parent or page", async () => {
    await expect(movePage(A, C.toUpperCase())).rejects.toThrow("A page can't be moved inside its own sub-page");
    await expect(movePage(A.toUpperCase(), C)).rejects.toThrow("A page can't be moved inside its own sub-page");
    await expect(movePage(A.toUpperCase(), B.toUpperCase())).rejects.toThrow("A page can't be moved inside its own sub-page");
    expect(parentOf(A)).toBeNull();
  });

  test("a legal move with upper-case ids still works", async () => {
    await movePage(C.toUpperCase(), D.toUpperCase());
    expect(parentOf(C)).toBe(D);
    await movePage(C.toUpperCase(), null);
    expect(parentOf(C)).toBeNull();
  });

  test("a missing or trashed upper-case target keeps its message", async () => {
    await expect(movePage(A, "FFFFFFFF-FFFF-4FFF-8FFF-FFFFFFFFFFFF")).rejects.toThrow("The target page doesn't exist or is in the trash");
    db.page(D)!.deleted_at = new Date();
    await expect(movePage(A, D.toUpperCase())).rejects.toThrow("The target page doesn't exist or is in the trash");
  });
});
