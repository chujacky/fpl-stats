"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Grid, _ } from "gridjs-react";
import Link from "next/link";
import { pb } from "@/lib/pb";
import { getTeamsMap } from "@/lib/pbHelpers";

const SORT_COLUMNS = [
    { key: "cost", label: "Cost", index: 3, numeric: true },
    { key: "points", label: "Points", index: 6, numeric: true },
    { key: "form", label: "Form", index: 7, numeric: true },
    { key: "dc", label: "Defensive contribution", index: 8, numeric: true },
    { key: "xg", label: "Expected goals", index: 9, numeric: true },
    { key: "xa", label: "Expected assists", index: 10, numeric: true },
    { key: "cleanSheets", label: "Clean sheets", index: 11, numeric: true },
    { key: "bonus", label: "Bonus", index: 12, numeric: true },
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
    const selectedSortColumn = SORT_COLUMNS.find(({ key }) => key === selectedSort);
    const hasHiddenSelectedSortColumn =
        selectedSortColumn && selectedSortColumn.index !== 3 && selectedSortColumn.index !== 6;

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
            p.goals_scored ?? 0,
            p.assists ?? 0,
            p.total_points ?? 0,
            p.form ?? 0,
            p.defensive_contribution ?? 0,
            p.expected_goals ?? 0,
            p.expected_assists ?? 0,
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
        <div className="container p-5">
            <div className="players-page-heading">
                <h1 className="title is-3 has-text-info">FPL Players</h1>
                <Link href="/compare" className="button compare-nav-link">
                    Compare players
                </Link>
            </div>

            {/* FILTERS */}
            <div className="player-filters">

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
                <div className="player-filter-sort">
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
            <div
                className={`players-grid${hasHiddenSelectedSortColumn ? " has-selected-sort-column" : ""}`}
                data-sort-column={selectedSortColumn ? selectedSortColumn.index + 1 : undefined}
            >
                <Grid
                    ref={gridRef}
                    data={rows}
                    columns={[
                        "Name",
                        "Team",
                        "Pos",
                        "Cost",
                        "G",
                        "A",
                        "Points",
                        "Form",
                        "DC",
                        "xG",
                        "xA",
                        "CS",
                        "Bonus",
                        { name: "fplid", hidden: true }
                    ]}
                    search={true}
                    sort={false}
                    pagination={{
                        enabled: true,
                        limit: 10,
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
        </div>
    );
}