"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Grid } from "gridjs-react";
import { pb } from "@/lib/pb";
import { getTeamsMap } from "@/lib/pbHelpers";

// Custom hook to load all players once and map FPL ID -> PocketBase ID
function usePlayersMap() {
    const [playersMap, setPlayersMap] = useState({}); // fpl_id -> pb_id

    useEffect(() => {
        async function fetchPlayers() {
            try {
                const allPlayers = await pb.collection("players").getFullList();
                const map = {};
                allPlayers.forEach(p => {
                    map[p.player_id] = p.id;
                });
                setPlayersMap(map);
            } catch (err) {
                console.error("Failed to load players:", err);
            }
        }
        fetchPlayers();
    }, []);

    return playersMap;
}

export default function PlayerDetailPage() {
    const { id: fplPlayerId } = useParams(); // FPL ID from URL
    const playersMap = usePlayersMap();
    const [player, setPlayer] = useState(null);
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [teamsMap, setTeamsMap] = useState({});

    useEffect(() => {
        async function fetchTeams() {
            const map = await getTeamsMap();
            setTeamsMap(map);
        }
        fetchTeams();
    }, []);

    useEffect(() => {
        async function fetchPlayerStats() {
            // only run if we have both maps ready
            if (!playersMap || !playersMap[fplPlayerId]) return;
            if (!teamsMap || !Object.keys(teamsMap).length) return;

            const pbId = playersMap[fplPlayerId];

            try {
                const playerRecord = await pb.collection("players").getOne(pbId);
                setPlayer(playerRecord);

                const matchStats = await pb.collection("player_match_stats").getFullList({
                    filter: `player="${pbId}"`,
                    sort: "-gameweek",
                });

                const formattedRows = matchStats.map((m) => [
                    m.gameweek,
                    m.minutes,
                    m.goals_scored,
                    m.assists,
                    m.clean_sheets,
                    m.goals_conceded,
                    m.bonus,
                    m.yellow_cards,
                    m.red_cards,
                    m.saves,
                    m.expected_goals,
                    m.expected_assists,
                    m.defensive_contribution,
                ]);

                setRows(formattedRows);
            } catch (err) {
                console.error("Error fetching player stats:", err);
            } finally {
                setLoading(false); // always mark loading as false
            }
        }

        fetchPlayerStats();
    }, [playersMap, fplPlayerId, teamsMap]);

    if (!player) {
        return (
            <div className="container p-5">
                <Link href="/" className="button is-light mb-4">Back to players</Link>
                <div>Loading player...</div>
            </div>
        );
    }
    return (
        <div className="container p-5">
            <Link href="/" className="button is-light mb-4">Back to players</Link>
            <h1 className="title is-3 has-text-info">{player.web_name}</h1>
            <p>
                Team: {teamsMap[player.team_id] || player.team_id} | Position: {["GK", "DEF", "MID", "FW"][player.position - 1]}
            </p>

            <div className="player-stats-grid">
                <Grid
                    data={rows}
                    columns={[
                        "GW",
                        "Minutes",
                        "Goals",
                        "Assists",
                        "CS",
                        "GC",
                        "Bonus",
                        "YC",
                        "RC",
                        "Saves",
                        "xG",
                        "xA",
                        "DC",
                    ]}
                    style={{ td: { padding: "8px" } }}
                    fixedHeader={true}
                    loading={loading}
                />
            </div>
        </div>
    );
}