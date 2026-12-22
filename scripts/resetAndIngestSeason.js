import { pb } from "../next-app/lib/pb.js";
import { getLatestFinishedGameweek } from "./fplGameweeks.js";
import { authenticatePocketBaseSuperuser } from "./authenticatePocketBaseSuperuser.js";

async function clearCollection(name) {
    const records = await pb.collection(name).getFullList();

    for (const record of records) {
        await pb.collection(name).delete(record.id);
    }

    console.log(`Cleared ${records.length} ${name} records`);
}

async function resetSeasonData() {
    // Delete dependent match records before deleting players.
    await clearCollection("player_match_stats");
    await clearCollection("players");
    await clearCollection("teams");
}

async function fetchBootstrap() {
    const response = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/");
    if (!response.ok) {
        throw new Error(`Bootstrap request failed: ${response.status}`);
    }

    const data = await response.json();
    if (!Array.isArray(data.teams) || !Array.isArray(data.elements)) {
        throw new Error("FPL bootstrap response is missing teams or players");
    }

    return data;
}

async function ingestBootstrap(data) {
    for (const team of data.teams) {
        await pb.collection("teams").create({
            team_id: team.id,
            name: team.name,
            short_name: team.short_name,
        });
    }

    for (const player of data.elements) {
        await pb.collection("players").create({
            player_id: player.id,
            first_name: player.first_name,
            second_name: player.second_name,
            web_name: player.web_name,
            team_id: player.team,
            position: player.element_type,
            goals_scored: player.goals_scored ?? 0,
            assists: player.assists ?? 0,
            minutes: player.minutes ?? 0,
            yellow_cards: player.yellow_cards ?? 0,
            red_cards: player.red_cards ?? 0,
            saves: player.saves ?? 0,
            now_cost: player.now_cost,
            status: player.status,
            total_points: player.total_points,
            bonus: player.bonus,
            defensive_contribution: player.defensive_contribution,
            expected_goals: player.expected_goals,
            expected_assists: player.expected_assists,
            clean_sheets: player.clean_sheets,
            form: player.form,
        });
    }

    console.log(`Ingested ${data.teams.length} teams and ${data.elements.length} players`);
}

async function ingestMatchStats(endGameweek) {
    const players = await pb.collection("players").getFullList();
    const fplToPbMap = new Map(
        players.map((player) => [player.player_id, player.id])
    );

    let created = 0;

    for (let gameweek = 1; gameweek <= endGameweek; gameweek++) {
        const response = await fetch(
            `https://fantasy.premierleague.com/api/event/${gameweek}/live/`
        );
        if (!response.ok) {
            throw new Error(`Gameweek ${gameweek} request failed: ${response.status}`);
        }

        const liveData = await response.json();

        for (const player of liveData.elements) {
            const pbPlayerId = fplToPbMap.get(Number(player.id));
            if (!pbPlayerId) {
                console.warn(`Skipping FPL player ${player.id}: no PocketBase player record`);
                continue;
            }

            for (const explanation of player.explain) {
                await pb.collection("player_match_stats").create({
                    player: pbPlayerId,
                    fixture_id: explanation.fixture,
                    gameweek,
                    minutes: player.stats.minutes ?? 0,
                    goals_scored: player.stats.goals_scored ?? 0,
                    assists: player.stats.assists ?? 0,
                    clean_sheets: player.stats.clean_sheets ?? 0,
                    goals_conceded: player.stats.goals_conceded ?? 0,
                    bonus: player.stats.bonus ?? 0,
                    yellow_cards: player.stats.yellow_cards ?? 0,
                    red_cards: player.stats.red_cards ?? 0,
                    saves: player.stats.saves ?? 0,
                    expected_goals: Number(player.stats.expected_goals) || 0,
                    expected_assists: Number(player.stats.expected_assists) || 0,
                    defensive_contribution: player.stats.defensive_contribution ?? 0,
                });
                created++;
            }
        }

        console.log(`Ingested gameweek ${gameweek}`);
    }

    console.log(`Ingested ${created} player_match_stats records through GW ${endGameweek}`);
}

async function main() {
    const bootstrap = await fetchBootstrap();
    const latestFinishedGameweek = getLatestFinishedGameweek(bootstrap.events);
    console.log(`Latest finished gameweek from FPL API: ${latestFinishedGameweek}`);

    await authenticatePocketBaseSuperuser();
    await resetSeasonData();
    await ingestBootstrap(bootstrap);
    await ingestMatchStats(latestFinishedGameweek);
    console.log(`Current-season ingestion completed through GW ${latestFinishedGameweek}`);
}

main().catch((error) => {
    console.error("Season ingestion failed:", error);
    process.exitCode = 1;
});
