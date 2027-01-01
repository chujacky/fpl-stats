import { pb } from "./pb.js";
import {
    getCurrentGameweek,
    getLatestFinishedGameweek,
    getTargetGameweeks,
} from "./fplGameweeks.js";
import { authenticatePocketBaseSuperuser } from "./authenticatePocketBaseSuperuser.js";
import { runConcurrent, syncRecords } from "./pocketbaseSync.js";

const BACKFILL = process.argv.includes("--backfill") ||
    process.env.BACKFILL_RESULTS === "true";

function statsRecord(base, stats) {
    return {
        ...base,
        minutes: stats.minutes ?? 0,
        goals_scored: stats.goals_scored ?? 0,
        assists: stats.assists ?? 0,
        clean_sheets: stats.clean_sheets ?? 0,
        goals_conceded: stats.goals_conceded ?? 0,
        bonus: stats.bonus ?? 0,
        yellow_cards: stats.yellow_cards ?? 0,
        red_cards: stats.red_cards ?? 0,
        saves: stats.saves ?? 0,
        expected_goals: Number(stats.expected_goals) || 0,
        expected_assists: Number(stats.expected_assists) || 0,
        defensive_contribution: stats.defensive_contribution ?? 0,
    };
}

async function ingest() {
    const startedAt = Date.now();
    await authenticatePocketBaseSuperuser();

    const bootstrapResponse = await fetch(
        "https://fantasy.premierleague.com/api/bootstrap-static/"
    );
    if (!bootstrapResponse.ok) {
        throw new Error(`Bootstrap request failed: ${bootstrapResponse.status}`);
    }
    const bootstrap = await bootstrapResponse.json();

    // Normal runs refresh the live current gameweek plus the latest
    // finished one (final bonus/data_checked corrections). Backfill
    // reprocesses every finished gameweek plus the current one.
    let gameweeks;
    if (BACKFILL) {
        const latestFinished = getLatestFinishedGameweek(bootstrap.events);
        gameweeks = Array.from({ length: latestFinished }, (_, index) => index + 1);
        for (const gw of getTargetGameweeks(bootstrap.events)) {
            if (!gameweeks.includes(gw)) gameweeks.push(gw);
        }
        console.log(`Backfilling gameweeks: ${gameweeks.join(", ")}`);
    } else {
        gameweeks = getTargetGameweeks(bootstrap.events);
        console.log(`Updating gameweeks: ${gameweeks.join(", ")}`);
    }
    if (gameweeks.length === 0) {
        console.log("No gameweek to update yet");
        return;
    }

    const fixturesResponse = await fetch("https://fantasy.premierleague.com/api/fixtures/");
    if (!fixturesResponse.ok) {
        throw new Error(`Fixtures request failed: ${fixturesResponse.status}`);
    }
    const fixtures = await fixturesResponse.json();
    const fixturesById = new Map(fixtures.map((fixture) => [fixture.id, fixture]));

    const minGameweek = Math.min(...gameweeks);
    const [players, existingStats] = await Promise.all([
        pb.collection("players").getFullList(),
        pb.collection("player_match_stats").getFullList({
            filter: `gameweek >= ${minGameweek}`,
        }),
    ]);
    const fplToPbMap = new Map(players.map((p) => [p.player_id, p.id]));
    const fplToTeamMap = new Map(players.map((p) => [p.player_id, p.team_id]));
    const existingByKey = new Map(
        existingStats.map((row) => [`${row.player}|${row.fixture_id}`, row])
    );

    // Per-fixture history is only needed when the fixture list can't
    // tell us the opponent (transferred players) or for double
    // gameweeks, where live stats are aggregated across both fixtures
    // and must be split per fixture.
    const playerHistoryById = new Map();
    function getPlayerFixtureHistory(playerId) {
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
        const liveResponse = await fetch(
            `https://fantasy.premierleague.com/api/event/${gw}/live/`
        );
        if (!liveResponse.ok) {
            throw new Error(`Live GW ${gw} request failed: ${liveResponse.status}`);
        }
        const liveData = await liveResponse.json();

        const records = [];
        const historyJobs = [];

        for (const player of liveData.elements) {
            const pbId = fplToPbMap.get(player.id);
            if (!pbId) {
                console.warn(`Skipping FPL player ${player.id} — not in PocketBase`);
                continue;
            }
            const isDoubleGameweek = player.explain.length > 1;

            for (const explain of player.explain) {
                const fixture = fixturesById.get(explain.fixture);
                const playerTeamId = fplToTeamMap.get(player.id);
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

                const base = {
                    player: pbId,
                    fixture_id: explain.fixture,
                    gameweek: gw,
                };

                if (isDoubleGameweek || opponentTeamId == null || wasHome === undefined) {
                    historyJobs.push(async () => {
                        try {
                            const history = await getPlayerFixtureHistory(player.id);
                            const match = history.get(explain.fixture);
                            if (!match) {
                                console.warn(
                                    `Skipping FPL player ${player.id}, fixture ${explain.fixture} — no history row`
                                );
                                return;
                            }
                            records.push(statsRecord({
                                ...base,
                                opponent_team_id: match.opponent_team,
                                was_home: match.was_home,
                            }, isDoubleGameweek ? match : player.stats));
                        } catch (err) {
                            console.warn(
                                `Skipping FPL player ${player.id}, fixture ${explain.fixture} — ${err.message}`
                            );
                        }
                    });
                } else {
                    records.push(statsRecord({
                        ...base,
                        opponent_team_id: opponentTeamId,
                        was_home: wasHome,
                    }, player.stats));
                }
            }
        }

        await runConcurrent(historyJobs, 10, (job) => job());

        const result = await syncRecords(
            pb,
            "player_match_stats",
            records,
            existingByKey,
            (record) => `${record.player}|${record.fixture_id}`
        );
        console.log(
            `GW ${gw}: ${result.written} written / ${result.unchanged} unchanged`
        );
    }

    const currentGameweek = getCurrentGameweek(bootstrap.events);
    let latestFinishedGameweek;
    try {
        latestFinishedGameweek = getLatestFinishedGameweek(bootstrap.events);
    } catch {
        latestFinishedGameweek = 0;
    }
    const currentHasStarted = currentGameweek != null &&
        fixtures.some((fixture) =>
            fixture.event === currentGameweek && fixture.started
        );
    const anchorGameweek = currentHasStarted
        ? currentGameweek
        : latestFinishedGameweek;

    if (anchorGameweek !== 0) {
        const windowStart = Math.max(1, anchorGameweek - 4);
        const rollingRows = await pb.collection("player_match_stats").getFullList({
            filter: `gameweek >= ${windowStart} && gameweek <= ${anchorGameweek}`,
        });
        const totalsByPlayer = new Map(
            players.map((player) => [player.id, {
                minutes: 0,
                expected_goals: 0,
                expected_assists: 0,
            }])
        );

        for (const row of rollingRows) {
            const totals = totalsByPlayer.get(row.player);
            if (!totals) {
                continue;
            }
            totals.minutes += Number(row.minutes) || 0;
            totals.expected_goals += Number(row.expected_goals) || 0;
            totals.expected_assists += Number(row.expected_assists) || 0;
        }

        const rollingRecords = players.map((player) => {
            const totals = totalsByPlayer.get(player.id);
            const expectedGoals = Number(totals.expected_goals.toFixed(2));
            const expectedAssists = Number(totals.expected_assists.toFixed(2));
            const expectedGoalInvolvements =
                Number((totals.expected_goals + totals.expected_assists).toFixed(2));
            const expectedGoalsPer90 = totals.minutes === 0
                ? 0
                : Number((totals.expected_goals / totals.minutes * 90).toFixed(2));
            const expectedAssistsPer90 = totals.minutes === 0
                ? 0
                : Number((totals.expected_assists / totals.minutes * 90).toFixed(2));

            return {
                player_id: player.player_id,
                minutes_last5: totals.minutes,
                expected_goals_last5: expectedGoals,
                expected_assists_last5: expectedAssists,
                expected_goal_involvements_last5: expectedGoalInvolvements,
                expected_goals_per90_last5: expectedGoalsPer90,
                expected_assists_per90_last5: expectedAssistsPer90,
            };
        });
        const existingPlayersByKey = new Map(
            players.map((player) => [player.player_id, player])
        );
        const rollingResult = await syncRecords(
            pb,
            "players",
            rollingRecords,
            existingPlayersByKey,
            (record) => record.player_id
        );
        console.log(
            `Last5 GW${windowStart}-${anchorGameweek}: ${rollingResult.written} written / ${rollingResult.unchanged} unchanged`
        );
    }

    console.log(
        `Ingestion completed in ${((Date.now() - startedAt) / 1000).toFixed(1)}s ✅`
    );
}

ingest().catch((err) => {
    console.error("Error during ingestion:", err);
    process.exitCode = 1;
});
