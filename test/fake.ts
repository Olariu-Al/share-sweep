// In-memory fake of the 1Claw shares API. Never touches the network.
export type Share = { id: string; secret_path: string; recipient_type: string; access_count: number; max_access_count?: number; expires_at?: string; is_expired?: boolean };

export function fakeApi(shares: Share[], opts: { status?: number } = {}) {
  const calls: string[] = [];
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    const method = init?.method ?? "GET";
    calls.push(`${method} ${u.pathname}`);
    if (u.pathname.startsWith("/v1/auth/")) return json(200, { access_token: "jwt", expires_in: 3600 });
    if (opts.status) return json(opts.status, { detail: "forced" });
    if (method === "GET" && u.pathname === "/v1/shares/outbound") return json(200, { shares });
    const m = /^\/v1\/share\/(.+)$/.exec(u.pathname);
    if (m && method === "DELETE") {
      const i = shares.findIndex((s) => s.id === m[1]);
      if (i < 0) return json(404, { detail: "not found" });
      shares.splice(i, 1);
      return new Response(null, { status: 204 });
    }
    return json(500, { detail: `unmocked ${method} ${u.pathname}` });
  }) as typeof fetch;
  return { calls };
}

process.env.ONECLAW_API_KEY = "test-human-key";
process.env.ONECLAW_BASE_URL = "http://mock.local";
