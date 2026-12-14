#!/usr/bin/env node
// share-sweep: hygiene check for outbound 1Claw shares (never reads a secret value or a share URL).
//   share-sweep [--max-days 7] [--path-prefix p]   list outbound shares, flag the risky ones
//   share-sweep --revoke [--yes]                   delete the flagged ones (asks y/N unless --yes)
//   share-sweep --ci                               exit 1 if anything is flagged
import { createClient } from "@1claw/sdk";
import { existsSync, realpathSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

type Client = ReturnType<typeof createClient>;
type Envelope<T> = { data: T | null; error: { message: string; detail?: string } | null; meta?: { status: number } };
export type Ctx = { c: Client; log: (s: string) => void; now: Date; ask: (q: string) => Promise<string> };
// The SDK types ShareResponse for create; the list endpoint returns the OpenAPI ShareListItem (no share_url).
type Share = { id: string; secret_path?: string; recipient_type: string; access_count?: number; max_access_count?: number; expires_at?: string; is_expired?: boolean };

const DAY = 86_400_000;

export class ApiError extends Error {}

/** Unwrap an SDK envelope. A 402 is quota or payment: stop, never retry. */
function must<T>(res: Envelope<T>, what: string): T {
  if (!res.error) return res.data as T;
  const status = res.meta?.status ?? 0;
  if (status === 402) throw new ApiError(`${what}: 402 quota or payment required. Stopping (not retrying). Check \`1claw billing usage\`.`);
  throw new ApiError(`${what}: HTTP ${status} ${res.error.detail ?? res.error.message}`);
}

export function flags(s: Share, now: Date, maxDays: number): string[] {
  const out: string[] = [];
  const at = s.expires_at ? new Date(s.expires_at).getTime() : NaN;
  if (s.recipient_type === "anyone_with_link") out.push("link");
  if (s.is_expired || at < now.getTime()) out.push("expired");
  else if (Number.isNaN(at) || at - now.getTime() > maxDays * DAY) out.push(`expiry>${maxDays}d`);
  if (!s.max_access_count) out.push("no-view-limit");
  return out;
}

export async function sweep(ctx: Ctx, o: { maxDays: number; prefix: string; revoke: boolean; yes: boolean; ci: boolean }): Promise<number> {
  const { shares } = must((await ctx.c.sharing.listOutbound()) as Envelope<{ shares: Share[] }>, "list outbound shares");
  const rows = shares
    .filter((s) => (s.secret_path ?? s.id).startsWith(o.prefix))
    .map((s) => ({ s, bad: flags(s, ctx.now, o.maxDays) }));
  ctx.log(`${rows.length} outbound share(s), flagging link shares, expiry over ${o.maxDays} days or none, no view limit`);
  const date = (s: Share) => (s.expires_at ? s.expires_at.slice(0, 10) : "none");
  for (const { s, bad } of rows)
    ctx.log(`  ${s.recipient_type.padEnd(17)} ${(s.secret_path ?? s.id).padEnd(26)} ${date(s).padEnd(10)} ${`${s.access_count ?? 0}/${s.max_access_count || "-"}`.padEnd(5)} ${bad.length ? "FLAG " + bad.join(",") : "ok"}`);
  let flagged = rows.filter((r) => r.bad.length);
  if (o.revoke && flagged.length) {
    if (!o.yes && !/^y(es)?$/i.test((await ctx.ask(`Revoke ${flagged.length} flagged share(s)? [y/N] `)).trim())) return 2;
    for (const { s } of flagged) {
      must(await ctx.c.sharing.revoke(s.id), `revoke ${s.id}`);
      ctx.log(`revoked ${s.recipient_type} share of ${s.secret_path ?? s.id}`);
    }
    flagged = [];
  }
  ctx.log(flagged.length ? `${flagged.length} flagged` : "clean");
  return o.ci && flagged.length ? 1 : 0;
}

export async function main(argv: string[], log: (s: string) => void = console.log, now = new Date(), ask?: Ctx["ask"]): Promise<number> {
  const args = [...argv];
  const flag = (f: string) => {
    const i = args.indexOf(f);
    return i < 0 ? undefined : args.splice(i, 2)[1];
  };
  const bool = (f: string) => {
    const i = args.indexOf(f);
    return i >= 0 && !!args.splice(i, 1);
  };
  const maxArg = flag("--max-days");
  const maxDays = maxArg === undefined ? 7 : Number(maxArg);
  const prefix = flag("--path-prefix") ?? "";
  const revoke = bool("--revoke"), yes = bool("--yes"), ci = bool("--ci");
  if (!Number.isInteger(maxDays) || maxDays < 1) throw new Error(`--max-days must be a positive integer, got ${JSON.stringify(maxArg)}`);
  if (args.length) {
    log("usage: share-sweep [--max-days 7] [--path-prefix p] [--revoke [--yes]] [--ci]");
    return 2;
  }
  const key = process.env.ONECLAW_API_KEY;
  if (!key) throw new Error("missing ONECLAW_API_KEY, a human 1ck_ key (see .env.example)");
  const c = createClient({ baseUrl: process.env.ONECLAW_BASE_URL ?? "https://api.1claw.co", apiKey: key });
  const prompt = ask ?? (async (q: string) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try { return await rl.question(q); } finally { rl.close(); }
  });
  return sweep({ c, log, now, ask: prompt }, { maxDays, prefix, revoke, yes, ci });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  // Credentials come from the environment, or from the .env next to this install (so it works from any folder).
  const own = fileURLToPath(new URL("../.env", import.meta.url));
  if (!process.env.ONECLAW_API_KEY && existsSync(own)) process.loadEnvFile(own);
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: Error) => {
      console.error(`share-sweep: ${err.message}`);
      process.exit(2);
    },
  );
}
