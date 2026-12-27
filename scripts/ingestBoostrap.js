// scripts/ingestBootstrap.js
import { pb } from "../frontend/lib/pb.js";
import { authenticatePocketBaseSuperuser } from "./authenticatePocketBaseSuperuser.js";
import { syncRecords } from "./pocketbaseSync.js";

async function ingestBootstrap() {
    const startedAt = Date.now();
    await authenticatePocketBaseSuperuser();

    const res = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/");
    if (!res.ok) {
        throw new Error(`FPL bootstrap request failed: ${res.status}`);
    }
    const data = await res.json();

    // Preload existing records once and diff in memory; only changed
    // players are written, with bounded concurrency.
    const [existingPlayers, existingTeams] = await Promise.all([
        pb.collection("players").getFullList(),
        pb.collection("teams").getFullList(),
    ]);

    const playerRecords = data.elements.map((player) => ({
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
    }));

    const playersByFplId = new Map(
        existingPlayers.map((player) => [player.player_id, player])
    );
    const playerResult = await syncRecords(
        pb, "players", playerRecords, playersByFplId, (record) => record.player_id
    );

    const teamRecords = data.teams.map((team) => ({
        team_id: team.id,
        name: team.name,
        short_name: team.short_name,
    }));
    const teamsByFplId = new Map(
        existingTeams.map((team) => [team.team_id, team])
    );
    const teamResult = await syncRecords(
        pb, "teams", teamRecords, teamsByFplId, (record) => record.team_id
    );

    console.log(
        `Bootstrap ingested in ${((Date.now() - startedAt) / 1000).toFixed(1)}s: `
        + `players ${playerResult.written} written / ${playerResult.unchanged} unchanged, `
        + `teams ${teamResult.written} written / ${teamResult.unchanged} unchanged`
    );
}

ingestBootstrap().catch((err) => {
    console.error("Error during bootstrap ingestion:", err);
    process.exitCode = 1;
});
