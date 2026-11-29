import { getPage, loadPage, saveImage, updatePage, type Writer } from "./db";
import { imageUrl, type ImageType } from "./images";
import { appendContent } from "./markdown";

/** Tries an append makes in all when the page keeps changing under it (the first one included). */
export const APPEND_ATTEMPTS = 3;

export type AddImageResult =
  | { status: "added"; title: string; alt: string; src: string }
  | { status: "missing" }
  | { status: "busy" };

/**
 * Keeps a picture and adds it as its own block at the end of a page, for the MCP tool
 * add_image and for upload links. The caller has already checked the type and size.
 * Appends the way update_page does: only onto the version it read, again if the page
 * moved on. "busy" means the picture was kept but the page kept changing, so it isn't on it.
 */
export async function addImageToPage(
  pageId: string,
  type: ImageType,
  bytes: Uint8Array,
  alt: string,
  writer: Writer
): Promise<AddImageResult> {
  if (!(await getPage(pageId))) return { status: "missing" };
  const src = imageUrl(await saveImage(type, bytes));
  const block = { type: "noteImage", attrs: { src, alt: alt.trim() || "Image" } };
  for (let attempt = 1; attempt <= APPEND_ATTEMPTS; attempt++) {
    const page = await loadPage(pageId);
    if (!page) return { status: "missing" };
    const content = appendContent(page.content, { type: "doc", content: [block] });
    const result = await updatePage(pageId, { content }, writer, page.updatedAt);
    if (result.status === "conflict") continue;
    if (result.status === "missing") return { status: "missing" };
    return { status: "added", title: page.title || "Untitled", alt: block.attrs.alt, src };
  }
  return { status: "busy" };
}
