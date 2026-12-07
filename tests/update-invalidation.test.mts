import { beforeEach, describe, expect, test } from "bun:test";
import { installFakeDb } from "./support/fake-db.mts";

const db = installFakeDb();

const { createPage, updatePage } = await import("@/lib/db");

async function pages() {
  const a = (await createPage(null)).id;
  return { a };
}

beforeEach(() => db.reset());

describe("updatePage cache invalidation", () => {
  test("a title or icon save is one statement and still drops the cached tree", async () => {
    const p = await pages();
    db.queries.length = 0;
    db.revalidated.length = 0;
    expect((await updatePage(p.a, { title: "New" }, "owner")).status).toBe("saved");
    expect(db.queries.length).toBe(1);
    expect(db.revalidated).toEqual(["notes-tree"]);
    db.revalidated.length = 0;
    expect((await updatePage(p.a, { icon: "📝" }, "owner")).status).toBe("saved");
    expect(db.revalidated).toEqual(["notes-tree"]);
  });

  test("a body-only save drops nothing", async () => {
    const p = await pages();
    db.revalidated.length = 0;
    await updatePage(p.a, { content: { type: "doc", content: [] } }, "owner");
    expect(db.revalidated).toEqual([]);
  });

  test("an MCP title change drops the tree before it returns", async () => {
    const p = await pages();
    db.revalidated.length = 0;
    await updatePage(p.a, { title: "From Claude" }, { mcpClient: "test" });
    expect(db.revalidated).toEqual(["notes-tree"]);
  });

  test("a save that finds nothing drops nothing", async () => {
    db.revalidated.length = 0;
    expect((await updatePage(crypto.randomUUID(), { title: "x" }, "owner")).status).toBe("missing");
    expect(db.revalidated).toEqual([]);
  });
});
