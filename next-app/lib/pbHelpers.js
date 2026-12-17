// lib/pbHelpers.js
import { pb } from "./pb";

export async function getTeamsMap() {
    const teams = await pb.collection("teams").getFullList();
    // Create a map: team_id -> three-letter team code
    const map = {};
    teams.forEach((t) => {
        map[t.team_id] = t.short_name;
    });
    return map;
}