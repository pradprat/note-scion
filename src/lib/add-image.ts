import { getPage, loadPage, saveImage, updatePage, type Writer } from "./db";
import { imageUrl, type ImageType } from "./images";
import { appendContent } from "./markdown";

export const APPEND_ATTEMPTS = 3;

export type AddImageResult =
  | { status: "added"; title: string; alt: string; src: string }
  | { status: "missing" }
  | { status: "busy" };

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
