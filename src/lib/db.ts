import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { JSONContent } from "@tiptap/core";
import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { after } from "next/server";
import type { ImageType } from "./images";
import { sanitisePatch } from "./clean-patch";
import { snippetAround } from "./snippet";
import type { McpBase, NoteNode, NotePage, NotePatch, SearchHit, TrashItem } from "./types";

let client: NeonQueryFunction<false, false> | null = null;

export function sql() {
  if (!client) {
    const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    client = neon(url);
  }
  return client;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const TRASH_DAYS = 30;

export function isPageId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

type Row = Record<string, unknown>;

const iso = (value: unknown) => new Date(value as string).toISOString();

function toNode(row: Row): NoteNode {
  return {
    id: row.id as string,
    parentId: (row.parent_id as string | null) ?? null,
    title: (row.title as string) ?? "",
    icon: (row.icon as string | null) ?? null,
    position: Number(row.position),
  };
}

const TREE_TAG = "notes-tree";

function invalidateTree() {
  revalidateTag(TREE_TAG);
}

function invalidateAfterResponse() {
  try {
    after(invalidateTree);
  } catch {
    invalidateTree();
  }
}

async function loadTree(): Promise<NoteNode[]> {
  const rows = await sql()`
    select id, parent_id, title, icon, position
    from notes_pages
    where deleted_at is null
    order by position, created_at`;
  return rows.map(toNode);
}

export const getTree = unstable_cache(loadTree, ["notes-tree"], { tags: [TREE_TAG], revalidate: 300 });

export async function getFirstRootPageId(): Promise<string | null> {
  const first = (await getTree()).find((node) => node.parentId === null);
  return first?.id ?? null;
}

export const getPage = cache(async (id: string): Promise<NotePage | null> => loadPage(id));

export async function loadPage(id: string): Promise<NotePage | null> {
  if (!isPageId(id)) return null;
  const rows = await sql()`
    select id, parent_id, title, icon, position, content, updated_at, mcp_editor, mcp_edited_at, mcp_base
    from notes_pages where id = ${id} and deleted_at is null`;
  const row = rows[0];
  if (!row) return null;
  return {
    ...toNode(row),
    content: (row.content as JSONContent | null) ?? null,
    updatedAt: iso(row.updated_at),
    mcpEdit: row.mcp_edited_at
      ? {
          client: (row.mcp_editor as string | null) ?? null,
          at: iso(row.mcp_edited_at),
          base: (row.mcp_base as McpBase | null) ?? null,
        }
      : null,
  };
}

export async function pageHead(id: string): Promise<NoteNode | null> {
  if (!isPageId(id)) return null;
  const rows = await sql()`
    select id, parent_id, title, icon, position
    from notes_pages where id = ${id} and deleted_at is null`;
  return rows[0] ? toNode(rows[0]) : null;
}

export type Writer = "owner" | { mcpClient: string | null };

export class PageNotFoundError extends Error {}

export async function createPage(parentId: string | null): Promise<NoteNode> {
  const rows = await sql()`
    insert into notes_pages (parent_id, position)
    select
      ${parentId}::uuid,
      (select coalesce(max(position), 0) + 1 from notes_pages
       where parent_id is not distinct from ${parentId}::uuid and deleted_at is null)
    where ${parentId}::uuid is null
       or exists (select 1 from notes_pages where id = ${parentId}::uuid and deleted_at is null)
    returning id, parent_id, title, icon, position`;
  if (!rows[0]) throw new PageNotFoundError("The parent page doesn't exist or is in the trash");
  invalidateTree();
  return toNode(rows[0]);
}

export type UpdateResult =
  | { status: "saved"; updatedAt: string }
  | { status: "conflict" }
  | { status: "missing" };

export async function updatePage(
  id: string,
  patch: NotePatch,
  writer: Writer,
  expectedUpdatedAt: string | null = null
): Promise<UpdateResult> {
  patch = sanitisePatch(patch);
  const mcp = writer === "owner" ? null : writer;
  const hasTitle = patch.title !== undefined;
  const hasIcon = patch.icon !== undefined;
  const hasContent = patch.content !== undefined;
  if (!hasTitle && !hasIcon && !hasContent) {
    const rows = await sql()`select updated_at from notes_pages where id = ${id} and deleted_at is null`;
    if (!rows[0]) return { status: "missing" };
    return { status: "saved", updatedAt: iso(rows[0].updated_at) };
  }
  const rows = await sql()`
    update notes_pages set
      title = case when ${hasTitle}::boolean then ${patch.title ?? ""}::text else title end,
      icon = case when ${hasIcon}::boolean then ${patch.icon ?? null}::text else icon end,
      content = case when ${hasContent}::boolean
        then ${hasContent ? JSON.stringify(patch.content) : null}::jsonb else content end,
      mcp_editor = ${mcp?.mcpClient ?? null}::text,
      mcp_edited_at = case when ${mcp !== null}::boolean then now() else null end,
      mcp_base = case when ${mcp !== null}::boolean
        then coalesce(mcp_base, jsonb_build_object('title', title, 'icon', icon, 'content', content))
        else null end,
      updated_at = now()
    where id = ${id}
      and deleted_at is null
      and (${expectedUpdatedAt}::timestamptz is null
           or date_trunc('milliseconds', updated_at) = ${expectedUpdatedAt}::timestamptz)
    returning updated_at`;
  if (rows[0]) {
    if (hasTitle || hasIcon) {
      if (mcp) invalidateTree();
      else invalidateAfterResponse();
    }
    return { status: "saved", updatedAt: iso(rows[0].updated_at) };
  }
  const exists = await sql()`select 1 from notes_pages where id = ${id} and deleted_at is null`;
  return exists[0] ? { status: "conflict" } : { status: "missing" };
}

export async function markReviewed(id: string): Promise<void> {
  if (!isPageId(id)) return;
  await sql()`update notes_pages set mcp_base = null where id = ${id} and mcp_base is not null`;
}

export async function searchPages(query: string, limit = 20): Promise<SearchHit[]> {
  const pattern = `%${query.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await sql()`
    select id, parent_id, title, icon, position,
      (select t #>> '{}' from jsonb_path_query(p.content, 'strict $.**.text') t
       where t #>> '{}' ilike ${pattern} limit 1) as hit_text
    from notes_pages p
    where p.deleted_at is null
      and (p.title ilike ${pattern}
           or exists (
             select 1 from jsonb_path_query(p.content, 'strict $.**.text') t
             where t #>> '{}' ilike ${pattern}
           ))
    order by p.updated_at desc
    limit ${limit}`;
  return rows.map((row) => ({
    ...toNode(row),
    snippet: typeof row.hit_text === "string" ? snippetAround(row.hit_text, query) : null,
  }));
}

export class MoveError extends Error {}

async function moveUpdate(id: string, parentId: string | null, position: number | undefined, guarded: boolean) {
  return sql()`
    update notes_pages set
      parent_id = ${parentId}::uuid,
      position = coalesce(
        ${position ?? null}::double precision,
        (select coalesce(max(position), 0) + 1 from notes_pages
         where parent_id is not distinct from ${parentId}::uuid and id <> ${id} and deleted_at is null)
      ),
      updated_at = now()
    where id = ${id} and deleted_at is null and ${parentId}::uuid is distinct from ${id}::uuid
      and (
        not ${guarded}::boolean
        or ${parentId}::uuid is null
        or (
          exists (select 1 from notes_pages where id = ${parentId}::uuid and deleted_at is null)
          and not exists (
            with recursive descendants as (
              select id from notes_pages where parent_id = ${id}
              union
              select p.id from notes_pages p join descendants d on p.parent_id = d.id
            )
            select 1 from descendants where id = ${parentId}::uuid
          )
        )
      )
    returning id`;
}

export async function movePage(id: string, parentId: string | null, position?: number): Promise<void> {
  id = id.toLowerCase();
  if (parentId) parentId = parentId.toLowerCase();
  if (parentId === id) throw new MoveError("A page can't be moved inside itself");
  if (position !== undefined && !Number.isFinite(position)) throw new MoveError("Invalid position");
  let rows = await moveUpdate(id, parentId, position, true);
  if (!rows[0]) {
    if (parentId) {
      const checks = await sql()`
        with recursive descendants as (
          select id from notes_pages where parent_id = ${id}
          union
          select p.id from notes_pages p join descendants d on p.parent_id = d.id
        )
        select
          exists (select 1 from descendants where id = ${parentId}) as cycle,
          exists (select 1 from notes_pages where id = ${parentId} and deleted_at is null) as live`;
      if (!checks[0]?.live) throw new MoveError("The target page doesn't exist or is in the trash");
      if (checks[0]?.cycle) throw new MoveError("A page can't be moved inside its own sub-page");
      rows = await moveUpdate(id, parentId, position, false);
    }
    if (!rows[0]) throw new MoveError("That page doesn't exist or is in the trash");
  }
  invalidateTree();
}

export async function trashPage(id: string): Promise<number> {
  const rows = await sql()`
    with recursive subtree as (
      select id from notes_pages where id = ${id} and deleted_at is null
      union
      select p.id from notes_pages p join subtree s on p.parent_id = s.id where p.deleted_at is null
    )
    update notes_pages set deleted_at = now()
    where id in (select id from subtree)
    returning id`;
  if (rows.length) invalidateTree();
  return rows.length;
}

export async function restorePage(id: string): Promise<NoteNode | null> {
  const rows = await sql()`
    with recursive target as (
      select id, deleted_at from notes_pages where id = ${id} and deleted_at is not null
    ),
    subtree as (
      select id, deleted_at from target
      union
      select p.id, p.deleted_at from notes_pages p join subtree s
        on p.parent_id = s.id and p.deleted_at = s.deleted_at
    )
    update notes_pages set deleted_at = null
    where id in (select id from subtree)
    returning id`;
  if (!rows.length) return null;
  invalidateTree();

  const placed = await sql()`
    update notes_pages p set
      parent_id = null,
      position = (select coalesce(max(position), 0) + 1 from notes_pages
                  where parent_id is null and deleted_at is null)
    where p.id = ${id}
      and p.parent_id is not null
      and not exists (select 1 from notes_pages par where par.id = p.parent_id and par.deleted_at is null)
    returning id, parent_id, title, icon, position`;
  if (placed[0]) return toNode(placed[0]);
  const row = await sql()`select id, parent_id, title, icon, position from notes_pages where id = ${id}`;
  return row[0] ? toNode(row[0]) : null;
}

export async function purgeOldTrash(): Promise<void> {
  await sql()`
    delete from notes_pages
    where deleted_at < now() - make_interval(days => ${TRASH_DAYS})`;
  await purgeOrphanImages();
}

export async function saveImage(mime: ImageType, bytes: Uint8Array): Promise<string> {
  const data = Buffer.from(bytes).toString("base64");
  const rows = await sql()`
    insert into notes_images (mime, data, byte_size) values (${mime}, ${data}, ${bytes.byteLength})
    returning id`;
  return rows[0].id as string;
}

export async function loadImage(id: string): Promise<{ mime: ImageType; bytes: Buffer } | null> {
  if (!isPageId(id)) return null;
  const rows = await sql()`select mime, data from notes_images where id = ${id}`;
  const row = rows[0];
  return row ? { mime: row.mime as ImageType, bytes: Buffer.from(row.data as string, "base64") } : null;
}

export const UPLOAD_LINK_MINUTES = 10;

export async function saveImageUpload(tokenHash: string, pageId: string, alt: string, mcpClient: string | null): Promise<void> {
  await sql()`delete from notes_image_uploads where expires_at < now()`;
  await sql()`
    insert into notes_image_uploads (token_hash, page_id, alt, mcp_client, expires_at)
    values (${tokenHash}, ${pageId}, ${alt}, ${mcpClient}, now() + make_interval(mins => ${UPLOAD_LINK_MINUTES}))`;
}

export async function claimImageUpload(
  tokenHash: string
): Promise<{ pageId: string; alt: string; writer: Writer } | null> {
  const rows = await sql()`
    delete from notes_image_uploads where token_hash = ${tokenHash} and expires_at > now()
    returning page_id, alt, mcp_client`;
  const row = rows[0];
  if (!row) return null;
  return {
    pageId: row.page_id as string,
    alt: row.alt as string,
    writer: { mcpClient: (row.mcp_client as string | null) ?? null },
  };
}

export async function purgeOrphanImages(): Promise<void> {
  await sql()`
    delete from notes_images i
    where i.created_at < now() - interval '1 day'
      and not exists (
        select 1
        from (
          select distinct (m)[1] as run
          from notes_pages p, regexp_matches(p.content::text, '([0-9a-f-]{36,})', 'g') m
        ) r
        where strpos(r.run, i.id::text) > 0
      )`;
}

export async function listTrash(): Promise<TrashItem[]> {
  await purgeOldTrash();
  const rows = await sql()`
    with recursive roots as (
      select p.id, p.parent_id, p.title, p.icon, p.deleted_at
      from notes_pages p
      left join notes_pages par on par.id = p.parent_id
      where p.deleted_at is not null
        and (par.id is null or par.deleted_at is distinct from p.deleted_at)
    ),
    sub as (
      select r.id as root_id, r.id, r.deleted_at from roots r
      union
      select s.root_id, c.id, c.deleted_at from notes_pages c
        join sub s on c.parent_id = s.id and c.deleted_at = s.deleted_at
    )
    select
      r.id, r.title, r.icon, r.deleted_at,
      case when par.deleted_at is null then par.title end as parent_title,
      (select count(*) - 1 from sub where sub.root_id = r.id) as sub_count
    from roots r
    left join notes_pages par on par.id = r.parent_id
    order by r.deleted_at desc`;
  return rows.map((row) => ({
    id: row.id as string,
    title: (row.title as string) ?? "",
    icon: (row.icon as string | null) ?? null,
    deletedAt: iso(row.deleted_at),
    parentTitle: (row.parent_title as string | null) ?? null,
    subPageCount: Number(row.sub_count),
  }));
}

export async function deleteForever(id: string): Promise<boolean> {
  const rows = await sql()`delete from notes_pages where id = ${id} and deleted_at is not null returning id`;
  return rows.length > 0;
}

export async function emptyTrash(): Promise<number> {
  const rows = await sql()`delete from notes_pages where deleted_at is not null returning id`;
  return rows.length;
}
