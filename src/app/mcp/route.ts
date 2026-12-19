import { json, MCP_PATH, preflight } from "@/lib/oauth";

export const dynamic = "force-dynamic";

const notFound = () =>
  json(
    {
      error: "not_found",
      error_description: `The MCP endpoint is at ${MCP_PATH}`,
    },
    404
  );

export const GET = notFound;
export const POST = notFound;
export const DELETE = notFound;
export const OPTIONS = preflight;
