// scripts/ingestBootstrap.js
import { pb } from "../next-app/lib/pb.js";

async function ingestBootstrap() {
    const res = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/");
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