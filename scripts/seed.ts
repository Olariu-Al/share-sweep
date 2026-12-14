// Demo setup: one dummy note and two shares of it, one sane and one risky. Needs ONECLAW_VAULT_ID in .env.
import { createClient } from "@1claw/sdk";

const vault = process.env.ONECLAW_VAULT_ID;
if (!process.env.ONECLAW_API_KEY || !vault) throw new Error("set ONECLAW_API_KEY and ONECLAW_VAULT_ID (see .env.example)");
const c = createClient({ baseUrl: process.env.ONECLAW_BASE_URL ?? "https://api.1claw.co", apiKey: process.env.ONECLAW_API_KEY });
const fail = (what: string, r: { error: { message: string } | null; meta?: { status: number } }) => {
  if (r.error) throw new Error(`${what}: HTTP ${r.meta?.status} ${r.error.message}`);
};
const secret = await c.secrets.set(vault, "share-sweep/demo-note", "not a real secret", { type: "note" });
fail("put note", secret);
const me = await c.auth.getMe();
fail("get me", me);
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const id = secret.data!.id;
fail("sane share", await c.sharing.create(id, { recipient_type: "user", recipient_id: me.data!.id, expires_at: day(1), max_access_count: 3 }));
fail("risky share", await c.sharing.create(id, { recipient_type: "anyone_with_link", expires_at: day(30) }));
console.log("seeded share-sweep/demo-note with 2 shares");
