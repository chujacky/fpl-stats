/**
 * Triggers the "Ingest FPL pricing" GitHub Actions workflow on a schedule.
 *
 * GitHub's own scheduled workflows are best-effort and frequently delayed
 * or dropped, especially at :00/:15/:30/:45. This Worker fires at
 * :07/:22/:37/:52 UTC instead and calls workflow_dispatch, which starts
 * promptly. The workflow's own schedule stays in place as a fallback;
 * a duplicate run is harmless because the ingest just refreshes current
 * price values.
 *
 * Required secret: GITHUB_TOKEN - fine-grained PAT scoped to this repo
 * with Actions: read and write.
 */

const OWNER = "chujacky";
const REPO = "fpl-stats";
const WORKFLOW = "ingest-pricing.yml";
const REF = "main";

async function dispatch(env) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      "content-type": "application/json",
      "user-agent": "fpl-stats-cron-dispatch",
      "x-github-api-version": "2022-11-28",
    },
    body: JSON.stringify({ ref: REF }),
  });

  // GitHub returns 204 No Content on success.
  if (response.status !== 204) {
    const body = await response.text();
    throw new Error(`workflow_dispatch failed: HTTP ${response.status} ${body.slice(0, 300)}`);
  }
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(dispatch(env));
  },

  // Manual trigger for testing: curl https://<worker>.workers.dev/
  async fetch(request, env) {
    try {
      await dispatch(env);
      return new Response("dispatched ingest-pricing.yml\n", { status: 200 });
    } catch (error) {
      return new Response(`${error.message}\n`, { status: 502 });
    }
  },
};
