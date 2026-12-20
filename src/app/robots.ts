import type { MetadataRoute } from "next";

// Every response already carries X-Robots-Tag: noindex, nofollow. This file asks crawlers not to fetch pages at
// all. Without it /robots.txt fell through to /[id], ran a function and redirected to /login, and crawlers read
// that as "allow everything", so AI crawlers fetched /demo and its scripts thousands of times an hour.
// MCP clients and OAuth discovery do not read robots.txt, so this does not affect them.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
