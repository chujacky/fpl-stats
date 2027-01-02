"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { h } from "gridjs";
import { Grid } from "gridjs-react";
import { pb } from "@/lib/pb";
import { getTeamsMap } from "@/lib/pbHelpers";
import styles from "./page.module.css";

const SORT_COLUMNS = [
    { key: "cost", label: "Price", index: 3, numeric: true },
    { key: "minutes", label: "Minutes", index: 4, numeric: true },
    { key: "form", label: "Form", index: 5, numeric: true },
    { key: "points", label: "Points", index: 6, numeric: true },
    { key: "goals", label: "Goals", index: 7, numeric: true },
    { key: "assists", label: "Assists", index: 8, numeric: true },
    { key: "xg", label: "Expected goals", index: 9, numeric: true },
    { key: "xa", label: "Expected assists", index: 10, numeric: true },
    { key: "xgLast5", label: "xG last 5", index: 11, numeric: true },
    { key: "xaLast5", label: "xA last 5", index: 12, numeric: true },
    { key: "dc", label: "DC", index: 13, numeric: true },
    { key: "cleanSheets", label: "CS", index: 14, numeric: true },
    { key: "bonus", label: "B", index: 15, numeric: true },
];

export default function PlayersTable() {
    const router = useRouter();
    const [players, setPlayers] = useState([]);
    const [rows, setRows] = useState([]);
    const [teamsMap, setTeamsMap] = useState({});
    const [selectedPosition, setSelectedPosition] = useState("all");
    const [selectedTeam, setSelectedTeam] = useState("all");
    const [selectedSort, setSelectedSort] = useState("points");
    const [loading, setLoading] = useState(true);
    const gridRef = useRef(null);

    const positionMap = ["GK", "DEF", "MID", "FW"];

    useEffect(() => {
        async function fetchData() {
            try {
                const [teamMap, playersData] = await Promise.all([
                    getTeamsMap(),
                    pb.collection("players").getFullList({
                        filter: 'status != "u"',
                        sort: "-total_points"
                    }),
                ]);

                setTeamsMap(teamMap);
                setPlayers(playersData);
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        }

        fetchData();
    }, []);

    // Recompute rows whenever filters change
    useEffect(() => {
        const filtered = players.filter((p) => {
            const positionMatch =
                selectedPosition === "all" ||
                p.position === Number(selectedPosition);

            const teamMatch =
                selectedTeam === "all" ||
                p.team_id === Number(selectedTeam);

            return positionMatch && teamMatch;
        });

        const formattedRows = filtered.map((p) => [
            p.web_name,
            teamsMap[p.team_id] || "Unknown",
            positionMap[p.position - 1],
            p.now_cost / 10,
            p.minutes ?? 0,
            p.form ?? 0,
            p.total_points ?? 0,
            p.goals_scored ?? 0,
            p.assists ?? 0,
            p.expected_goals ?? 0,
            p.expected_assists ?? 0,
            p.expected_goals_last5 ?? 0,
            p.expected_assists_last5 ?? 0,
            p.defensive_contribution ?? 0,
            p.clean_sheets ?? 0,
            p.bonus ?? 0,
            p.player_id
        ]);

        const sortColumn = SORT_COLUMNS.find(({ key }) => key === selectedSort);
        if (sortColumn) {
            formattedRows.sort((a, b) => {
                const left = a[sortColumn.index];
                const right = b[sortColumn.index];

                if (sortColumn.numeric) {
                    return Number(right ?? 0) - Number(left ?? 0);
                }

                return String(right ?? "").localeCompare(String(left ?? ""), undefined, {
                    numeric: true,
                    sensitivity: "base",
                });
            });
        }

        setRows(formattedRows);
    }, [players, selectedPosition, selectedTeam, selectedSort, teamsMap]);

    useEffect(() => {
        const gridjsInstance = gridRef.current.getInstance();
        const handler = (e, row) => {
            // get the last column (fplid)
            const fplId = row.cells[row.cells.length - 1].data;

            console.log("Navigate to player:", fplId);

            router.push(`/player/${fplId}`);
        };

        gridjsInstance.on("rowClick", handler);
    }, [router]);



    return (
        <main className="app-page">
            <h1 className={`app-page-title ${styles.playersPageTitle}`}>Players Stats</h1>

            {/* FILTERS */}
            <div className={styles.playerFilters}>

                {/* Position Filter */}
                <div>
                    <label className="label">Position</label>
                    <div className="select">
                        <select
                            value={selectedPosition}
                            onChange={(e) => setSelectedPosition(e.target.value)}
                        >
                            <option value="all">All</option>
                            <option value="1">GK</option>
                            <option value="2">DEF</option>
                            <option value="3">MID</option>
                            <option value="4">FW</option>
                        </select>
                    </div>
                </div>

                {/* Team Filter */}
                <div>
                    <label className="label">Team</label>
                    <div className="select">
                        <select
                            value={selectedTeam}
                            onChange={(e) => setSelectedTeam(e.target.value)}
                        >
                            <option value="all">All</option>
                            {Object.entries(teamsMap)
                                .sort((a, b) => a[1].localeCompare(b[1]))
                                .map(([id, name]) => (
                                    <option key={id} value={id}>
                                        {name}
                                    </option>
                                ))}
                        </select>
                    </div>
                </div>

                {/* Sort Order */}
                <div className={styles.playerFilterSort}>
                    <label className="label">Sort by (descending)</label>
                    <div className="select">
                        <select
                            value={selectedSort}
                            onChange={(e) => setSelectedSort(e.target.value)}
                        >
                            {SORT_COLUMNS.map(({ key, label }) => (
                                <option key={key} value={key}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* GRID */}
            <p className="mobile-scroll-hint">Swipe horizontally to see more stats</p>
            <div className={styles.playersGrid}>
                <Grid
                    ref={gridRef}
                    data={rows}
                    columns={[
                        {
                            name: "Player",
                            formatter: (name, row) => h(
                                "div",
                                { className: styles.playerNameCell },
                                h("span", { className: styles.playerNameMain }, name),
                                h(
                                    "span",
                                    { className: styles.playerNameMeta },
                                    `${row.cells[1].data} · ${row.cells[2].data}`
                                )
                            ),
                        },
                        { name: "Team", hidden: true },
                        { name: "Pos", hidden: true },
                        {
                            name: "Price",
                            formatter: (cost) => `£${Number(cost).toFixed(1)}`,
                        },
                        "Mins",
                        "Form",
                        "Points",
                        "G",
                        "A",
                        "xG",
                        "xA",
                        {
                            name: "xG L5",
                            formatter: (value) => Number(value).toFixed(2),
                        },
                        {
                            name: "xA L5",
                            formatter: (value) => Number(value).toFixed(2),
                        },
                        "DC",
                        "CS",
                        "B",
                        { name: "fplid", hidden: true }
                    ]}
                    search={true}
                    sort={false}
                    language={{
                        search: {
                            placeholder: "Find a player",
                        },
                        noRecordsFound: loading
                            ? "Loading players..."
                            : "No matching records found",
                    }}
                    pagination={{
                        enabled: true,
                        limit: 20,
                    }}
                    className={{
                        td: styles.playersGridCell,
                    }}
                    style={{
                        td: {
                            padding: "10px"
                        },
                        th: {
                            padding: "10px"
                        },
                    }}
                    resizable={true}
                />
            </div>
        </main>
    );
}