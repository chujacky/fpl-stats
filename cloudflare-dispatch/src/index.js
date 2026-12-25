/**
 * Triggers the "Ingest FPL pricing" GitHub Actions workflow on a schedule.
 *
 * GitHub's own scheduled workflows are best-effort and frequently delayed
 * or dropped, especially at :00/:15/:30/:45. This Worker fires at
 * :07/:22/:37/:52 UTC instead and calls workflow_dispatch, which starts
 * promptly. This Worker is the sole trigger: the workflow has no
 * schedule: of its own.
 *
 * Secrets:
 *   GITHUB_TOKEN           fine-grained PAT scoped to this repo with
 *                          Actions: read and write (required)
 *   TEST_SECRET            shared secret for the manual test endpoint;
 *                          the endpoint is disabled while unset
 *   HEALTHCHECKS_PING_URL  Healthchecks.io ping URL; success/fail pings
 *                          are skipped while unset
 *
 * Failure alerting: on each scheduled run the Worker pings Healthchecks
 * on success and /fail on error, so a dead Worker, an expired PAT, or a
 * broken dispatch all raise an alert instead of failing silently.
 */

const OWNER = "chujacky";
const REPO = "fpl-stats";
const WORKFLOW = "ingest-pricing.yml";
const REF = "main";
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function dispatchOnce(env) {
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

  // GitHub returns 204 No Content on success. The response also carries
  // the PAT's expiry, which we surface in logs/pings so rotation can be
  // planned before it lapses.
  const tokenExpires = response.headers.get(
    "github-authentication-token-expiration",
  );

  if (response.status !== 204) {
    const body = await response.text();
    const error = new Error(
      `workflow_dispatch failed: HTTP ${response.status} ${body.slice(0, 300)}`,
    );
    error.status = response.status;
    throw error;
  }

  return { tokenExpires };
}

async function dispatch(env) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await dispatchOnce(env);
    } catch (error) {
      lastError = error;
      // Retry only transient failures (network errors, 429, 5xx).
      // A 401/403/404 means the PAT or workflow config is wrong and
      // retrying just delays the alert.
      const transient =
        error.status === undefined || error.status === 429 || error.status >= 500;
      if (!transient || attempt === MAX_ATTEMPTS) throw error;
      await sleep(RETRY_DELAY_MS);
    }
  }
  throw lastError;
}

async function pingHealthchecks(env, suffix, message) {
  if (!env.HEALTHCHECKS_PING_URL) return;
  try {
    await fetch(`${env.HEALTHCHECKS_PING_URL}${suffix}`, {
      method: "POST",
      body: message,
    });
  } catch (error) {
    // Alerting must never mask the dispatch result.
    console.error(`healthchecks ping failed: ${error.message}`);
  }
}

function secretsMatch(provided, expected) {
  if (!provided || !expected) return false;
  const encoder = new TextEncoder();
  const a = encoder.encode(provided);
  const b = encoder.encode(expected);
  if (a.byteLength !== b.byteLength) return false;
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        try {
          const { tokenExpires } = await dispatch(env);
          console.log(
            `dispatched ${WORKFLOW}` +
              (tokenExpires ? `; PAT expires ${tokenExpires}` : ""),
          );
          await pingHealthchecks(
            env,
            "",
            `dispatched ${WORKFLOW}` +
              (tokenExpires ? `; PAT expires ${tokenExpires}` : ""),
          );
        } catch (error) {
          console.error(error.message);
          await pingHealthchecks(env, "/fail", error.message);
          throw error;
        }
      })(),
    );
  },

  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    // Manual test endpoint. Requires the shared secret so strangers who
    // find the workers.dev URL cannot trigger workflow runs. Fails
    // closed while TEST_SECRET is unset. Deliberately does not ping
    // Healthchecks, so a manual test cannot mask a dead schedule.
    if (pathname === "/test") {
      if (request.method !== "POST") {
        return new Response("method not allowed\n", { status: 405 });
      }
      if (!env.TEST_SECRET) {
        return new Response("test endpoint disabled (TEST_SECRET unset)\n", {
          status: 503,
        });
      }
      if (!secretsMatch(request.headers.get("x-test-secret"), env.TEST_SECRET)) {
        return new Response("unauthorized\n", { status: 401 });
      }
      try {
        const { tokenExpires } = await dispatch(env);
        return new Response(
          `dispatched ${WORKFLOW}\n` +
            (tokenExpires ? `PAT expires ${tokenExpires}\n` : ""),
          { status: 200 },
        );
      } catch (error) {
        return new Response(`${error.message}\n`, { status: 502 });
      }
    }

    return new Response("fpl-stats-cron-dispatch: ok\n", { status: 200 });
  },
};
