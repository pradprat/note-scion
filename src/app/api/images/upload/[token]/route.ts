import { NextResponse, type NextRequest } from "next/server";
import { addImageToPage, APPEND_ATTEMPTS } from "@/lib/add-image";
import { claimImageUpload } from "@/lib/db";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, sniffImageType } from "@/lib/images";
import { hashToken } from "@/lib/oauth";

// POST /api/images/upload/<token> — adds a picture to a page through a one-time link from the
// MCP tool start_image_upload. The body is the file itself (curl --data-binary @file). No
// session or bearer token: the link is the permission, and it works once, for one page.

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** What randomToken() makes: 32 random bytes as base64url. Anything else can't be a link. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const HOW = "Send the file's bytes as the body: curl --data-binary @<path-to-file> <link>";

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN.test(token)) return fail("That upload link isn't valid. Ask start_image_upload for a new one.", 404);

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_IMAGE_BYTES) return fail(`That image is too large (the most is ${MAX_IMAGE_BYTES / 1_000_000} MB).`, 413);

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.byteLength) return fail(`No image in the request. ${HOW}`, 400);
  if (bytes.byteLength > MAX_IMAGE_BYTES) return fail(`That image is too large (the most is ${MAX_IMAGE_BYTES / 1_000_000} MB).`, 413);

  // Checked before the link is used up, so a wrong file can be fixed and sent again.
  const type = sniffImageType(bytes);
  if (!type) {
    const kinds = IMAGE_TYPES.map((t) => t.slice(6).toUpperCase()).join(", ");
    return fail(`Only ${kinds} images can be added. ${HOW}`, 415);
  }

  const upload = await claimImageUpload(hashToken(token));
  if (!upload) return fail("That upload link has expired or was already used. Ask start_image_upload for a new one.", 404);

  const result = await addImageToPage(upload.pageId, type, bytes, upload.alt, upload.writer);
  if (result.status === "missing") return fail("The page this link was made for is gone.", 404);
  if (result.status === "busy") {
    return fail(
      `The picture was kept, but the page was changed by someone else ${APPEND_ATTEMPTS} times in a row, so it isn't on the page. Ask start_image_upload for a new link and send it again.`,
      409
    );
  }
  return NextResponse.json(
    { added: `![${result.alt}](${result.src})`, page: result.title, pageId: upload.pageId },
    { status: 201 }
  );
}
