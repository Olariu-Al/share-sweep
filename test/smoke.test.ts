// The one live test (ONECLAW_SMOKE=1, real human key in .env). 2 calls: list outbound, read-only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { main } from "../src/share-sweep.ts";

test("live: sweep lists outbound shares and exits 0 without --ci", { skip: process.env.ONECLAW_SMOKE !== "1" }, async () => {
  const lines: string[] = [];
  assert.equal(await main([], (s) => lines.push(s)), 0);
  assert.match(lines.join("\n"), /\d+ outbound share\(s\)/);
});
