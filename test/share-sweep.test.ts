import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeApi, type Share } from "./fake.ts";
import { flags, main } from "../src/share-sweep.ts";

const NOW = new Date("2026-12-14T12:00:00Z");
const sane: Share = { id: "s1", secret_path: "share-sweep/ok", recipient_type: "user", access_count: 0, max_access_count: 3, expires_at: "2026-12-15T12:00:00Z" };
const risky: Share = { id: "s2", secret_path: "share-sweep/open", recipient_type: "anyone_with_link", access_count: 1, expires_at: "2027-01-13T12:00:00Z" };
const old: Share = { id: "s3", secret_path: "other/old", recipient_type: "user", access_count: 3, max_access_count: 3, expires_at: "2026-12-01T12:00:00Z", is_expired: true };
async function cli(argv: string[], ask = async () => "n") {
  const lines: string[] = [];
  const code = await main(argv, (s) => lines.push(s), NOW, ask);
  return { code, out: lines.join("\n") };
}

test("flags: link, long expiry, no limit, expired, missing expiry", () => {
  assert.deepEqual(flags(sane, NOW, 7), []);
  assert.deepEqual(flags(risky, NOW, 7), ["link", "expiry>7d", "no-view-limit"]);
  assert.deepEqual(flags(old, NOW, 7), ["expired"]);
  assert.deepEqual(flags({ ...sane, expires_at: undefined }, NOW, 7), ["expiry>7d"]);
  assert.deepEqual(flags({ ...sane, expires_at: "2026-12-30T00:00:00Z" }, NOW, 30), []);
});

test("sweep lists a table and exits 0 without --ci, 1 with --ci", async () => {
  const { calls } = fakeApi([{ ...sane }, { ...risky }]);
  const r = await cli([]);
  assert.equal(r.code, 0);
  assert.match(r.out, /user\s+share-sweep\/ok\s+2026-12-15\s+0\/3\s+ok/);
  assert.match(r.out, /anyone_with_link\s+share-sweep\/open\s+2027-01-13\s+1\/-\s+FLAG link,expiry>7d,no-view-limit/);
  assert.match(r.out, /1 flagged/);
  assert.equal((await cli(["--ci"])).code, 1);
  assert.deepEqual(calls.filter((c) => !c.includes("/auth/")), ["GET /v1/shares/outbound", "GET /v1/shares/outbound"]);
});

test("--ci is clean when nothing is flagged", async () => {
  fakeApi([{ ...sane }]);
  const r = await cli(["--ci"]);
  assert.equal(r.code, 0);
  assert.match(r.out, /clean/);
});

test("--revoke --yes deletes only flagged shares inside --path-prefix", async () => {
  const shares = [{ ...sane }, { ...risky }, { ...old }];
  const { calls } = fakeApi(shares);
  const r = await cli(["--revoke", "--yes", "--path-prefix", "share-sweep/", "--ci"]);
  assert.equal(r.code, 0);
  assert.deepEqual(shares.map((s) => s.id), ["s1", "s3"]);
  assert.deepEqual(calls.filter((c) => c.startsWith("DELETE")), ["DELETE /v1/share/s2"]);
  assert.match(r.out, /revoked anyone_with_link share of share-sweep\/open/);
});

test("--revoke asks first: n keeps the shares, y deletes them", async () => {
  const shares = [{ ...risky }];
  fakeApi(shares);
  assert.equal((await cli(["--revoke"], async () => "n")).code, 2);
  assert.equal(shares.length, 1);
  assert.equal((await cli(["--revoke"], async () => "y")).code, 0);
  assert.equal(shares.length, 0);
});

test("output never carries a share URL token", async () => {
  fakeApi([{ ...risky, share_url: "https://share.example/SECRET-TOKEN" } as Share]);
  assert.doesNotMatch((await cli([])).out, /SECRET-TOKEN|https?:/);
});

test("bad flags, 402 stops without retry, other errors surface", async () => {
  await assert.rejects(cli(["--max-days", "0"]), /--max-days/);
  assert.equal((await cli(["bogus"])).code, 2);
  const { calls } = fakeApi([], { status: 402 });
  await assert.rejects(cli([]), /402 quota or payment required\. Stopping/);
  assert.equal(calls.filter((c) => c.includes("/shares/")).length, 1);
  fakeApi([], { status: 403 });
  await assert.rejects(cli([]), /HTTP 403 forced/);
});
