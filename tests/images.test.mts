import { beforeEach, describe, expect, mock, test } from "bun:test";
import { installFakeDb } from "./support/fake-db.mts";

const db = installFakeDb();

process.env.NOTES_SESSION_SECRET = "a-throwaway-secret-for-tests-only";
const { createSessionValue, SESSION_COOKIE } = await import("@/lib/session");

let cookieValue: string | undefined;
mock.module("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === SESSION_COOKIE && cookieValue ? { value: cookieValue } : undefined) }),
}));

const { POST } = await import("@/app/api/images/route");
const { GET } = await import("@/app/api/images/[id]/route");
const { purgeOrphanImages } = await import("@/lib/db");
const { fromMarkdown, toMarkdown } = await import("@/lib/markdown");
const { sniffImageType, MAX_IMAGE_BYTES } = await import("@/lib/images");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const ID = "0a1b2c3d-0000-4000-8000-123456789abc";

function upload(body: BodyInit | null, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://notes.test/api/images", {
      method: "POST",
      body,
      headers: { origin: "http://notes.test", host: "notes.test", "content-type": "image/png", ...headers },
    }) as never
  );
}

const get = (id: string) => GET(new Request(`http://notes.test/api/images/${id}`) as never, { params: Promise.resolve({ id }) });

beforeEach(async () => {
  db.reset();
  cookieValue = await createSessionValue();
});

describe("image Markdown", () => {
  test("an image line reads and writes back unchanged", () => {
    const md = `Before\n\n![A \\[cat\\] pic](/api/images/${ID})\n\nAfter`;
    const doc = fromMarkdown(md);
    expect(doc.content?.[1]).toEqual({ type: "noteImage", attrs: { src: `/api/images/${ID}`, alt: "A [cat] pic" } });
    expect(toMarkdown(doc)).toBe(md);
  });

  test("an image from another site is never turned into an image block", () => {
    const doc = fromMarkdown("![x](https://evil.test/a.png)");
    expect(JSON.stringify(doc)).not.toContain("noteImage");
  });

  test("the site's own origin in front still reads as an image", () => {
    const doc = fromMarkdown(`![](https://notes.example.com/api/images/${ID})`);
    expect(doc.content?.[0].type).toBe("noteImage");
    expect(doc.content?.[0].attrs?.src).toBe(`/api/images/${ID}`);
  });
});

describe("sniffImageType", () => {
  test("knows the four allowed types by their first bytes", () => {
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new TextEncoder().encode("GIF89a...."))).toBe("image/gif");
    expect(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });
  test("refuses SVG, HTML and anything else", () => {
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("POST /api/images and GET /api/images/<id>", () => {
  test("keeps an image and serves the same bytes back, locked down", async () => {
    const created = await upload(PNG);
    expect(created.status).toBe(201);
    const { url } = (await created.json()) as { url: string };
    expect(url).toMatch(/^\/api\/images\/[0-9a-f-]{36}$/);

    const served = await get(url.split("/").pop()!);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect(served.headers.get("content-security-policy")).toContain("sandbox");
    expect(served.headers.get("cache-control")).toContain("private");
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(PNG);
  });

  test("the type comes from the bytes, not from what the browser says", async () => {
    const created = await upload(PNG, { "content-type": "image/jpeg" });
    const { url } = (await created.json()) as { url: string };
    expect((await get(url.split("/").pop()!)).headers.get("content-type")).toBe("image/png");
    expect((await upload(new TextEncoder().encode("<svg/>"), { "content-type": "image/png" })).status).toBe(415);
  });

  test("needs a signed-in browser, both ways", async () => {
    const created = await upload(PNG);
    const id = ((await created.json()) as { url: string }).url.split("/").pop()!;
    cookieValue = undefined;
    expect((await upload(PNG)).status).toBe(401);
    expect((await get(id)).status).toBe(401);
    expect(db.images).toHaveLength(1);
  });

  test("refuses a post from another site, an empty body and an oversize one", async () => {
    expect((await upload(PNG, { origin: "http://evil.test" })).status).toBe(403);
    expect((await upload(new Uint8Array())).status).toBe(400);
    expect((await upload(new Uint8Array(MAX_IMAGE_BYTES + 1))).status).toBe(413);
    expect(db.images).toHaveLength(0);
  });

  test("an unknown or malformed id is a 404", async () => {
    expect((await get(ID)).status).toBe(404);
    expect((await get("not-an-id")).status).toBe(404);
  });
});

describe("purgeOrphanImages", () => {
  test("clears old images no page names, and keeps the rest", async () => {
    const make = async () => ((await (await upload(PNG)).json()) as { url: string }).url.split("/").pop()!;
    const [used, unused, fresh] = [await make(), await make(), await make()];
    for (const row of db.images) if (row.id !== fresh) row.old = true;
    db.pages.push({
      id: crypto.randomUUID(), parent_id: null, title: "p", icon: null, position: 1,
      content: { type: "doc", content: [{ type: "noteImage", attrs: { src: `/api/images/${used}` } }] },
      created_at: new Date(), updated_at: new Date(), deleted_at: new Date(), mcp_editor: null, mcp_edited_at: null,
    });
    await purgeOrphanImages();
    expect(db.images.map((row) => row.id).sort()).toEqual([used, fresh].sort());
    expect(db.images.some((row) => row.id === unused)).toBe(false);
  });

  const page = (content: unknown, deleted = false) => ({
    id: crypto.randomUUID(), parent_id: null, title: "p", icon: null, position: 1, content,
    created_at: new Date(), updated_at: new Date(), deleted_at: deleted ? new Date() : null,
    mcp_editor: null, mcp_edited_at: null, mcp_base: null,
  });
  const image = (id: string, old = true) => ({ id, mime: "image/png", data: "", byte_size: 0, old });
  const ref = (id: string) => ({ type: "noteImage", attrs: { src: `/api/images/${id}` } });
  const oldRule = (images: { id: string; old: boolean }[], pages: { content: unknown }[]) =>
    images.filter((row) => !row.old || pages.some((p) => JSON.stringify(p.content ?? null).includes(row.id))).map((row) => row.id).sort();

  test("deletes exactly the set the previous substring rule deleted, on a tricky fixture", async () => {
    const A = "0a1b2c3d-0000-4000-8000-123456789abc";
    const B = "0a1b2c3d-0000-4000-8000-123456789abd";
    const C = "0a1b2c3d-0000-4000-8000-123456789ab0";
    const D = "1a1b2c3d-0000-4000-8000-123456789abc";
    const NESTED = "2b2b2b2b-1111-4111-8111-222222222222";
    const TRASHED = "3c3c3c3c-2222-4222-8222-333333333333";
    const GLUED = "4d4d4d4d-3333-4333-8333-444444444444";
    const IN_ALT = "5e5e5e5e-4444-4444-8444-555555555555";
    const ORPHAN = "6f6f6f6f-5555-4555-8555-666666666666";
    const FRESH_ORPHAN = "7a7a7a7a-6666-4666-8666-777777777777";
    db.images.push(
      image(A), image(B), image(C), image(D), image(NESTED), image(TRASHED), image(GLUED), image(IN_ALT), image(ORPHAN),
      image(FRESH_ORPHAN, false)
    );
    db.pages.push(
      page({ type: "doc", content: [{ type: "paragraph" }, ref(A)] }),
      page({ type: "doc", content: [{ type: "toggle", content: [{ type: "bulletList", content: [{ type: "listItem", content: [ref(NESTED)] }] }] }] }),
      page({ type: "doc", content: [ref(TRASHED)] }, true),
      page({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: `x${GLUED}f and ${B.slice(0, 35)} cut short` }] }] }),
      page({ type: "doc", content: [{ type: "noteImage", attrs: { src: "/other.png", alt: `see ${IN_ALT}` } }] }),
      page(null)
    );
    const expected = oldRule(db.images, db.pages);
    await purgeOrphanImages();
    expect(db.images.map((row) => row.id).sort()).toEqual(expected);
    expect(expected).toEqual([A, NESTED, TRASHED, GLUED, IN_ALT, FRESH_ORPHAN].sort());
    expect(db.images.some((row) => [B, C, D, ORPHAN].includes(row.id))).toBe(false);
  });

  test("an id glued to other hex and dashes in page text is still found, as the previous rule found it", async () => {
    const prefix = "11111111-2222-3333-4444-";
    const ids = [
      "a1a1a1a1-0000-4000-8000-000000000001",
      "a1a1a1a1-0000-4000-8000-000000000002",
      "a1a1a1a1-0000-4000-8000-000000000003",
      "a1a1a1a1-0000-4000-8000-000000000004",
      "a1a1a1a1-0000-4000-8000-000000000005",
      "a1a1a1a1-0000-4000-8000-000000000006",
      "a1a1a1a1-0000-4000-8000-000000000007",
    ];
    const orphan = "a1a1a1a1-0000-4000-8000-0000000000ff";
    const texts = [
      `${prefix}5555${ids[0]}`,
      `${prefix}555${ids[1]}`,
      `${prefix}55555${ids[2]}`,
      `${prefix}555555555555${ids[3]}`,
      `${crypto.randomUUID()}abcd${ids[4]}`,
      `abcdef-1234-${ids[5]}-abcdef-1234`,
      `${ids[6]}${crypto.randomUUID()}`,
    ];
    db.images.push(...ids.map((id) => image(id)), image(orphan));
    db.pages.push(...texts.map((t) => page({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: t }] }] })));
    const expected = oldRule(db.images, db.pages);
    expect(expected).toEqual([...ids].sort());
    await purgeOrphanImages();
    expect(db.images.map((row) => row.id).sort()).toEqual(expected);
  });

  test("with no pages at all, every old image is cleared and a fresh one is kept", async () => {
    const OLD = "8b8b8b8b-7777-4777-8777-888888888888";
    const FRESH = "9c9c9c9c-8888-4888-8888-999999999999";
    db.images.push(image(OLD), image(FRESH, false));
    expect(oldRule(db.images, db.pages)).toEqual([FRESH]);
    await purgeOrphanImages();
    expect(db.images.map((row) => row.id)).toEqual([FRESH]);
  });

  test("one statement per purge", async () => {
    db.images.push(image("0a1b2c3d-0000-4000-8000-000000000001"));
    const before = db.queries.length;
    await purgeOrphanImages();
    expect(db.queries.slice(before)).toHaveLength(1);
  });
});

describe("MCP image tools", () => {
  const ENDPOINT = "http://notes.test/api/mcp";
  const TOKEN = "mcp-test-token-for-images-only-0123456789";
  process.env.NOTES_MCP_TOKEN = TOKEN;
  let rpcId = 1;
  type Part = { type: string; text?: string; data?: string; mimeType?: string };
  async function tool(name: string, args: Record<string, unknown>) {
    const { POST: mcp } = await import("@/app/api/mcp/route");
    const response = await mcp(
      new Request(ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${TOKEN}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method: "tools/call", params: { name, arguments: args } }),
      })
    );
    const reply = (await response.json()) as { result?: { content: Part[]; isError?: boolean }; error?: { message: string } };
    if (reply.error) return { parts: [{ type: "text", text: reply.error.message }] as Part[], isError: true };
    return { parts: reply.result!.content, isError: Boolean(reply.result!.isError) };
  }
  const pageText = (parts: Part[]) => parts.map((p) => p.text ?? "").join("\n");
  const png = Buffer.from(PNG).toString("base64");
  async function makePage() {
    const made = await tool("create_page", { title: "Pics", markdown: "Before" });
    return /([0-9a-f]{8}-[0-9a-f-]{27})/.exec(pageText(made.parts))![1];
  }

  test("add_image puts a picture on the page, read_page shows its line, read_image returns the pixels", async () => {
    const id = await makePage();
    const added = await tool("add_image", { id, data: png, alt: "A chart" });
    expect(added.isError).toBe(false);
    const path = /\((\/api\/images\/[0-9a-f-]{36})\)/.exec(pageText(added.parts))![1];

    const read = pageText((await tool("read_page", { id })).parts);
    expect(read).toContain(`![A chart](${path})`);
    expect(read).toContain("Before");

    const seen = await tool("read_image", { image: path });
    expect(seen.isError).toBe(false);
    expect(seen.parts[0]).toEqual({ type: "image", data: png, mimeType: "image/png" });
    expect((await tool("read_image", { image: path.split("/").pop() })).isError).toBe(false);
  });

  test("a picture survives an append and a rewrite that keeps its line", async () => {
    const id = await makePage();
    const path = /\((\/api\/images\/[0-9a-f-]{36})\)/.exec(pageText((await tool("add_image", { id, data: png })).parts))![1];
    await tool("update_page", { id, markdown: "More text", mode: "append" });
    expect(pageText((await tool("read_page", { id })).parts)).toContain(path);
  });

  test("add_image refuses SVG, bad base64, a missing page and an oversize picture; nothing is kept", async () => {
    const id = await makePage();
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64");
    expect((await tool("add_image", { id, data: svg })).isError).toBe(true);
    expect((await tool("add_image", { id, data: "***not base64***" })).isError).toBe(true);
    expect((await tool("add_image", { id: ID, data: png })).isError).toBe(true);
    const big = Buffer.concat([Buffer.from(PNG), Buffer.alloc(3_000_001)]).toString("base64");
    expect((await tool("add_image", { id, data: big })).isError).toBe(true);
    expect(db.images).toHaveLength(0);
  });

  test("read_image refuses a malformed or unknown id", async () => {
    expect((await tool("read_image", { image: "nope" })).isError).toBe(true);
    expect((await tool("read_image", { image: ID })).isError).toBe(true);
  });
  describe("start_image_upload and POST /api/images/upload/<token>", () => {
    async function startUpload(id: string, alt?: string) {
      const reply = await tool("start_image_upload", alt === undefined ? { id } : { id, alt });
      const text = pageText(reply.parts);
      const link = /(http:\/\/notes\.test\/api\/images\/upload\/[A-Za-z0-9_-]{43})/.exec(text)?.[1];
      return { reply, text, link: link!, token: link?.split("/").pop() as string };
    }
    async function send(token: string, body: BodyInit | null, headers: Record<string, string> = {}) {
      const { POST: put } = await import("@/app/api/images/upload/[token]/route");
      return put(
        new Request(`http://notes.test/api/images/upload/${token}`, { method: "POST", body, headers }) as never,
        { params: Promise.resolve({ token }) }
      );
    }

    test("the link adds the file to the end of the page, as the MCP client, and works once", async () => {
      const id = await makePage();
      const { reply, text, link, token } = await startUpload(id, "A big chart");
      expect(reply.isError).toBe(false);
      expect(text).toContain(`curl -sS --data-binary @<path-to-file> ${link}`);
      expect([...db.uploads.keys()].join()).not.toContain(token);

      const response = await send(token, PNG);
      expect(response.status).toBe(201);
      const body = (await response.json()) as { added: string; page: string; pageId: string };
      expect(body.added).toMatch(/^!\[A big chart\]\(\/api\/images\/[0-9a-f-]{36}\)$/);
      expect(body.pageId).toBe(id);
      expect(db.images[0].data).toBe(png);

      const read = pageText((await tool("read_page", { id })).parts);
      expect(read.trimEnd().endsWith(body.added)).toBe(true);
      expect(db.page(id)!.mcp_edited_at).not.toBeNull();

      expect((await send(token, PNG)).status).toBe(404);
      expect(db.images).toHaveLength(1);
    });

    test("a picture over add_image's 3 MB limit goes through", async () => {
      const id = await makePage();
      const { token } = await startUpload(id);
      const big = Buffer.concat([Buffer.from(PNG), Buffer.alloc(3_500_000)]);
      expect((await send(token, big)).status).toBe(201);
    });

    test("a wrong file is refused without using up the link", async () => {
      const id = await makePage();
      const { token } = await startUpload(id);
      expect((await send(token, "<svg xmlns='http://www.w3.org/2000/svg'/>")).status).toBe(415);
      expect((await send(token, null)).status).toBe(400);
      const tooBig = Buffer.concat([Buffer.from(PNG), Buffer.alloc(MAX_IMAGE_BYTES)]);
      expect((await send(token, tooBig)).status).toBe(413);
      expect(db.uploads.size).toBe(1);
      expect((await send(token, PNG)).status).toBe(201);
    });

    test("an expired, unknown or malformed link is refused and touches no page", async () => {
      const id = await makePage();
      const { token } = await startUpload(id);
      for (const upload of db.uploads.values()) upload.expired = true;
      expect((await send(token, PNG)).status).toBe(404);
      expect((await send("A".repeat(43), PNG)).status).toBe(404);
      const before = db.queries.length;
      expect((await send("short", PNG)).status).toBe(404);
      expect(db.queries.length).toBe(before);
      expect(db.images).toHaveLength(0);
    });

    test("a link for a page that was deleted after it was made says so", async () => {
      const id = await makePage();
      const { token } = await startUpload(id);
      await tool("delete_page", { id });
      expect((await send(token, PNG)).status).toBe(404);
    });

    test("start_image_upload refuses a missing page and makes no link", async () => {
      const { reply } = await startUpload(ID);
      expect(reply.isError).toBe(true);
      expect(db.uploads.size).toBe(0);
    });
  });
});
