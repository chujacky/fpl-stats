# Cloudflare cron dispatcher

Triggers the `Ingest FPL pricing` GitHub Actions workflow every 15 minutes
(at :07/:22/:37/:52 UTC) via `workflow_dispatch`, because GitHub's own
scheduled workflows are best-effort and often delayed or dropped.

The workflow's built-in `schedule:` stays as a fallback. Duplicate runs are
harmless: the ingest only refreshes current price values, and the workflow's
concurrency group serializes runs.

## Setup (one-time)

1. Create a free Cloudflare account (no domain or card needed).
2. Create a fine-grained GitHub PAT:
   - Repository access: only `chujacky/fpl-stats`
   - Permissions: Actions = Read and write
3. Deploy:

   ```bash
   cd cloudflare-dispatch
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN   # paste the PAT
   npx wrangler deploy
   ```

4. Test: `curl https://fpl-stats-cron-dispatch.<your-subdomain>.workers.dev/`
   should print `dispatched ingest-pricing.yml`, and a run should appear
   under the repo's Actions tab within seconds.

## Notes

- Free plan covers this easily (96 invocations/day).
- Rotate the PAT before it expires; update with `wrangler secret put` again.
- To stop: `npx wrangler delete`, or disable the cron in the Cloudflare
  dashboard under Workers > fpl-stats-cron-dispatch > Settings > Triggers.
