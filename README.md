# FPL Dashboard

A Next.js dashboard for browsing Fantasy Premier League (FPL) players and their
match statistics. PocketBase stores the player, team, and match data; the data
is fetched from the public FPL API by the ingestion scripts.

## Repository layout

```text
.
├── next-app/                 # Next.js frontend
│   ├── app/                  # Player list and player detail pages
│   └── lib/                  # PocketBase client and shared helpers
├── pocketbase/
│   ├── Dockerfile            # PocketBase container image
│   ├── pb_data/              # Local PocketBase database and files
│   └── pb_migrations/        # Collection schemas and access rules
└── scripts/
    ├── ingestBoostrap.js     # Incrementally imports FPL bootstrap data
    ├── ingestResults.js      # Imports player match stats
    └── resetAndIngestSeason.js
                              # Clears collections and imports GW 1–15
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
npm ci --prefix next-app
npm run dev --prefix next-app
```

Open [http://localhost:3000](http://localhost:3000). PocketBase is available at
[http://127.0.0.1:8080](http://127.0.0.1:8080); this URL is configured in
[`next-app/lib/pb.js`](./next-app/lib/pb.js).

## Dashboard

- `/` lists players, with search, sorting, and position/team filters.
- Select a player row to open `/player/[id]` and view that player's gameweek
  statistics.
- Team labels use the three-letter team codes stored in PocketBase.

## Data collections

PocketBase collection schemas are maintained as migrations in
[`pocketbase/pb_migrations/`](./pocketbase/pb_migrations/).

- `players` stores FPL player IDs, names, team and position IDs, prices, status,
  points, and selected performance metrics.
- `teams` stores the FPL team ID, full name, and three-letter code.
- `player_match_stats` stores a player relation, fixture and gameweek IDs, and
  per-match statistics such as minutes, goals, assists, cards, and expected
  goals/assists.

## Ingest data

The recommended command refreshes all three collections with the current
bootstrap data and match stats through the latest **finished** gameweek reported
by the FPL API:

```bash
npm run ingest:season --prefix next-app
```

This command runs [`scripts/resetAndIngestSeason.js`](./scripts/resetAndIngestSeason.js).
It **deletes all records** in `player_match_stats`, `players`, and `teams`
after successfully fetching and checking the bootstrap response, then fetches:

- `https://fantasy.premierleague.com/api/bootstrap-static/`
- `https://fantasy.premierleague.com/api/event/{gameweek}/live/` for gameweeks
  1 through the latest finished gameweek

Back up `pocketbase/pb_data` before running it if you need to keep existing
records. The latest finished gameweek is determined from the bootstrap API's
`events[].finished` field. Ingestion is manual; no scheduler is configured.

The standalone scripts [`scripts/ingestBoostrap.js`](./scripts/ingestBoostrap.js)
and [`scripts/ingestResults.js`](./scripts/ingestResults.js) can also be run
directly with Node from the repository root:

```bash
node scripts/ingestBoostrap.js
node scripts/ingestResults.js
```

`ingestBoostrap.js` only refreshes the player and team bootstrap data.
`ingestResults.js` updates match stats through the latest finished gameweek
without clearing existing records. Use the `ingest:season` command when you
want a clean season reload.

## Development commands

Run the linter or create a production build:

```bash
npm run lint --prefix next-app
npm run build --prefix next-app
```
