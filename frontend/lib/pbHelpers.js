// lib/pbHelpers.js
import { pb } from "./pb";

export async function getTeamsMap(options = {}) {
    const teams = await pb.collection("teams").getFullList(options);
    // Create a map: team_id -> three-letter team code
    const map = {};
    teams.forEach((t) => {
        map[t.team_id] = t.short_name;
    });
    return map;
}