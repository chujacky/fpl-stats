/**
 * Triggers fpl-stats GitHub Actions workflows on schedules.
 *
 * GitHub's own scheduled workflows are best-effort and frequently delayed
 * or dropped, especially at :00/:15/:30/:45. This Worker calls
 * workflow_dispatch instead, which starts promptly.
 *
 * Crons (UTC, see wrangler.toml):
 * - "7,22,37,52 * * * *"  -> ingest-pricing.yml every 15 minutes.
 * - every 10 minutes      -> ingest-fpl.yml, but only while a gameweek
 *   is live: current event not data_checked and at least one fixture
 *   started. Outside match windows this is a no-op, so Actions minutes
 *   are only spent when stats are actually moving.
 *
 * Required secret: GITHUB_TOKEN - fine-grained PAT scoped to this repo
 * with Actions: read and write.
 */

const OWNER = "chujacky";
const REPO = "fpl-stats";
const REF = "main";
const PRICING_WORKFLOW = "ingest-pricing.yml";
const LIVE_WORKFLOW = "ingest-fpl.yml";
const PRICING_CRON = "7,22,37,52 * * * *";

async function dispatch(env, workflow) {
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${workflow}/dispatches`;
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
    throw new Error(`workflow_dispatch ${workflow} failed: HTTP ${response.status} ${body.slice(0, 300)}`);
  }
}

async function isGameweekLive() {
  const [bootstrapResponse, fixturesResponse] = await Promise.all([
    fetch("https://fantasy.premierleague.com/api/bootstrap-static/"),
    fetch("https://fantasy.premierleague.com/api/fixtures/"),
  ]);
  if (!bootstrapResponse.ok || !fixturesResponse.ok) {
    throw new Error(
      `FPL API check failed: bootstrap ${bootstrapResponse.status}, fixtures ${fixturesResponse.status}`
    );
  }
  const bootstrap = await bootstrapResponse.json();
  const fixtures = await fixturesResponse.json();

  const current = bootstrap.events.find((event) => event.is_current);
  if (!current || current.data_checked) {
    return false;
  }
  return fixtures.some(
    (fixture) => fixture.event === current.id && fixture.started
  );
}

export default {
  async scheduled(event, env, ctx) {
    if (event.cron === PRICING_CRON) {
      ctx.waitUntil(dispatch(env, PRICING_WORKFLOW));
      return;
    }
    ctx.waitUntil((async () => {
      if (await isGameweekLive()) {
        await dispatch(env, LIVE_WORKFLOW);
      }
    })());
  },

  // Manual trigger for testing:
  //   curl https://<worker>.workers.dev/            -> pricing
  //   curl https://<worker>.workers.dev/?live=1     -> live ingest
  async fetch(request, env) {
    const workflow = new URL(request.url).searchParams.has("live")
      ? LIVE_WORKFLOW
      : PRICING_WORKFLOW;
    try {
      await dispatch(env, workflow);
      return new Response(`dispatched ${workflow}\n`, { status: 200 });
    } catch (error) {
      return new Response(`${error.message}\n`, { status: 502 });
    }
  },
};
