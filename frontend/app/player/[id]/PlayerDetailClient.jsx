"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Grid } from "gridjs-react";
import { pb } from "@/lib/pb";
import { getTeamsMap } from "@/lib/pbHelpers";
import styles from "./page.module.css";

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

export default function PlayerDetailClient() {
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

                const weeklyRows = matchStats.map((m) => {
                    const opponent = teamsMap[m.opponent_team_id];
                    return [
                        m.gameweek,
                        opponent ? `${opponent} (${m.was_home ? "H" : "A"})` : "—",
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
                    ];
                });

                const totals = weeklyRows.reduce(
                    (sums, row) =>
                        sums.map((sum, index) => {
                            const value = Number(row[index + 2]);
                            return sum + (Number.isFinite(value) ? value : 0);
                        }),
                    Array(12).fill(0)
                );
                const totalRow = [
                    "Total",
                    "",
                    ...totals.map((total, index) =>
                        index === 9 || index === 10 ? total.toFixed(2) : total
                    ),
                ];

                const formattedRows = [...weeklyRows, totalRow];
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
            <main className="app-page">
                <div className={styles.playerPageLoading}>Loading player...</div>
            </main>
        );
    }
    return (
        <main className="app-page">
            <header className={styles.playerPageSummary}>
                <h1 className="app-page-title">{player.web_name}</h1>
                <p>
                    Team: {teamsMap[player.team_id] || player.team_id} | Position: {["GK", "DEF", "MID", "FW"][player.position - 1]}
                </p>
            </header>

            <p className="mobile-scroll-hint">Swipe horizontally to see more stats</p>
            <div className={styles.playerStatsGrid}>
                <Grid
                    data={rows}
                    columns={[
                        "GW",
                        "Opponent",
                        "min",
                        "G",
                        "A",
                        "CS",
                        "GC",
                        "B",
                        "YC",
                        "RC",
                        "S",
                        "xG",
                        "xA",
                        "DC",
                    ]}
                    style={{ td: { padding: "8px" } }}
                    fixedHeader={true}
                    loading={loading}
                />
            </div>
        </main>
    );
}