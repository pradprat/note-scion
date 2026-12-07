import { mock } from "bun:test";

const FAKE_URL = "postgres://test:test@db.invalid/test";

export interface FakeRow {
  id: string;
  parent_id: string | null;
  title: string;
  icon: string | null;
  content: unknown;
  position: number;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  mcp_editor: string | null;
  mcp_edited_at: Date | null;
  mcp_base: unknown;
}

export interface FakeImage {
  id: string;
  mime: string;
  data: string;
  byte_size: number;
  old: boolean;
}

export interface FakeUpload {
  page_id: string;
  alt: string;
  mcp_client: string | null;
  expired: boolean;
}

export interface FakeDb {
  pages: FakeRow[];
  images: FakeImage[];
  uploads: Map<string, FakeUpload>;
  accessTokens: Map<string, { resource: string | null; clientName: string | null }>;
  queries: string[];
  revalidated: string[];
  afterQueue: (() => unknown)[] | null;
  beforeStatement: ((statement: string) => void | Promise<void>) | null;
  page(id: string): FakeRow | undefined;
  reset(): void;
}

type Params = unknown[];

const uuidKey = (value: unknown) => (typeof value === "string" ? value.toLowerCase().replace(/[{}-]/g, "") : value);

let installed: FakeDb | null = null;

export function installFakeDb(): FakeDb {
  return (installed ??= createFakeDb());
}

function createFakeDb(): FakeDb {
  process.env.DATABASE_URL = FAKE_URL;
  delete process.env.POSTGRES_URL;

  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++tick));

  const db: FakeDb = {
    pages: [],
    images: [],
    uploads: new Map(),
    accessTokens: new Map(),
    queries: [],
    revalidated: [],
    afterQueue: null,
    beforeStatement: null,
    page: (id) => db.pages.find((row) => row.id === id),
    reset() {
      db.beforeStatement = null;
      db.pages.length = 0;
      db.images.length = 0;
      db.uploads.clear();
      db.accessTokens.clear();
      db.queries.length = 0;
      db.revalidated.length = 0;
      db.afterQueue = null;
      tick = 0;
    },
  };

  const live = (row: FakeRow) => row.deleted_at === null;
  const liveById = (id: unknown) => db.pages.find((row) => row.id === id && live(row));
  const maxPosition = (parentId: string | null, except?: unknown) =>
    db.pages
      .filter((row) => row.parent_id === parentId && live(row) && row.id !== except)
      .reduce((max, row) => Math.max(max, row.position), 0);
  const node = (row: FakeRow) => ({
    id: row.id,
    parent_id: row.parent_id,
    title: row.title,
    icon: row.icon,
    position: row.position,
  });
  const subtree = (rootId: string, include: (row: FakeRow) => boolean) => {
    const ids = new Set<string>();
    const walk = (id: string) => {
      ids.add(id);
      for (const child of db.pages) if (child.parent_id === id && include(child) && !ids.has(child.id)) walk(child.id);
    };
    walk(rootId);
    return ids;
  };

  const likeToRegExp = (pattern: string) => {
    let source = "";
    for (let i = 0; i < pattern.length; i++) {
      const c = pattern[i];
      if (c === "\\") source += (pattern[++i] ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      else if (c === "%") source += "[\\s\\S]*";
      else if (c === "_") source += "[\\s\\S]";
      else source += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
    return new RegExp(`^${source}$`, "i");
  };
  const textsIn = (value: unknown, out: string[] = []): string[] => {
    if (Array.isArray(value)) for (const item of value) textsIn(item, out);
    else if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (key === "text" && typeof item === "string") out.push(item);
        else textsIn(item, out);
      }
    }
    return out;
  };

  const statements: [RegExp, (p: Params) => unknown[]][] = [
    [
      /^select id, parent_id, title, icon, position, \(select t #>> '\{\}' from jsonb_path_query\(p\.content, 'strict \$\.\*\*\.text'\) t where t #>> '\{\}' ilike \$1 limit 1\) as hit_text from notes_pages p where p\.deleted_at is null and \(p\.title ilike \$2 or exists \( select 1 from jsonb_path_query\(p\.content, 'strict \$\.\*\*\.text'\) t where t #>> '\{\}' ilike \$3 \)\) order by p\.updated_at desc limit \$4$/,
      ([pattern, , , limit]) => {
        const like = likeToRegExp(pattern as string);
        return db.pages
          .filter(live)
          .map((row) => ({ row, hit: textsIn(row.content).find((t) => like.test(t)) }))
          .filter(({ row, hit }) => like.test(row.title) || hit !== undefined)
          .sort((a, b) => b.row.updated_at.getTime() - a.row.updated_at.getTime())
          .slice(0, limit as number)
          .map(({ row, hit }) => ({ ...node(row), hit_text: hit ?? null }));
      },
    ],
    [
      /^select id, parent_id, title, icon, position from notes_pages where deleted_at is null order by position, created_at$/,
      () =>
        db.pages
          .filter(live)
          .sort((a, b) => a.position - b.position || a.created_at.getTime() - b.created_at.getTime())
          .map(node),
    ],
    [
      /^select id, parent_id, title, icon, position, content, updated_at, mcp_editor, mcp_edited_at, mcp_base from notes_pages where id = \$1 and deleted_at is null$/,
      ([id]) => {
        const row = liveById(id);
        return row
          ? [
              {
                ...node(row),
                content: row.content,
                updated_at: row.updated_at,
                mcp_editor: row.mcp_editor,
                mcp_edited_at: row.mcp_edited_at,
                mcp_base: row.mcp_base,
              },
            ]
          : [];
      },
    ],
    [
      /^select id, parent_id, title, icon, position from notes_pages where id = \$1 and deleted_at is null$/,
      ([id]) => {
        const row = liveById(id);
        return row ? [node(row)] : [];
      },
    ],
    [
      /^insert into notes_pages \(parent_id, position\) select/,
      ([parentId]) => {
        const parent = (parentId as string | null) ?? null;
        if (parent !== null && !liveById(parent)) return [];
        const stamp = now();
        const row: FakeRow = {
          id: crypto.randomUUID(),
          parent_id: parent,
          title: "",
          icon: null,
          content: null,
          position: maxPosition(parent) + 1,
          created_at: stamp,
          updated_at: stamp,
          deleted_at: null,
          mcp_editor: null,
          mcp_edited_at: null,
          mcp_base: null,
        };
        db.pages.push(row);
        return [node(row)];
      },
    ],
    [
      /^select updated_at from notes_pages where id = \$1 and deleted_at is null$/,
      ([id]) => {
        const row = liveById(id);
        return row ? [{ updated_at: row.updated_at }] : [];
      },
    ],
    [/^select 1 from notes_pages where id = \$1 and deleted_at is null$/, ([id]) => (liveById(id) ? [{ "?column?": 1 }] : [])],
    [
      /^update notes_pages set title = case when \$1::boolean .* returning updated_at$/,
      ([hasTitle, title, hasIcon, icon, hasContent, contentJson, client, isMcp, , id, expected]) => {
        const row = liveById(id);
        if (!row) return [];
        if (expected !== null && row.updated_at.getTime() !== new Date(expected as string).getTime()) return [];
        row.mcp_base = isMcp ? (row.mcp_base ?? { title: row.title, icon: row.icon, content: row.content }) : null;
        if (hasTitle) row.title = title as string;
        if (hasIcon) row.icon = icon as string | null;
        if (hasContent) row.content = JSON.parse(contentJson as string);
        row.mcp_editor = (client as string | null) ?? null;
        row.mcp_edited_at = isMcp ? now() : null;
        row.updated_at = now();
        return [{ updated_at: row.updated_at }];
      },
    ],
    [
      /^update notes_pages set mcp_base = null where id = \$1 and mcp_base is not null$/,
      ([id]) => {
        const row = liveById(id);
        if (row) row.mcp_base = null;
        return [];
      },
    ],
    [
      /^with recursive descendants as/,
      ([id, parentId]) => {
        const below = subtree(id as string, () => true);
        below.delete(id as string);
        return [{ cycle: below.has(parentId as string), live: Boolean(liveById(parentId)) }];
      },
    ],
    [
      /^update notes_pages set parent_id = \$1::uuid, position = coalesce\(/,
      ([parentId, position, , , id, guardParent, guardId, guarded, , , , target]) => {
        const row = liveById(id);
        if (uuidKey(guardParent) === uuidKey(guardId)) return [];
        if (!row) return [];
        const parent = (parentId as string | null) ?? null;
        if (guarded && parent !== null) {
          const below = subtree(id as string, () => true);
          below.delete(id as string);
          if (!liveById(target) || below.has(target as string)) return [];
        }
        row.position = (position as number | null) ?? maxPosition(parent, id) + 1;
        row.parent_id = parent;
        row.updated_at = now();
        return [{ id: row.id }];
      },
    ],
    [
      /^with recursive subtree as \( select id from notes_pages where id = \$1 and deleted_at is null .* update notes_pages set deleted_at = now\(\)/,
      ([id]) => {
        if (!liveById(id)) return [];
        const stamp = now();
        const ids = subtree(id as string, live);
        return db.pages.filter((row) => ids.has(row.id)).map((row) => ((row.deleted_at = stamp), { id: row.id }));
      },
    ],
    [
      /^insert into notes_images \(mime, data, byte_size\) values \(\$1, \$2, \$3\) returning id$/,
      ([mime, data, size]) => {
        const row: FakeImage = { id: crypto.randomUUID(), mime: mime as string, data: data as string, byte_size: size as number, old: false };
        db.images.push(row);
        return [{ id: row.id }];
      },
    ],
    [
      /^select mime, data from notes_images where id = \$1$/,
      ([id]) => db.images.filter((row) => row.id === id).map(({ mime, data }) => ({ mime, data })),
    ],
    [
      /^delete from notes_images i where i\.created_at < now\(\) - interval '1 day' and i\.id not in \( select \(m\)\[1\]::uuid from notes_pages p, regexp_matches\(p\.content::text, '\(\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{4\}-\[0-9a-f\]\{12\}\)', 'g'\) m \)$/,
      () => {
        const referenced = new Set<string>();
        for (const page of db.pages) {
          const text = page.content == null ? "" : JSON.stringify(page.content);
          for (const match of text.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g)) referenced.add(match[0]);
        }
        const kept = db.images.filter((row) => !row.old || referenced.has(row.id));
        db.images.length = 0;
        db.images.push(...kept);
        return [];
      },
    ],
    [
      /^delete from notes_image_uploads where expires_at < now\(\)$/,
      () => {
        for (const [hash, upload] of db.uploads) if (upload.expired) db.uploads.delete(hash);
        return [];
      },
    ],
    [
      /^insert into notes_image_uploads \(token_hash, page_id, alt, mcp_client, expires_at\) values \(\$1, \$2, \$3, \$4, now\(\) \+ make_interval\(mins => \$5\)\)$/,
      ([hash, pageId, alt, client]) => {
        if (db.uploads.has(hash as string)) throw new Error("duplicate token_hash");
        db.uploads.set(hash as string, { page_id: pageId as string, alt: alt as string, mcp_client: (client as string | null) ?? null, expired: false });
        return [];
      },
    ],
    [
      /^delete from notes_image_uploads where token_hash = \$1 and expires_at > now\(\) returning page_id, alt, mcp_client$/,
      ([hash]) => {
        const upload = db.uploads.get(hash as string);
        if (!upload || upload.expired) return [];
        db.uploads.delete(hash as string);
        return [{ page_id: upload.page_id, alt: upload.alt, mcp_client: upload.mcp_client }];
      },
    ],
    [/^delete from notes_pages where deleted_at < now\(\) - make_interval\(days => \$1\)$/, () => []],
    [
      /^select t\.resource, c\.client_name from oauth_tokens t/,
      ([hash]) => {
        const token = db.accessTokens.get(hash as string);
        return token ? [{ resource: token.resource, client_name: token.clientName }] : [];
      },
    ],
  ];

  async function fakeSql(strings: TemplateStringsArray, ...params: Params): Promise<unknown[]> {
    const text = strings.reduce((out, part, i) => out + (i ? `$${i}` : "") + part, "").replace(/\s+/g, " ").trim();
    db.queries.push(text);
    const hook = db.beforeStatement;
    if (hook) {
      db.beforeStatement = null;
      try {
        await hook(text);
      } finally {
        db.beforeStatement = hook;
      }
    }
    const match = statements.find(([pattern]) => pattern.test(text));
    if (!match) throw new Error(`fake sql: no handler for this statement. Add one to tests/support/fake-db.mts:\n${text}`);
    return match[1](params);
  }

  mock.module("@neondatabase/serverless", () => ({
    neon: (url: string) => {
      if (url !== FAKE_URL) throw new Error("tests must only ever use the fake database");
      return fakeSql;
    },
  }));

  mock.module("next/cache", () => ({
    unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
    revalidateTag: (tag: string) => {
      db.revalidated.push(tag);
    },
  }));

  const realServer = require("next/server");
  mock.module("next/server", () => ({
    ...realServer,
    after: (callback: () => unknown) => {
      if (!db.afterQueue) throw new Error("after was called outside a request scope");
      db.afterQueue.push(callback);
    },
  }));

  return db;
}
