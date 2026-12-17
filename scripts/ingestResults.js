import { pb } from "../next-app/lib/pb.js";

// Upsert function using composite unique index (player + fixture_id)
async function upsertMatchStat(data) {
    try {
        const existing = await pb
            .collection("player_match_stats")
            .getFirstListItem(`player="${data.player}" && fixture_id=${data.fixture_id}`);
        await pb.collection("player_match_stats").update(existing.id, data);
        console.log("Updated:", data.player, "fixture:", data.fixture_id);
    } catch (err) {
        await pb.collection("player_match_stats").create(data);
        console.log("Created:", data.player, "fixture:", data.fixture_id);
    }
}

// Main ingestion
async function ingest() {
    try {
        // Get current GW from bootstrap
        const bootstrap = await fetch(
            "https://fantasy.premierleague.com/api/bootstrap-static/"
        ).then(r => r.json());
        const currentGW = bootstrap.events.find(e => e.is_current)?.id || 38;

        const players = await pb.collection("players").getFullList();
        const fplToPbMap = {};
        players.forEach(p => {
            fplToPbMap[p.player_id] = p.id; // player_id is FPL ID in PB
        });

        for (let gw = 1; gw <= 15; gw++) {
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
                    const record = {
                        player: pbId,
                        fixture_id: explain.fixture,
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

                    await pb.collection("player_match_stats").create(record);
                }
            }
        }

        console.log("\nIngestion completed ✅");
    } catch (err) {
        console.error("Error during ingestion:", err);
    }
}

ingest();