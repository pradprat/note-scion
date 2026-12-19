import { createHash } from "node:crypto";
import { beforeEach, describe, expect, spyOn, test } from "bun:test";
import { NextRequest } from "next/server";
import { installFakeDb } from "./support/fake-db.mts";

const db = installFakeDb();

process.env.NOTES_SESSION_SECRET = "test-session-secret-0123456789abcdef";

const {
  exchangeCode,
  getClient,
  issueCode,
  listPendingClients,
  purgeStaleClients,
  redirectMatches,
  redirectUriEquals,
  registerClient,
  removePendingClient,
  validateAuthRequest,
} = await import("@/lib/oauth");
const { createSessionValue, SESSION_COOKIE } = await import("@/lib/session");
const { POST: registerRoute } = await import("@/app/oauth/register/route");
const { POST: decisionRoute } = await import("@/app/oauth/authorize/decision/route");
const { POST: tokenRoute } = await import("@/app/oauth/token/route");
const { POST: mcpRoute } = await import("@/app/api/mcp/route");
const wrongMcp = await import("@/app/mcp/route");
const wrongSse = await import("@/app/sse/route");
const { config: middlewareConfig } = await import("@/middleware");

const ISSUER = "http://notes.test";
const RESOURCE = `${ISSUER}/api/mcp`;
const DAY_MS = 24 * 60 * 60 * 1000;

function pkcePair(verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") {
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

beforeEach(() => {
  db.reset();
});

describe("loopback and exact redirect URI matching", () => {
  const hosts = ["localhost", "127.0.0.1", "[::1]"] as const;

  test("treats localhost, 127.0.0.1 and [::1] as equivalent for http loopback redirects", () => {
    for (const a of hosts) {
      for (const b of hosts) {
        expect(redirectMatches([`http://${a}:51262/callback`], `http://${b}:51262/callback`)).toBe(true);
        expect(redirectUriEquals(`http://${a}:51262/callback`, `http://${b}:51262/callback`)).toBe(true);
      }
    }
  });

  test("ignores port differences across any loopback host, including omitted ports", () => {
    expect(redirectMatches(["http://127.0.0.1:51262/callback"], "http://localhost:52873/callback")).toBe(true);
    expect(redirectMatches(["http://localhost/callback"], "http://127.0.0.1:51262/callback")).toBe(true);
    expect(redirectMatches(["http://[::1]:8080/callback"], "http://localhost/callback")).toBe(true);
    expect(redirectMatches(["http://127.0.0.1:8080/callback?mode=mcp"], "http://[::1]:9000/callback?mode=mcp")).toBe(
      true
    );
  });

  test("rejects path, query, scheme, fragment and credential mismatches on loopback", () => {
    const registered = ["http://127.0.0.1:51262/callback"];
    expect(redirectMatches(registered, "http://localhost:51262/other")).toBe(false);
    expect(redirectMatches(registered, "http://localhost:51262/callback/")).toBe(false);
    expect(redirectMatches(registered, "http://localhost:51262/callback?extra=1")).toBe(false);
    expect(redirectMatches(["http://127.0.0.1:51262/callback?a=1"], "http://localhost:51262/callback?a=2")).toBe(false);
    expect(redirectMatches(["http://127.0.0.1:51262/callback?a=1"], "http://localhost:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "https://127.0.0.1:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "https://localhost:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "orca://localhost:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "http://localhost:51262/callback#frag")).toBe(false);
    expect(redirectMatches(registered, "http://user@localhost:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "not-a-url")).toBe(false);
  });

  test("keeps https loopback matching exact (no port or host flexibility)", () => {
    const registered = ["https://localhost:51262/callback"];
    expect(redirectMatches(registered, "https://localhost:51262/callback")).toBe(true);
    expect(redirectMatches(registered, "https://localhost:52873/callback")).toBe(false);
    expect(redirectMatches(registered, "https://127.0.0.1:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "https://[::1]:51262/callback")).toBe(false);
    expect(redirectMatches(registered, "http://localhost:51262/callback")).toBe(false);
  });

  test("keeps non-loopback matching exact", () => {
    const registered = ["https://claude.ai/api/mcp/auth_callback", "orca://oauth/callback"];
    expect(redirectMatches(registered, "https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(redirectMatches(registered, "orca://oauth/callback")).toBe(true);
    expect(redirectMatches(registered, "https://claude.ai:443/api/mcp/auth_callback")).toBe(false);
    expect(redirectMatches(registered, "https://claude.ai/api/mcp/auth_callback?x=1")).toBe(false);
    expect(redirectMatches(registered, "https://evil.example/api/mcp/auth_callback")).toBe(false);
    expect(redirectMatches(["http://127.0.0.1:51262/callback"], "http://example.com:51262/callback")).toBe(false);
  });
});

describe("redirect mismatch diagnostics and logging", () => {
  test("returns sent and registered addresses and logs a server warning on mismatch", async () => {
    const { clientId } = await registerClient({
      redirectUris: ["https://claude.ai/api/mcp/auth_callback"],
      clientName: "Claude",
      authMethod: "none",
    });
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { challenge } = pkcePair();
      const result = await validateAuthRequest(
        {
          client_id: clientId,
          redirect_uri: "https://other.example/callback",
          response_type: "code",
          code_challenge: challenge,
          code_challenge_method: "S256",
          scope: "notes",
        },
        ISSUER,
        RESOURCE
      );
      expect(result.ok).toBe(false);
      if (result.ok) throw new Error("expected failure");
      expect(result.redirect).toBeNull();
      expect(result.redirectMismatch).toEqual({
        sent: "https://other.example/callback",
        registered: ["https://claude.ai/api/mcp/auth_callback"],
      });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain("redirect_uri mismatch");
      expect(warn.mock.calls[0][1]).toMatchObject({
        clientId,
        sent: "https://other.example/callback",
        registered: ["https://claude.ai/api/mcp/auth_callback"],
      });
    } finally {
      warn.mockRestore();
    }
  });

  test("reports sent as null when omitted for a client with multiple registered addresses", async () => {
    const { clientId } = await registerClient({
      redirectUris: ["https://a.example/cb", "https://b.example/cb"],
      clientName: "Multi",
      authMethod: "none",
    });
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    try {
      const result = await validateAuthRequest({ client_id: clientId }, ISSUER, RESOURCE);
      expect(result.ok).toBe(false);
      if (result.ok) throw new Error("expected failure");
      expect(result.redirectMismatch).toEqual({
        sent: null,
        registered: ["https://a.example/cb", "https://b.example/cb"],
      });
    } finally {
      warn.mockRestore();
    }
  });
});

describe("token exchange loopback redirect matching", () => {
  test("accepts cross-host loopback redirect_uri pairs in both directions", async () => {
    const { clientId } = await registerClient({
      redirectUris: ["http://127.0.0.1:51262/callback"],
      clientName: "Orca",
      authMethod: "none",
    });
    const client = (await getClient(clientId))!;
    const { verifier, challenge } = pkcePair();

    const code1 = await issueCode({
      clientId,
      redirectUri: "http://127.0.0.1:51262/callback",
      codeChallenge: challenge,
      scope: "notes",
      state: null,
      resource: RESOURCE,
    });
    const tok1 = await exchangeCode(
      client,
      new URLSearchParams({
        code: code1,
        code_verifier: verifier,
        redirect_uri: "http://localhost:51262/callback",
      }),
      RESOURCE
    );
    expect(tok1.access_token).toBeTruthy();

    const code2 = await issueCode({
      clientId,
      redirectUri: "http://localhost:52873/callback",
      codeChallenge: challenge,
      scope: "notes",
      state: null,
      resource: RESOURCE,
    });
    const tok2 = await exchangeCode(
      client,
      new URLSearchParams({
        code: code2,
        code_verifier: verifier,
        redirect_uri: "http://127.0.0.1:51262/callback",
      }),
      RESOURCE
    );
    expect(tok2.access_token).toBeTruthy();

    const code3 = await issueCode({
      clientId,
      redirectUri: "http://127.0.0.1:51262/callback",
      codeChallenge: challenge,
      scope: "notes",
      state: null,
      resource: RESOURCE,
    });
    const tok3 = await exchangeCode(
      client,
      new URLSearchParams({
        code: code3,
        code_verifier: verifier,
        redirect_uri: "http://[::1]:60000/callback",
      }),
      RESOURCE
    );
    expect(tok3.access_token).toBeTruthy();
  });

  test("still rejects mismatched path, scheme, non-loopback or https loopback on exchange", async () => {
    const { clientId } = await registerClient({
      redirectUris: ["http://127.0.0.1:51262/callback", "https://localhost:51262/callback"],
      clientName: "Orca",
      authMethod: "none",
    });
    const client = (await getClient(clientId))!;
    const { verifier, challenge } = pkcePair();
    const warn = spyOn(console, "warn").mockImplementation(() => {});

    try {
      const badCases: [string, string][] = [
        ["http://127.0.0.1:51262/callback", "http://localhost:51262/other"],
        ["http://127.0.0.1:51262/callback", "https://localhost:51262/callback"],
        ["http://127.0.0.1:51262/callback", "http://example.com:51262/callback"],
        ["https://localhost:51262/callback", "https://127.0.0.1:51262/callback"],
      ];
      for (const [issuedUri, sentUri] of badCases) {
        const code = await issueCode({
          clientId,
          redirectUri: issuedUri,
          codeChallenge: challenge,
          scope: "notes",
          state: null,
          resource: RESOURCE,
        });
        await expect(
          exchangeCode(
            client,
            new URLSearchParams({
              code,
              code_verifier: verifier,
              redirect_uri: sentUri,
            }),
            RESOURCE
          )
        ).rejects.toMatchObject({ code: "invalid_grant" });
      }
      expect(warn).toHaveBeenCalledTimes(badCases.length);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("Orca end-to-end OAuth and MCP flow", () => {
  test("register with 127.0.0.1, authorize with localhost, consent, exchange, and call a tool", async () => {
    const regRes = await registerRoute(
      new Request(`${ISSUER}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          client_name: "Orca",
          redirect_uris: ["http://127.0.0.1:51262/callback"],
          token_endpoint_auth_method: "none",
        }),
      })
    );
    expect(regRes.status).toBe(201);
    const { client_id: clientId } = (await regRes.json()) as { client_id: string };

    const { verifier, challenge } = pkcePair();
    const authParams = {
      client_id: clientId,
      redirect_uri: "http://localhost:52873/callback",
      response_type: "code",
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: "orca-state-1",
      scope: "notes",
      resource: RESOURCE,
    };

    const validation = await validateAuthRequest(authParams, ISSUER, RESOURCE);
    expect(validation.ok).toBe(true);

    const sessionCookie = await createSessionValue();
    const form = new URLSearchParams({ ...authParams, decision: "allow" });
    const decisionReq = new NextRequest(`${ISSUER}/oauth/authorize/decision`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: ISSUER,
        host: "notes.test",
        cookie: `${SESSION_COOKIE}=${sessionCookie}`,
      },
      body: form.toString(),
    });
    const decisionRes = await decisionRoute(decisionReq);
    expect(decisionRes.status).toBe(303);

    const callback = new URL(decisionRes.headers.get("location")!);
    expect(callback.origin).toBe("http://localhost:52873");
    expect(callback.pathname).toBe("/callback");
    expect(callback.searchParams.get("state")).toBe("orca-state-1");
    expect(callback.searchParams.get("iss")).toBe(ISSUER);
    const code = callback.searchParams.get("code")!;
    expect(code).toBeTruthy();

    const tokenRes = await tokenRoute(
      new Request(`${ISSUER}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: clientId,
          code,
          code_verifier: verifier,
          redirect_uri: "http://127.0.0.1:51262/callback",
          resource: RESOURCE,
        }).toString(),
      })
    );
    expect(tokenRes.status).toBe(200);
    const tokens = (await tokenRes.json()) as { access_token: string; refresh_token: string };
    expect(tokens.access_token).toBeTruthy();
    expect(tokens.refresh_token).toBeTruthy();

    const toolRes = await mcpRoute(
      new Request(RESOURCE, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          authorization: `Bearer ${tokens.access_token}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "create_page", arguments: { title: "From Orca" } },
        }),
      })
    );
    expect(toolRes.status).toBe(200);
    const toolBody = (await toolRes.json()) as { result: { content: { text: string }[]; isError?: boolean } };
    expect(toolBody.result.isError).toBeFalsy();
    expect(toolBody.result.content[0].text).toContain('Created "From Orca"');
    expect(db.pages[0]?.mcp_editor).toBe("Orca");
  });
});

describe("wrong MCP paths (/mcp and /sse)", () => {
  test("/mcp and /sse return 404 JSON pointing at /api/mcp with CORS, never a login redirect", async () => {
    for (const [path, route] of [
      ["/mcp", wrongMcp],
      ["/sse", wrongSse],
    ] as const) {
      for (const [method, handler] of [
        ["GET", route.GET],
        ["POST", route.POST],
        ["DELETE", route.DELETE],
      ] as const) {
        const res = handler(new Request(`${ISSUER}${path}`, { method }));
        expect(res.status).toBe(404);
        expect(res.headers.get("location")).toBeNull();
        expect(res.headers.get("access-control-allow-origin")).toBe("*");
        const body = (await res.json()) as { error: string; error_description: string };
        expect(body.error).toBe("not_found");
        expect(body.error_description).toContain("/api/mcp");
      }
      const preflightRes = route.OPTIONS();
      expect(preflightRes.status).toBe(204);
      expect(preflightRes.headers.get("access-control-allow-origin")).toBe("*");
    }
  });

  test("middleware matcher skips /mcp and /sse while still guarding app routes", () => {
    const matcher = new RegExp(`^${middlewareConfig.matcher[0]}$`);
    expect(matcher.test("/mcp")).toBe(false);
    expect(matcher.test("/mcp/extra")).toBe(false);
    expect(matcher.test("/sse")).toBe(false);
    expect(matcher.test("/sse/extra")).toBe(false);
    expect(matcher.test("/api/mcp")).toBe(false);
    expect(matcher.test("/")).toBe(true);
    expect(matcher.test("/apps")).toBe(true);
    expect(matcher.test("/mcp-notes")).toBe(true);
    expect(matcher.test("/sse-notes")).toBe(true);
  });
});

describe("stale dynamically registered clients", () => {
  test("unapproved clients expire after 24 hours, are purged, and appear in pending before expiry", async () => {
    const t0 = Date.UTC(2026, 11, 19, 10, 0, 0);
    db.nowMs = t0;

    const { clientId } = await registerClient({
      redirectUris: ["http://127.0.0.1:51262/callback"],
      clientName: "probe",
      authMethod: "none",
    });

    expect(await getClient(clientId)).not.toBeNull();
    expect((await listPendingClients()).map((c) => c.clientId)).toEqual([clientId]);

    db.nowMs = t0 + DAY_MS + 60_000;
    expect(await getClient(clientId)).toBeNull();
    expect(await listPendingClients()).toEqual([]);

    await purgeStaleClients();
    expect(db.oauthClients.find((c) => c.client_id === clientId)).toBeUndefined();
  });

  test("clients that got an auth code but never exchanged it still expire after 24 hours", async () => {
    const t0 = Date.UTC(2026, 11, 19, 10, 0, 0);
    db.nowMs = t0;

    const { clientId } = await registerClient({
      redirectUris: ["http://127.0.0.1:51262/callback"],
      clientName: "Abandoned",
      authMethod: "none",
    });
    const { challenge } = pkcePair();
    await issueCode({
      clientId,
      redirectUri: "http://127.0.0.1:51262/callback",
      codeChallenge: challenge,
      scope: "notes",
      state: null,
      resource: RESOURCE,
    });

    db.nowMs = t0 + DAY_MS + 60_000;
    expect(await getClient(clientId)).toBeNull();
    await purgeStaleClients();
    expect(db.oauthClients.find((c) => c.client_id === clientId)).toBeUndefined();
  });

  test("clients that completed authorization and hold live tokens are never deleted", async () => {
    const t0 = Date.UTC(2026, 11, 19, 10, 0, 0);
    db.nowMs = t0;

    const { clientId } = await registerClient({
      redirectUris: ["http://127.0.0.1:51262/callback"],
      clientName: "Orca",
      authMethod: "none",
    });
    const client = (await getClient(clientId))!;
    const { verifier, challenge } = pkcePair();
    const code = await issueCode({
      clientId,
      redirectUri: "http://127.0.0.1:51262/callback",
      codeChallenge: challenge,
      scope: "notes",
      state: null,
      resource: RESOURCE,
    });
    await exchangeCode(client, new URLSearchParams({ code, code_verifier: verifier }), RESOURCE);

    expect(await listPendingClients()).toEqual([]);

    db.nowMs = t0 + 3 * DAY_MS;
    await purgeStaleClients();
    expect(await getClient(clientId)).not.toBeNull();

    // Even if authorized_at were cleared manually, live tokens still protect the client.
    db.oauthClients[0].authorized_at = null;
    await purgeStaleClients();
    await removePendingClient(clientId);
    expect(await getClient(clientId)).not.toBeNull();
  });

  test("removePendingClient deletes an unapproved client without touching approved ones", async () => {
    const t0 = Date.UTC(2026, 11, 19, 10, 0, 0);
    db.nowMs = t0;

    const { clientId: pendingId } = await registerClient({
      redirectUris: ["http://localhost:40000/callback"],
      clientName: "probe",
      authMethod: "none",
    });
    await removePendingClient(pendingId);
    expect(await getClient(pendingId)).toBeNull();
    expect(await listPendingClients()).toEqual([]);
  });
});
