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

export interface FakeOAuthClient {
  client_id: string;
  client_secret_hash: string | null;
  client_name: string | null;
  redirect_uris: string[];
  token_endpoint_auth_method: string;
  created_at: Date;
  authorized_at: Date | null;
}

export interface FakeOAuthCode {
  code_hash: string;
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  scope: string;
  resource: string | null;
  expires_at: Date;
}

export interface FakeOAuthToken {
  token_hash: string;
  kind: "access" | "refresh";
  family_id: string;
  client_id: string;
  scope: string;
  resource: string | null;
  revoked: boolean;
  expires_at: Date;
  created_at: Date;
}

export interface FakeDb {
  pages: FakeRow[];
  images: FakeImage[];
  uploads: Map<string, FakeUpload>;
  accessTokens: Map<string, { resource: string | null; clientName: string | null }>;
  oauthClients: FakeOAuthClient[];
  oauthCodes: Map<string, FakeOAuthCode>;
  oauthTokens: Map<string, FakeOAuthToken>;
  nowMs: number | null;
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
    oauthClients: [],
    oauthCodes: new Map(),
    oauthTokens: new Map(),
    nowMs: null,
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
      db.oauthClients.length = 0;
      db.oauthCodes.clear();
      db.oauthTokens.clear();
      db.nowMs = null;
      db.queries.length = 0;
      db.revalidated.length = 0;
      db.afterQueue = null;
      tick = 0;
    },
  };

  const currentMs = () => db.nowMs ?? Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const HOUR_MS = 60 * 60 * 1000;
  const hasAnyToken = (clientId: string) => {
    for (const token of db.oauthTokens.values()) if (token.client_id === clientId) return true;
    return false;
  };
  const hasLiveCode = (clientId: string, at: number) => {
    for (const code of db.oauthCodes.values()) {
      if (code.client_id === clientId && code.expires_at.getTime() > at) return true;
    }
    return false;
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
      /^with t as materialized \(select content::text as s from notes_pages\) delete from notes_images i where i\.created_at < now\(\) - interval '1 day' and not exists \(select 1 from t where strpos\(t\.s, i\.id::text\) > 0\)$/,
      () => {
        const texts = db.pages.map((page) => (page.content == null ? "" : JSON.stringify(page.content)));
        const kept = db.images.filter((row) => !row.old || texts.some((text) => text.includes(row.id)));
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
        const direct = db.accessTokens.get(hash as string);
        if (direct) return [{ resource: direct.resource, client_name: direct.clientName }];
        const token = db.oauthTokens.get(hash as string);
        if (!token || token.kind !== "access" || token.revoked || token.expires_at.getTime() <= currentMs()) return [];
        const client = db.oauthClients.find((c) => c.client_id === token.client_id);
        return client ? [{ resource: token.resource, client_name: client.client_name }] : [];
      },
    ],
    [
      /^delete from oauth_clients c where c\.authorized_at is null and c\.created_at < now\(\) - interval '1 day' and not exists \(select 1 from oauth_tokens t where t\.client_id = c\.client_id\) and not exists \(select 1 from oauth_codes k where k\.client_id = c\.client_id and k\.expires_at > now\(\)\)$/,
      () => {
        const at = currentMs();
        const kept = db.oauthClients.filter(
          (c) =>
            c.authorized_at !== null ||
            c.created_at.getTime() >= at - DAY_MS ||
            hasAnyToken(c.client_id) ||
            hasLiveCode(c.client_id, at)
        );
        db.oauthClients.length = 0;
        db.oauthClients.push(...kept);
        return [];
      },
    ],
    [
      /^select \* from oauth_clients c where c\.client_id = \$1 and \( c\.authorized_at is not null or c\.created_at >= now\(\) - interval '1 day' or exists \(select 1 from oauth_tokens t where t\.client_id = c\.client_id\) or exists \(select 1 from oauth_codes k where k\.client_id = c\.client_id and k\.expires_at > now\(\)\) \)$/,
      ([clientId]) => {
        const at = currentMs();
        const c = db.oauthClients.find(
          (row) =>
            row.client_id === clientId &&
            (row.authorized_at !== null ||
              row.created_at.getTime() >= at - DAY_MS ||
              hasAnyToken(row.client_id) ||
              hasLiveCode(row.client_id, at))
        );
        return c ? [{ ...c }] : [];
      },
    ],
    [
      /^select count\(\*\)::int as recent from oauth_clients where created_at > now\(\) - interval '1 hour'$/,
      () => {
        const cutoff = currentMs() - HOUR_MS;
        return [{ recent: db.oauthClients.filter((c) => c.created_at.getTime() > cutoff).length }];
      },
    ],
    [
      /^insert into oauth_clients \(client_id, client_secret_hash, client_name, redirect_uris, token_endpoint_auth_method\) values \(\$1, \$2, \$3, \$4, \$5\)$/,
      ([clientId, secretHash, clientName, redirectUris, authMethod]) => {
        db.oauthClients.push({
          client_id: clientId as string,
          client_secret_hash: (secretHash as string | null) ?? null,
          client_name: (clientName as string | null) ?? null,
          redirect_uris: [...(redirectUris as string[])],
          token_endpoint_auth_method: authMethod as string,
          created_at: new Date(currentMs()),
          authorized_at: null,
        });
        return [];
      },
    ],
    [
      /^delete from oauth_codes where expires_at < now\(\)$/,
      () => {
        const at = currentMs();
        for (const [hash, code] of db.oauthCodes) if (code.expires_at.getTime() < at) db.oauthCodes.delete(hash);
        return [];
      },
    ],
    [
      /^insert into oauth_codes \(code_hash, client_id, redirect_uri, code_challenge, scope, resource, expires_at\) values \(\$1, \$2, \$3, \$4, \$5, \$6, now\(\) \+ make_interval\(secs => \$7\)\)$/,
      ([codeHash, clientId, redirectUri, codeChallenge, scope, resource, ttl]) => {
        db.oauthCodes.set(codeHash as string, {
          code_hash: codeHash as string,
          client_id: clientId as string,
          redirect_uri: redirectUri as string,
          code_challenge: codeChallenge as string,
          scope: scope as string,
          resource: (resource as string | null) ?? null,
          expires_at: new Date(currentMs() + (ttl as number) * 1000),
        });
        return [];
      },
    ],
    [
      /^delete from oauth_codes where code_hash = \$1 returning client_id, redirect_uri, code_challenge, scope, resource, expires_at > now\(\) as live$/,
      ([codeHash]) => {
        const row = db.oauthCodes.get(codeHash as string);
        if (!row) return [];
        db.oauthCodes.delete(codeHash as string);
        return [
          {
            client_id: row.client_id,
            redirect_uri: row.redirect_uri,
            code_challenge: row.code_challenge,
            scope: row.scope,
            resource: row.resource,
            live: row.expires_at.getTime() > currentMs(),
          },
        ];
      },
    ],
    [
      /^update oauth_clients set authorized_at = now\(\) where client_id = \$1 and authorized_at is null$/,
      ([clientId]) => {
        const client = db.oauthClients.find((c) => c.client_id === clientId);
        if (client && client.authorized_at === null) client.authorized_at = new Date(currentMs());
        return [];
      },
    ],
    [
      /^delete from oauth_tokens where expires_at < now\(\) - interval '1 day'$/,
      () => {
        const cutoff = currentMs() - DAY_MS;
        for (const [hash, token] of db.oauthTokens) if (token.expires_at.getTime() < cutoff) db.oauthTokens.delete(hash);
        return [];
      },
    ],
    [
      /^insert into oauth_tokens \(token_hash, kind, family_id, client_id, scope, resource, expires_at\) values/,
      ([accessHash, family1, clientId1, scope1, resource1, accessTtl, refreshHash, family2, clientId2, scope2, resource2, refreshTtl]) => {
        const at = currentMs();
        db.oauthTokens.set(accessHash as string, {
          token_hash: accessHash as string,
          kind: "access",
          family_id: family1 as string,
          client_id: clientId1 as string,
          scope: scope1 as string,
          resource: (resource1 as string | null) ?? null,
          revoked: false,
          expires_at: new Date(at + (accessTtl as number) * 1000),
          created_at: new Date(at),
        });
        db.oauthTokens.set(refreshHash as string, {
          token_hash: refreshHash as string,
          kind: "refresh",
          family_id: family2 as string,
          client_id: clientId2 as string,
          scope: scope2 as string,
          resource: (resource2 as string | null) ?? null,
          revoked: false,
          expires_at: new Date(at + (refreshTtl as number) * 1000),
          created_at: new Date(at),
        });
        return [];
      },
    ],
    [
      /^select c\.client_id, c\.client_name, c\.redirect_uris, c\.created_at from oauth_clients c where c\.authorized_at is null and c\.created_at >= now\(\) - interval '1 day' and not exists \(select 1 from oauth_tokens t where t\.client_id = c\.client_id\) order by c\.created_at desc$/,
      () => {
        const cutoff = currentMs() - DAY_MS;
        return db.oauthClients
          .filter((c) => c.authorized_at === null && c.created_at.getTime() >= cutoff && !hasAnyToken(c.client_id))
          .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
          .map((c) => ({
            client_id: c.client_id,
            client_name: c.client_name,
            redirect_uris: c.redirect_uris,
            created_at: c.created_at,
          }));
      },
    ],
    [
      /^delete from oauth_clients c where c\.client_id = \$1 and c\.authorized_at is null and not exists \(select 1 from oauth_tokens t where t\.client_id = c\.client_id\)$/,
      ([clientId]) => {
        const kept = db.oauthClients.filter(
          (c) => !(c.client_id === clientId && c.authorized_at === null && !hasAnyToken(c.client_id))
        );
        db.oauthClients.length = 0;
        db.oauthClients.push(...kept);
        return [];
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
