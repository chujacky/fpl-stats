# Cloudflare cron dispatcher

Triggers the `Ingest FPL pricing` GitHub Actions workflow every 15 minutes
(at :07/:22/:37/:52 UTC) via `workflow_dispatch`, because GitHub's own
scheduled workflows are best-effort and often delayed or dropped.

This Worker is the **sole trigger** — `ingest-pricing.yml` has no
`schedule:` of its own. That makes failure alerting important: if the
Worker dies or the PAT expires, pricing data goes stale silently unless
something is watching.

## Setup (one-time)

1. Create a free Cloudflare account (no domain or card needed).
2. Create a fine-grained GitHub PAT:
   - Repository access: only `chujacky/fpl-stats`
   - Permissions: Actions = Read and write
3. Create a [Healthchecks.io](https://healthchecks.io) check for failure
   alerting (free tier is plenty):
   - Schedule: cron `7,22,37,52 * * * *`, timezone UTC
   - Grace time: 10 minutes
   - Copy the check's ping URL (`https://hc-ping.com/<uuid>`)
4. Deploy:

   ```bash
   cd cloudflare-dispatch
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN          # paste the PAT
   npx wrangler secret put TEST_SECRET           # any long random string
   npx wrangler secret put HEALTHCHECKS_PING_URL # paste the ping URL
   npx wrangler deploy
   ```

5. Test (the endpoint requires the shared secret and fails closed while
   `TEST_SECRET` is unset):

   ```bash
   curl -X POST -H "x-test-secret: <your TEST_SECRET>" \
     https://fpl-stats-cron-dispatch.<your-subdomain>.workers.dev/test
   ```

   Should print `dispatched ingest-pricing.yml` plus the PAT expiry date,
   and a run should appear under the repo's Actions tab within seconds.
   A plain GET on `/` only returns a health line and never dispatches.

## How alerting works

- Each scheduled run pings Healthchecks on success, and `/fail` (with the
  error message) on failure, so dispatch errors alert immediately.
- If no ping arrives within the grace time — Worker deleted, cron
  disabled, Cloudflare outage — Healthchecks alerts on the silence.
- The success ping and Worker logs include the PAT expiry date reported
  by GitHub, so rotation can be planned. Rotate before it expires;
  update with `wrangler secret put GITHUB_TOKEN` again.
- Manual `/test` dispatches deliberately do not ping Healthchecks, so
  testing cannot mask a dead schedule.
- Transient dispatch failures (network, 429, 5xx) retry once after 2s;
  auth/config errors (401/403/404) fail immediately so the alert is not
  delayed.

Note this monitors the *dispatch*, not the ingest itself: a workflow run
that starts but fails inside (e.g. PocketBase down) still counts as a
successful ping. Watching ingest freshness is a separate check.

## Notes

- Free plan covers this easily (96 invocations/day).
- To stop: `npx wrangler delete`, or disable the cron in the Cloudflare
  dashboard under Workers > fpl-stats-cron-dispatch > Settings > Triggers.
  Pause the Healthchecks check too, or it will alert on the silence.
