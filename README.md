# FPL Dashboard

A Next.js dashboard for browsing Fantasy Premier League (FPL) players and their
match statistics. PocketBase stores the player, team, and match data; the data
is fetched from the public FPL API by the ingestion scripts.

## Repository layout

```text
.
├── frontend/                 # Next.js frontend
│   ├── app/                  # Player list and player detail pages
│   └── lib/                  # PocketBase client and shared helpers
├── pocketbase/
│   ├── Dockerfile            # PocketBase container image
│   ├── pb_data/              # Local PocketBase database and files
│   └── pb_migrations/        # Collection schemas and access rules
└── scripts/
    ├── package.json          # Ingestion-only dependencies (PocketBase SDK)
    ├── pb.js                 # PocketBase client for ingestion
    ├── ingestBoostrap.js     # Incrementally imports FPL bootstrap data
    ├── ingestPricing.js      # Imports price-change predictions
    ├── ingestResults.js      # Imports player match stats
    └── resetAndIngestSeason.js
                              # Clears collections and reimports the season
```

## Requirements

- Node.js and npm
- Docker

## Run locally

From the repository root, build and start PocketBase:

```bash
docker build -t fpl-pocketbase ./pocketbase
docker run --name fpl-pb -d -p 8080:8080 \
  -v "$(pwd)/pocketbase/pb_data:/pb/pb_data" \
  -v "$(pwd)/pocketbase/pb_migrations:/pb/pb_migrations" \
  fpl-pocketbase
```

The database and uploaded files are persisted in `pocketbase/pb_data`. To stop
or start the container later:

```bash
docker stop fpl-pb
docker start fpl-pb
```

Install frontend dependencies and start Next.js:

```bash
npm ci --prefix frontend
npm run dev --prefix frontend
```

Open [http://localhost:3000](http://localhost:3000). PocketBase is available at
[http://127.0.0.1:8080](http://127.0.0.1:8080) by default. To use a different
PocketBase address, set `NEXT_PUBLIC_POCKETBASE_URL` in `frontend/.env.local`
before starting Next.js.

## Ingestion scripts

The scripts have their own minimal dependency set, separate from the frontend,
so CI does not need to install Next.js just to run ingestion:

```bash
npm ci --prefix scripts
export NEXT_PUBLIC_POCKETBASE_URL=https://<app-name>.fly.dev
export PB_SUPERUSER_EMAIL=<email>
export PB_SUPERUSER_PASSWORD=<password>
node scripts/ingestBoostrap.js
node scripts/ingestResults.js
node scripts/ingestPricing.js
```

## Deploy PocketBase to Fly.io

The PocketBase Fly configuration is [`pocketbase/fly.toml`](./pocketbase/fly.toml).
It builds the existing Dockerfile, serves over HTTPS, and mounts persistent
storage at `/pb/pb_data`.

Install `flyctl` and authenticate. If the Fly app does not exist yet, create
it, then deploy from the PocketBase directory:

```bash
fly auth login
fly apps create fpl-stats
cd pocketbase
fly deploy
```

If the app already exists, skip `fly apps create`.
If `fpl-stats` is already taken on Fly.io, change the `app` value in
`pocketbase/fly.toml` and use that name instead. After deployment, set up a
PocketBase superuser and configure the GitHub Actions variable
`NEXT_PUBLIC_POCKETBASE_URL` to `https://<app-name>.fly.dev`. Add
`PB_SUPERUSER_EMAIL` and `PB_SUPERUSER_PASSWORD` as GitHub Actions secrets for
the ingestion workflow. Allow `https://chujacky.github.io` in PocketBase CORS
settings.

The [`deploy-pocketbase.yml`](./.github/workflows/deploy-pocketbase.yml)
workflow deploys PocketBase when `pocketbase/` changes on `main`, or when
manually triggered from the Actions tab. Create a Fly deploy token with
`fly tokens create deploy --app fpl-stats --expiry 720h` and save it as the
repository Actions secret `FLY_API_TOKEN`.

## Deploy to GitHub Pages

The workflow in [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)
builds and deploys the static site on pushes to `main` or when run manually.
Before the first run:

1. In repository **Settings → Pages**, set the source to **GitHub Actions**.
2. In **Settings → Secrets and variables → Actions → Variables**, add
   `NEXT_PUBLIC_POCKETBASE_URL` with the public HTTPS URL of your PocketBase
   server. This URL is embedded in the frontend bundle, so it is not a secret.
   If PocketBase CORS is restricted, allow the site origin
   `https://chujacky.github.io`.

The deployment generates player detail pages from the FPL bootstrap API and
uses the project base path `/fpl-stats`. The site will be available at
`https://chujacky.github.io/fpl-stats/`. PocketBase must be reachable by site
visitors over HTTPS; a local address in `.env.local` will not work for a
public GitHub Pages deployment.

GitHub Pages deploys only the frontend; PocketBase must be hosted separately.
For production, the `players`, `teams`, and `player_match_stats` collections
allow public reads but deny unauthenticated writes. This is configured by
[`20261222_public_read_only.js`](./pocketbase/pb_migrations/20261222_public_read_only.js).
Allow the Pages origin in PocketBase CORS settings.

## Dashboard

- `/` lists players, with search, sorting, and position/team filters.
- Select a player row to open `/player/[id]` and view that player's gameweek
  statistics.
- `/price-tracker` shows FPL price-change progress and projections.
- Team labels use the three-letter team codes stored in PocketBase.

## Data collections

PocketBase collection schemas are maintained as migrations in
[`pocketbase/pb_migrations/`](./pocketbase/pb_migrations/).

- `players` stores FPL player IDs, names, team and position IDs, prices, status,
  goals, assists, minutes, cards, saves, points, selected performance metrics,
  and the latest price-change progress and projections from the FPL bootstrap
  API.
- `teams` stores the FPL team ID, full name, and three-letter code.
- `player_match_stats` stores a player relation, fixture and gameweek IDs, and
  per-match statistics such as minutes, goals, assists, cards, and expected
  goals/assists.

## Ingest data

The recommended command refreshes all three collections with the current
bootstrap data and match stats through the latest **finished** gameweek reported
by the FPL API:

```bash
npm run ingest:season --prefix frontend
```

This command runs [`scripts/resetAndIngestSeason.js`](./scripts/resetAndIngestSeason.js).
It **deletes all records** in `player_match_stats`, `players`, and `teams`
after successfully fetching and checking the bootstrap response, then fetches:

- `https://fantasy.premierleague.com/api/bootstrap-static/`
- `https://fantasy.premierleague.com/api/event/{gameweek}/live/` for gameweeks
  1 through the latest finished gameweek

Back up `pocketbase/pb_data` before running it if you need to keep existing
records. The latest finished gameweek is determined from the bootstrap API's
`events[].finished` field. Season and match-stat ingestion is manual.

The standalone scripts [`scripts/ingestBoostrap.js`](./scripts/ingestBoostrap.js)
and [`scripts/ingestResults.js`](./scripts/ingestResults.js) can also be run
directly with Node from the repository root:

```bash
node scripts/ingestBoostrap.js
node scripts/ingestResults.js
node scripts/ingestPricing.js
```

Ingestion scripts authenticate as a PocketBase superuser using
`PB_SUPERUSER_EMAIL` and `PB_SUPERUSER_PASSWORD`. Set these only in the trusted
environment that runs ingestion (or its secret manager); never expose them in
the frontend or commit them. To ingest into a remote PocketBase instance, also
set `NEXT_PUBLIC_POCKETBASE_URL` in the script's environment to its HTTPS URL.

`ingestBoostrap.js` only refreshes the player and team bootstrap data.
`ingestResults.js` updates match stats through the latest finished gameweek
without clearing existing records. Use the `ingest:season` command when you
want a clean season reload. `ingestPricing.js` independently refreshes current
FPL price projections for existing players; it does not store historical
snapshots and only writes player records when price values change.

For production, use the manual **Ingest FPL data** workflow in the GitHub
Actions tab. Configure the repository variable `NEXT_PUBLIC_POCKETBASE_URL`
and the repository secrets `PB_SUPERUSER_EMAIL` and `PB_SUPERUSER_PASSWORD`.
The workflow runs the bootstrap, match-stat, and pricing scripts sequentially
and only runs from `main`. The separate **Ingest FPL pricing** workflow runs
every 15 minutes and can also be started manually; both workflows share
concurrency protection to avoid overlapping PocketBase writes.

## Development commands

Run the linter or create a production build:

```bash
npm run lint --prefix frontend
npm run build --prefix frontend
```
