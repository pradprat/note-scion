import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, test } from "bun:test";
import { installFakeDb } from "./support/fake-db.mts";

const db = installFakeDb();

const TOKEN = randomBytes(32).toString("base64url");
process.env.NOTES_MCP_TOKEN = TOKEN;

const { POST } = await import("@/app/api/mcp/route");
const { pageHead } = await import("@/lib/db");
const { addImageToPage, APPEND_ATTEMPTS } = await import("@/lib/add-image");

let nextId = 1;
async function call(name: string, args: Record<string, unknown> = {}) {
  const response = await POST(
    new Request("http://notes.test/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method: "tools/call", params: { name, arguments: args } }),
    })
  );
  const reply = (await response.json()) as { result: { content: { text: string }[]; isError?: boolean } };
  return { text: reply.result.content.map((part) => part.text).join("\n"), isError: Boolean(reply.result.isError) };
}

const PNG = Buffer.from(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])).toString("base64");
const MISSING = "0a1b2c3d-0000-4000-8000-123456789abc";

const LOADS_BODY = /^select id, parent_id, title, icon, position, content,/;
const HEAD = /^select id, parent_id, title, icon, position from notes_pages where id = \$1 and deleted_at is null$/;
const bodyLoads = () => db.queries.filter((statement) => LOADS_BODY.test(statement)).length;
const heads = () => db.queries.filter((statement) => HEAD.test(statement)).length;

function seed(title: string, icon: string | null = null, parentId: string | null = null, trashed = false) {
  const row = {
    id: crypto.randomUUID(), parent_id: parentId, title, icon, position: db.pages.length + 1,
    content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `body of ${title}` }] }] },
    created_at: new Date(), updated_at: new Date(), deleted_at: trashed ? new Date() : null,
    mcp_editor: null, mcp_edited_at: null, mcp_base: null,
  };
  db.pages.push(row);
  return row;
}

beforeEach(() => db.reset());

describe("pageHead", () => {
  test("returns id, parent, title, icon and position of a live page, with no content", async () => {
    const parent = seed("Parent");
    const child = seed("Child", "R", parent.id);
    expect(await pageHead(child.id)).toEqual({ id: child.id, parentId: parent.id, title: "Child", icon: "R", position: child.position });
    expect(db.queries).toHaveLength(1);
    expect(db.queries[0]).not.toContain("content");
  });

  test("a trashed page, an unknown id and a malformed id are null; the malformed id asks nothing", async () => {
    const gone = seed("Gone", null, null, true);
    expect(await pageHead(gone.id)).toBeNull();
    expect(await pageHead(MISSING)).toBeNull();
    const before = db.queries.length;
    expect(await pageHead("nope")).toBeNull();
    expect(db.queries.length).toBe(before);
  });
});

describe("create_page", () => {
  test("a missing parent is the same error and nothing is created", async () => {
    const reply = await call("create_page", { title: "New", parentId: MISSING });
    expect(reply).toEqual({ text: `No parent page with id ${MISSING}.`, isError: true });
    expect(db.pages).toHaveLength(0);
    expect(bodyLoads()).toBe(0);
  });

  test("a trashed parent counts as missing", async () => {
    const gone = seed("Gone", null, null, true);
    expect((await call("create_page", { title: "New", parentId: gone.id })).text).toBe(`No parent page with id ${gone.id}.`);
  });

  test("an existing parent is checked without loading its body", async () => {
    const parent = seed("Parent");
    const reply = await call("create_page", { title: "Child", parentId: parent.id });
    expect(reply.isError).toBe(false);
    expect(reply.text).toContain('Created "Child"');
    expect(db.pages.find((row) => row.title === "Child")?.parent_id).toBe(parent.id);
    expect(heads()).toBe(1);
    expect(bodyLoads()).toBe(0);
  });
});

describe("start_image_upload", () => {
  test("a missing page is the same error and makes no link", async () => {
    const reply = await call("start_image_upload", { id: MISSING });
    expect(reply).toEqual({ text: `No page with id ${MISSING}.`, isError: true });
    expect(db.uploads.size).toBe(0);
    expect(bodyLoads()).toBe(0);
  });

  test("a found page gets a link that names its title, and its body is not loaded", async () => {
    const page = seed("  Holiday photos  ");
    const reply = await call("start_image_upload", { id: page.id, alt: "Beach" });
    expect(reply.isError).toBe(false);
    expect(reply.text).toContain('Upload link for "Holiday photos" (works once');
    expect(db.uploads.size).toBe(1);
    expect(bodyLoads()).toBe(0);
  });

  test("an empty title reads as Untitled", async () => {
    const page = seed("");
    expect((await call("start_image_upload", { id: page.id })).text).toContain('Upload link for "Untitled"');
  });
});

describe("move_page", () => {
  test("a missing page and a missing parent keep their messages and move nothing", async () => {
    const page = seed("Page");
    expect(await call("move_page", { id: MISSING })).toEqual({ text: `No page with id ${MISSING}.`, isError: true });
    expect(await call("move_page", { id: page.id, parentId: MISSING })).toEqual({
      text: `No parent page with id ${MISSING}.`,
      isError: true,
    });
    expect(page.parent_id).toBeNull();
    expect(bodyLoads()).toBe(0);
  });

  test("a found page and parent are checked without bodies, and the move still happens", async () => {
    const page = seed("Page");
    const parent = seed("Parent");
    const reply = await call("move_page", { id: page.id, parentId: parent.id });
    expect(reply).toEqual({ text: "Moved to: Parent / Page", isError: false });
    expect(page.parent_id).toBe(parent.id);
    expect(heads()).toBe(2);
    expect(bodyLoads()).toBe(0);
  });

  test("moving a page inside itself or its own sub-page still gives the move error", async () => {
    const page = seed("Page");
    const child = seed("Child", null, page.id);
    expect((await call("move_page", { id: page.id, parentId: page.id })).text).toBe("A page can't be moved inside itself");
    expect((await call("move_page", { id: page.id, parentId: child.id })).text).toBe(
      "A page can't be moved inside its own sub-page"
    );
  });
});

describe("delete_page", () => {
  test("a missing or already trashed page is the same error", async () => {
    const gone = seed("Gone", null, null, true);
    expect(await call("delete_page", { id: MISSING })).toEqual({ text: `No page with id ${MISSING}.`, isError: true });
    expect(await call("delete_page", { id: gone.id })).toEqual({ text: `No page with id ${gone.id}.`, isError: true });
    expect(bodyLoads()).toBe(0);
  });

  test("a found page is named with its icon and sub-page count, and its body is not loaded", async () => {
    const page = seed("Plan", "P");
    seed("Sub", null, page.id);
    const reply = await call("delete_page", { id: page.id });
    expect(reply.isError).toBe(false);
    expect(reply.text).toBe('Moved "P Plan" and 1 sub-page(s) to the trash. It can be restored for 30 days.');
    expect(page.deleted_at).not.toBeNull();
    expect(bodyLoads()).toBe(0);
  });
});

describe("add_image", () => {
  test("a missing page is the same error, stores no image and writes nothing", async () => {
    const reply = await call("add_image", { id: MISSING, data: PNG });
    expect(reply).toEqual({ text: `No page with id ${MISSING}.`, isError: true });
    expect(db.images).toHaveLength(0);
    expect(db.queries.some((statement) => statement.startsWith("insert into notes_images"))).toBe(false);
    expect(db.queries.some((statement) => statement.startsWith("update notes_pages"))).toBe(false);
  });

  test("a trashed page is missing too", async () => {
    const gone = seed("Gone", null, null, true);
    expect((await call("add_image", { id: gone.id, data: PNG })).isError).toBe(true);
    expect(db.images).toHaveLength(0);
  });

  test("a found page loads its body once, keeps its text and gets the picture block at the end", async () => {
    const page = seed("Pics");
    const reply = await call("add_image", { id: page.id, data: PNG, alt: "  A chart " });
    expect(reply.isError).toBe(false);
    expect(reply.text).toMatch(/^Added the picture to "Pics": !\[A chart\]\(\/api\/images\/[0-9a-f-]{36}\)$/);
    expect(bodyLoads()).toBe(1);
    expect(db.images).toHaveLength(1);
    const content = db.page(page.id)!.content as { content: { type: string; attrs?: { src: string; alt: string } }[] };
    expect(content.content.map((block) => block.type)).toEqual(["paragraph", "noteImage"]);
    expect(content.content[1].attrs).toEqual({ src: `/api/images/${db.images[0].id}`, alt: "A chart" });
  });

  test("a blank description is saved as Image", async () => {
    const page = seed("Pics");
    expect((await call("add_image", { id: page.id, data: PNG, alt: "   " })).text).toContain("![Image](");
  });

  test("a conflict is retried with a fresh load and the picture is saved once", async () => {
    const page = seed("Pics");
    let bumped = false;
    db.beforeStatement = (statement) => {
      if (!bumped && statement.startsWith("update notes_pages set")) {
        bumped = true;
        db.page(page.id)!.updated_at = new Date(Date.now() + 5000);
      }
    };
    const result = await addImageToPage(page.id, "image/png", Buffer.from(PNG, "base64"), "x", "owner");
    expect(result.status).toBe("added");
    expect(db.images).toHaveLength(1);
    expect(bodyLoads()).toBe(2);
  });

  test("a page that conflicts every time ends as busy, with the picture kept once", async () => {
    const page = seed("Pics");
    let bumps = 0;
    db.beforeStatement = (statement) => {
      if (statement.startsWith("update notes_pages set")) db.page(page.id)!.updated_at = new Date(Date.now() + 5000 + ++bumps);
    };
    const result = await addImageToPage(page.id, "image/png", Buffer.from(PNG, "base64"), "x", "owner");
    expect(result.status).toBe("busy");
    expect(db.images).toHaveLength(1);
    expect(bodyLoads()).toBe(APPEND_ATTEMPTS);
  });
});
