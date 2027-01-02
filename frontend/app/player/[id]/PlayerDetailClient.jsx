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
    const [expanded, setExpanded] = useState(false);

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
                        m.bonus,
                        Number(m.expected_goals ?? 0).toFixed(2),
                        Number(m.expected_assists ?? 0).toFixed(2),
                        m.defensive_contribution,
                    ];
                });

                setRows(weeklyRows);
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
    const apps = rows.filter((row) => Number(row[2]) > 0).length;
    const points = player.total_points ?? 0;
    const pointsPerAppearance = apps === 0
        ? 0
        : Number(points) / apps;
    const statusInfo = {
        a: { label: "Fit", className: "statusFit" },
        d: { label: "Doubtful", className: "statusDoubtful" },
        i: { label: "Injured", className: "statusInjured" },
        s: { label: "Suspended", className: "statusSuspended" },
        u: { label: "Unavailable", className: "statusUnavailable" },
        n: { label: "Not in squad", className: "statusUnavailable" },
    };
    const distinctGameweeks = [...new Set(rows.map((row) => row[0]))]
        .sort((a, b) => b - a);
    const cutoff = distinctGameweeks.length > 5
        ? distinctGameweeks[4]
        : null;
    const visibleRows = expanded || cutoff == null
        ? rows
        : rows.filter((row) => row[0] >= cutoff);
    const summaryCards = [
        {
            label: "Points",
            value: points,
            sub: `${pointsPerAppearance.toFixed(1)} points per appearance`,
        },
        {
            label: "Form",
            value: Number(player.form ?? 0).toFixed(1),
            sub: "last 30 days",
        },
        {
            label: "Minutes",
            value: Number(player.minutes ?? 0).toLocaleString(),
            sub: `${apps} apps`,
        },
        {
            label: "Goals",
            value: player.goals_scored ?? 0,
            sub: `xG ${Number(player.expected_goals ?? 0).toFixed(2)}`,
        },
        {
            label: "Assists",
            value: player.assists ?? 0,
            sub: `xA ${Number(player.expected_assists ?? 0).toFixed(2)}`,
        },
        {
            label: "xG last 5",
            value: Number(player.expected_goals_last5 ?? 0).toFixed(2),
            sub: `xA L5 ${Number(player.expected_assists_last5 ?? 0).toFixed(2)}`,
        },
        {
            label: "Clean sheets",
            value: player.clean_sheets ?? 0,
            sub: `DC ${player.defensive_contribution ?? 0}`,
        },
        {
            label: "Bonus",
            value: player.bonus ?? 0,
            sub: "season total",
        },
    ];

    return (
        <main className="app-page">
            <header className={styles.playerPageSummary}>
                <h1 className="app-page-title">{player.web_name}</h1>
                <p className={styles.playerFullName}>
                    {[player.first_name, player.second_name].filter(Boolean).join(" ")}
                </p>
                <div className={styles.chipRow}>
                    <span className={styles.chip}>
                        {["GK", "DEF", "MID", "FW"][player.position - 1]}
                    </span>
                    <span className={styles.chip}>
                        {teamsMap[player.team_id] || player.team_id}
                    </span>
                    <span className={`${styles.chip} ${styles.priceChip}`}>
                        £{(Number(player.now_cost ?? 0) / 10).toFixed(1)}m
                    </span>
                    {statusInfo[player.status] && (
                        <span
                            className={`${styles.chip} ${styles[statusInfo[player.status].className]}`}
                        >
                            {statusInfo[player.status].label}
                        </span>
                    )}
                </div>
            </header>

            <section className={styles.summaryGrid} aria-label="Season summary">
                {summaryCards.map((card) => (
                    <article className={styles.summaryCard} key={card.label}>
                        <div className={styles.summaryLabel}>{card.label}</div>
                        <div className={styles.summaryValue}>{card.value}</div>
                        <div className={styles.summarySub}>{card.sub}</div>
                    </article>
                ))}
            </section>

            <div className={styles.gameweekLogHeader}>
                <h2>Gameweek log</h2>
                <p>
                    {expanded
                        ? "All gameweeks"
                        : "Last 5 gameweeks · most recent first"}
                </p>
            </div>

            <p className="mobile-scroll-hint">Swipe horizontally to see more stats</p>
            <div className={styles.playerStatsGrid}>
                <Grid
                    key={expanded ? "all" : "last5"}
                    data={visibleRows}
                    columns={[
                        "GW",
                        "Opponent",
                        "min",
                        "G",
                        "A",
                        "CS",
                        "B",
                        "xG",
                        "xA",
                        "DC",
                    ]}
                    style={{ td: { padding: "8px" } }}
                    fixedHeader={true}
                    loading={loading}
                />
            </div>
            {distinctGameweeks.length > 5 && (
                <button
                    type="button"
                    className={styles.toggleButton}
                    aria-expanded={expanded}
                    onClick={() => setExpanded((current) => !current)}
                >
                    {expanded ? "Show last 5 gameweeks" : "Show all gameweeks"}
                </button>
            )}
        </main>
    );
}