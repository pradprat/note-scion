import { beforeEach, describe, expect, test } from "bun:test";
import { installFakeDb } from "./support/fake-db.mts";

const db = installFakeDb();

const { createPage, movePage, MoveError } = await import("@/lib/db");

const stamp = (id: string) => db.page(id)?.updated_at.getTime();
const parentOf = (id: string) => db.page(id)?.parent_id ?? null;

async function pages() {
  const r = (await createPage(null)).id;
  const a = (await createPage(r)).id;
  const b = (await createPage(a)).id;
  const c = (await createPage(b)).id;
  const d = (await createPage(null)).id;
  const trashed = (await createPage(null)).id;
  db.page(trashed)!.deleted_at = new Date();
  return { r, a, b, c, d, trashed };
}

const fails = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a failure");
};

beforeEach(() => db.reset());

describe("movePage", () => {
  test("a move is one statement, with or without a parent", async () => {
    const p = await pages();
    db.queries.length = 0;
    await movePage(p.b, p.d);
    expect(db.queries.length).toBe(1);
    expect(parentOf(p.b)).toBe(p.d);
    db.queries.length = 0;
    await movePage(p.b, null);
    expect(db.queries.length).toBe(1);
    expect(parentOf(p.b)).toBeNull();
    expect(db.revalidated.at(-1)).toBe("notes-tree");
  });

  test("an explicit position is kept, and the last position is used otherwise", async () => {
    const p = await pages();
    await movePage(p.b, p.d, 7.5);
    expect(db.page(p.b)?.position).toBe(7.5);
    await movePage(p.c, p.d);
    expect(db.page(p.c)?.position).toBe(8.5);
  });

  test("into itself, into a child or grandchild: the same messages, nothing changes", async () => {
    const p = await pages();
    const own = await fails(() => movePage(p.a, p.a));
    expect(own).toBeInstanceOf(MoveError);
    expect(own.message).toBe("A page can't be moved inside itself");
    for (const target of [p.b, p.c]) {
      const before = stamp(p.a);
      const error = await fails(() => movePage(p.a, target));
      expect(error).toBeInstanceOf(MoveError);
      expect(error.message).toBe("A page can't be moved inside its own sub-page");
      expect(parentOf(p.a)).toBe(p.r);
      expect(stamp(p.a)).toBe(before);
    }
  });

  test("a missing or trashed target is refused with the target message", async () => {
    const p = await pages();
    for (const target of [crypto.randomUUID(), p.trashed]) {
      const error = await fails(() => movePage(p.a, target));
      expect(error).toBeInstanceOf(MoveError);
      expect(error.message).toBe("The target page doesn't exist or is in the trash");
    }
    expect(parentOf(p.a)).toBe(p.r);
  });

  test("a missing or trashed page is refused with the page message", async () => {
    const p = await pages();
    for (const id of [crypto.randomUUID(), p.trashed]) {
      for (const target of [null, p.d]) {
        const error = await fails(() => movePage(id, target));
        expect(error).toBeInstanceOf(MoveError);
        expect(error.message).toBe("That page doesn't exist or is in the trash");
      }
    }
  });

  test("a missing page moved under a missing target reports the target first, as before", async () => {
    const error = await fails(() => movePage(crypto.randomUUID(), crypto.randomUUID()));
    expect(error.message).toBe("The target page doesn't exist or is in the trash");
  });

  test("a bad position is refused before any statement runs", async () => {
    const p = await pages();
    db.queries.length = 0;
    const error = await fails(() => movePage(p.a, p.d, Number.NaN));
    expect(error.message).toBe("Invalid position");
    expect(db.queries.length).toBe(0);
  });

  test("a failed move costs one diagnosing statement more, and a successful one costs none", async () => {
    const p = await pages();
    db.queries.length = 0;
    await fails(() => movePage(p.a, p.c));
    expect(db.queries.length).toBe(2);
  });

  test("when the target became a child before the update, the move is refused and no cycle is stored", async () => {
    const p = await pages();
    let armed = true;
    db.beforeStatement = async () => {
      if (!armed) return;
      armed = false;
      await movePage(p.d, p.a);
    };
    const error = await fails(() => movePage(p.a, p.d));
    db.beforeStatement = null;
    expect(error.message).toBe("A page can't be moved inside its own sub-page");
    expect(parentOf(p.d)).toBe(p.a);
    expect(parentOf(p.a)).toBe(p.r);
  });

  test("when the target turns valid between the attempt and the diagnosis, the move still goes through", async () => {
    const p = await pages();
    let calls = 0;
    db.beforeStatement = () => {
      if (++calls === 2) db.page(p.trashed)!.deleted_at = null;
    };
    await movePage(p.a, p.trashed);
    db.beforeStatement = null;
    expect(parentOf(p.a)).toBe(p.trashed);
  });
});

describe("movePage with other spellings of the same id", () => {
  test("moving a page into itself is refused for hyphenless, braces and upper-case forms, as page or as parent", async () => {
    const p = await pages();
    const spellings = (id: string) => [id.replace(/-/g, ""), `{${id}}`, id.replace(/-/g, "").toUpperCase(), id.toUpperCase()];
    for (const form of spellings(p.a)) {
      expect(await fails(() => movePage(p.a, form))).toBeInstanceOf(MoveError);
      expect(await fails(() => movePage(form, p.a))).toBeInstanceOf(Error);
      expect(parentOf(p.a)).toBe(p.r);
    }
  });
});
