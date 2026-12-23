// scripts/ingestBootstrap.js
import { pb } from "../frontend/lib/pb.js";
import { authenticatePocketBaseSuperuser } from "./authenticatePocketBaseSuperuser.js";

async function ingestBootstrap() {
    await authenticatePocketBaseSuperuser();

    const res = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/");
    if (!res.ok) {
        throw new Error(`FPL bootstrap request failed: ${res.status}`);
    }
    const data = await res.json();

    // Ingest players
    for (const player of data.elements) {
        const player_data = {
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
        };

        try {
            // find by unique field
            const existing = await pb
                .collection("players")
                .getFirstListItem(`player_id="${player_data.player_id}"`);

            await pb.collection("players").update(existing.id, player_data);
        } catch (err) {
            // if not found → create
            await pb.collection("players").create(player_data);
        }

    }

    // Ingest teams
    for (const team of data.teams) {
        try {
            await pb.collection("teams").create({
                team_id: team.id,
                name: team.name,
                short_name: team.short_name
            });
        } catch (e) {
            // ignore duplicates
        }
    }

    console.log("Bootstrap data ingested!");
}

ingestBootstrap();