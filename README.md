# share-sweep

**Hygiene check for outbound [1Claw](https://1claw.co) shares.** `share-sweep` lists every share you have sent,
flags the risky ones (link shares, expiry over 7 days or none, no view limit, already expired), prints a table and
can revoke the flagged ones. `--ci` exits 1 if anything is flagged. It never reads a secret value, and the share
URL is never printed.

![share-sweep demo: sweep flags a link share, revoke, re-run is clean](docs/demo.gif)

## How 1Claw is used

| 1Claw feature | Where | Endpoint |
|---|---|---|
| **Outbound share list** (type, secret path, expiry, views used/max, expired flag) | `sweep()` in `src/share-sweep.ts` | `GET /v1/shares/outbound` (`client.sharing.listOutbound`) |
| **Revoke a share** | `sweep()` with `--revoke` | `DELETE /v1/share/:id` (`client.sharing.revoke`) |
| Human `1ck_` key, no agent needed | `main()` | `POST /v1/auth/api-key-token` (inside the SDK) |
| Demo setup: a note and two shares (`user`, `anyone_with_link`) | `scripts/seed.ts` | `PUT /v1/vaults/:id/secrets/*path`, `POST /v1/secrets/:id/share` |
| 402 = stop, never retried | `must()` | any |

## Flags

| Verdict | Rule |
|---|---|
| `link` | `recipient_type` is `anyone_with_link` |
| `expired` | `is_expired` or `expires_at` in the past (still listed) |
| `expiry>Nd` | no expiry, or more than N days away (`--max-days`, default 7) |
| `no-view-limit` | no `max_access_count` |

The server defaults `max_access_count` to 1 when a share is created without one, so `no-view-limit` is rare in practice.

## Usage

```text
share-sweep [--max-days 7] [--path-prefix p]   list and flag
share-sweep --revoke [--yes]                   revoke the flagged ones (asks y/N unless --yes)
share-sweep --ci                               exit 1 if anything is flagged (after --revoke, only what is left)
```

`--path-prefix` limits both the table and the revoke to secrets whose path starts with it. Exit codes: `0` ok,
`1` flagged (`--ci`), `2` usage, API error or revoke declined.

## Setup

Node 22.18+.

```bash
npm ci
cp .env.example .env        # ONECLAW_API_KEY = your human 1ck_ key (never commit it)
node src/share-sweep.ts
```

Outbound shares are listed per user, so this needs a human key, not an agent key. Shares by every user of an org are
at `GET /v1/shares/org` (owner or admin); not used here.

## Tests

```bash
npm test                    # mocked fetch, no network
npm run smoke               # one live read-only list (ONECLAW_SMOKE=1)
npm run seed                # demo only: dummy note + two shares, needs ONECLAW_VAULT_ID
vhs docs/demo.tape          # records docs/terminal.mp4
```

CI runs the build and the mocked tests. MIT.
