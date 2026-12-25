import { pb } from "../frontend/lib/pb.js";
import { getLatestFinishedGameweek } from "./fplGameweeks.js";
import { authenticatePocketBaseSuperuser } from "./authenticatePocketBaseSuperuser.js";

const BACKFILL = process.argv.includes("--backfill") ||
    process.env.BACKFILL_RESULTS === "true";

function valuesEqual(left, right) {
    if (Object.is(left, right)) {
        return true;
    }

    if (typeof left === "number" && typeof right === "number") {
        return Math.abs(left - right) < 0.0005;
    }

    return (left === "" || left == null) && (right === "" || right == null);
}

// Upsert function using composite unique index (player + fixture_id)
async function upsertMatchStat(data) {
    let existing;
    try {
        existing = await pb
            .collection("player_match_stats")
            .getFirstListItem(`player="${data.player}" && fixture_id=${data.fixture_id}`);
    } catch (err) {
        if (err?.status !== 404) {
            throw err;
        }

        await pb.collection("player_match_stats").create(data);
        console.log("Created:", data.player, "fixture:", data.fixture_id);
        return;
    }

    const changed = Object.entries(data).some(
        ([field, value]) => !valuesEqual(existing[field], value)
    );
    if (!changed) {
        console.log("Unchanged:", data.player, "fixture:", data.fixture_id);
        return;
    }

    await pb.collection("player_match_stats").update(existing.id, data);
    console.log("Updated:", data.player, "fixture:", data.fixture_id);
}

// Main ingestion
async function ingest() {
    try {
        await authenticatePocketBaseSuperuser();

        // Get current GW from bootstrap
        const bootstrapResponse = await fetch(
            "https://fantasy.premierleague.com/api/bootstrap-static/"
        );
        if (!bootstrapResponse.ok) {
            throw new Error(`Bootstrap request failed: ${bootstrapResponse.status}`);
        }
        const bootstrap = await bootstrapResponse.json();
        const latestFinishedGameweek = getLatestFinishedGameweek(bootstrap.events);
        const gameweeks = BACKFILL
            ? Array.from({ length: latestFinishedGameweek }, (_, index) => index + 1)
            : [latestFinishedGameweek];

        console.log(BACKFILL
            ? `Backfilling completed gameweeks through GW ${latestFinishedGameweek}`
            : `Updating latest finished gameweek: GW ${latestFinishedGameweek}`);

        const fixturesResponse = await fetch(
            "https://fantasy.premierleague.com/api/fixtures/"
        );
        if (!fixturesResponse.ok) {
            throw new Error(`Fixtures request failed: ${fixturesResponse.status}`);
        }
        const fixtures = await fixturesResponse.json();
        const fixturesById = new Map(fixtures.map((fixture) => [fixture.id, fixture]));

        const players = await pb.collection("players").getFullList();
        const fplToPbMap = {};
        const fplToTeamMap = {};
        players.forEach(p => {
            fplToPbMap[p.player_id] = p.id; // player_id is FPL ID in PB
            fplToTeamMap[p.player_id] = p.team_id;
        });

        const playerHistoryById = new Map();
        async function getPlayerFixtureHistory(playerId) {
            if (!playerHistoryById.has(playerId)) {
                playerHistoryById.set(playerId, (async () => {
                    const response = await fetch(
                        `https://fantasy.premierleague.com/api/element-summary/${playerId}/`
                    );
                    if (!response.ok) {
                        throw new Error(`Player history request failed: ${response.status}`);
                    }
                    const summary = await response.json();
                    return new Map(summary.history.map((match) => [match.fixture, match]));
                })());
            }
            return playerHistoryById.get(playerId);
        }

        for (const gw of gameweeks) {
            console.log(`\n--- Gameweek ${gw} ---`);

            // Fetch live stats for GW
            const liveData = await fetch(
                `https://fantasy.premierleague.com/api/event/${gw}/live/`
            ).then(r => r.json());

            for (const player of liveData.elements) {
                const stats = player.stats;
                const pbId = fplToPbMap[player.id];
                if (!pbId) {
                    console.warn(`Skipping FPL player ${player.id} — not in PocketBase`);
                    continue;
                }

                for (const explain of player.explain) {
                    const fixture = fixturesById.get(explain.fixture);
                    const playerTeamId = fplToTeamMap[player.id];
                    let opponentTeamId;
                    let wasHome;
                    if (fixture && playerTeamId != null) {
                        if (fixture.team_h === playerTeamId) {
                            opponentTeamId = fixture.team_a;
                            wasHome = true;
                        } else if (fixture.team_a === playerTeamId) {
                            opponentTeamId = fixture.team_h;
                            wasHome = false;
                        }
                    }

                    if (opponentTeamId == null || wasHome === undefined) {
                        try {
                            const history = await getPlayerFixtureHistory(player.id);
                            const historicalFixture = history.get(explain.fixture);
                            if (
                                historicalFixture?.opponent_team == null ||
                                typeof historicalFixture.was_home !== "boolean"
                            ) {
                                console.warn(
                                    `Skipping FPL player ${player.id}, fixture ${explain.fixture} — no historical opponent data`
                                );
                                continue;
                            }
                            opponentTeamId = historicalFixture.opponent_team;
                            wasHome = historicalFixture.was_home;
                        } catch (err) {
                            console.warn(
                                `Skipping FPL player ${player.id}, fixture ${explain.fixture} — unable to load history: ${err.message}`
                            );
                            continue;
                        }
                    }

                    const record = {
                        player: pbId,
                        fixture_id: explain.fixture,
                        opponent_team_id: opponentTeamId,
                        was_home: wasHome,
                        gameweek: gw,
                        minutes: stats.minutes ?? 0,
                        goals_scored: stats.goals_scored ?? 0,
                        assists: stats.assists ?? 0,
                        clean_sheets: stats.clean_sheets ?? 0,
                        goals_conceded: stats.goals_conceded ?? 0,
                        bonus: stats.bonus ?? 0,
                        yellow_cards: stats.yellow_cards ?? 0,
                        red_cards: stats.red_cards ?? 0,
                        saves: stats.saves ?? 0,
                        expected_goals: Number(stats.expected_goals) ?? 0,
                        expected_assists: Number(stats.expected_assists) ?? 0,
                        defensive_contribution: stats.defensive_contribution ?? 0, // FPL field
                    };

                    await upsertMatchStat(record);
                }
            }
        }

        console.log("\nIngestion completed ✅");
    } catch (err) {
        console.error("Error during ingestion:", err);
        process.exitCode = 1;
    }
}

ingest();