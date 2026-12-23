"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getTeamsMap } from "@/lib/pbHelpers";
import { pb } from "@/lib/pb";

const MAX_PLAYERS = 3;
const POSITIONS = ["GK", "DEF", "MID", "FW"];

const COMPARISON_STATS = [
    { label: "Price", format: (player) => `£${(Number(player.now_cost) / 10).toFixed(1)}m` },
    { label: "Points", key: "total_points" },
    { label: "Form", key: "form", decimals: 1 },
    { label: "Goals", key: "goals_scored" },
    { label: "Assists", key: "assists" },
    { label: "Minutes", key: "minutes" },
    { label: "Yellow cards", key: "yellow_cards" },
    { label: "Red cards", key: "red_cards" },
    { label: "Saves", key: "saves" },
    { label: "Bonus", key: "bonus" },
    { label: "Clean sheets", key: "clean_sheets" },
    { label: "xG", key: "expected_goals", decimals: 2 },
    { label: "xA", key: "expected_assists", decimals: 2 },
    { label: "Defensive contribution", key: "defensive_contribution" },
];

function formatStat(value, decimals = 0) {
    if (value == null || value === "") {
        return "—";
    }

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
        return String(value);
    }

    return decimals > 0 ? numericValue.toFixed(decimals) : numericValue.toLocaleString();
}

export default function ComparePlayersPage() {
    const [players, setPlayers] = useState([]);
    const [teamsMap, setTeamsMap] = useState({});
    const [selectedPlayers, setSelectedPlayers] = useState([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [teamError, setTeamError] = useState("");

    useEffect(() => {
        let isCurrent = true;

        async function loadData() {
            const [playersResult, teamsResult] = await Promise.allSettled([
                pb.collection("players").getFullList({
                    sort: "web_name",
                    requestKey: null,
                }),
                getTeamsMap({ requestKey: null }),
            ]);

            if (!isCurrent) {
                return;
            }

            if (playersResult.status === "fulfilled") {
                setPlayers(playersResult.value);
            } else {
                console.error("Failed to load comparison players:", playersResult.reason);
                setError("Could not load players. Check that PocketBase is available and try again.");
            }

            if (teamsResult.status === "fulfilled") {
                setTeamsMap(teamsResult.value);
            } else {
                console.error("Failed to load comparison teams:", teamsResult.reason);
                setTeamError("Team names could not be loaded; player stats are still available.");
            }

            setLoading(false);
        }

        loadData();

        return () => {
            isCurrent = false;
        };
    }, []);

    const suggestions = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        if (!query || selectedPlayers.length >= MAX_PLAYERS) {
            return [];
        }

        const selectedIds = new Set(selectedPlayers.map((player) => player.player_id));
        return players
            .filter((player) => !selectedIds.has(player.player_id))
            .filter((player) =>
                [player.web_name, player.first_name, player.second_name]
                    .filter(Boolean)
                    .some((name) => name.toLowerCase().includes(query))
            )
            .slice(0, 8);
    }, [players, searchTerm, selectedPlayers]);

    function addPlayer(player) {
        setSelectedPlayers((current) =>
            current.length < MAX_PLAYERS &&
            !current.some((selected) => selected.player_id === player.player_id)
                ? [...current, player]
                : current
        );
        setSearchTerm("");
    }

    function removePlayer(playerId) {
        setSelectedPlayers((current) =>
            current.filter((player) => player.player_id !== playerId)
        );
    }

    return (
        <main className="container p-5 compare-page">
            <Link href="/" className="button player-back-link">Back to players</Link>
            <h1 className="title is-3 has-text-info">Compare players</h1>
            <p className="compare-description">
                Search and select 2 or 3 players to compare their season stats.
            </p>

            <div className="compare-search">
                <label className="label" htmlFor="compare-player-search">
                    Add a player
                </label>
                <input
                    id="compare-player-search"
                    className="input compare-search-input"
                    type="search"
                    autoComplete="off"
                    placeholder="Search by player name"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    disabled={loading || selectedPlayers.length >= MAX_PLAYERS}
                />
                {loading && <p className="compare-status">Loading players…</p>}
                {error && <p className="compare-error" role="alert">{error}</p>}
                {teamError && <p className="compare-status" role="status">{teamError}</p>}
                {!loading && !error && searchTerm.trim() && selectedPlayers.length < MAX_PLAYERS && (
                    <div className="compare-suggestions" role="listbox" aria-label="Matching players">
                        {suggestions.length ? suggestions.map((player) => (
                            <button
                                key={player.player_id}
                                className="compare-suggestion"
                                type="button"
                                onClick={() => addPlayer(player)}
                            >
                                <span>{player.web_name}</span>
                                <span className="compare-suggestion-detail">
                                    {teamsMap[player.team_id] || "Unknown"} · {POSITIONS[player.position - 1] || "—"}
                                </span>
                            </button>
                        )) : (
                            <p className="compare-status">No matching players found.</p>
                        )}
                    </div>
                )}
            </div>

            {selectedPlayers.length > 0 && (
                <div className="compare-selected">
                    <h2 className="compare-section-title">Selected players ({selectedPlayers.length}/{MAX_PLAYERS})</h2>
                    <ul className="compare-selected-list">
                        {selectedPlayers.map((player) => (
                            <li className="compare-selected-item" key={player.player_id}>
                                <span>{player.web_name}</span>
                                <button
                                    type="button"
                                    className="compare-remove"
                                    onClick={() => removePlayer(player.player_id)}
                                    aria-label={`Remove ${player.web_name}`}
                                >
                                    Remove
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {selectedPlayers.length < 2 ? (
                <p className="compare-status compare-prompt">
                    Select at least two players to see the comparison.
                </p>
            ) : (
                <div className="compare-table-wrap">
                    <table className="compare-table">
                        <thead>
                            <tr>
                                <th scope="col">Stat</th>
                                {selectedPlayers.map((player) => (
                                    <th scope="col" key={player.player_id}>
                                        <span className="compare-player-name">{player.web_name}</span>
                                        <span className="compare-player-detail">
                                            {teamsMap[player.team_id] || "Unknown"} · {POSITIONS[player.position - 1] || "—"}
                                        </span>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {COMPARISON_STATS.map((stat) => (
                                <tr key={stat.label}>
                                    <th scope="row">{stat.label}</th>
                                    {selectedPlayers.map((player) => (
                                        <td key={player.player_id}>
                                            {stat.format
                                                ? stat.format(player)
                                                : formatStat(player[stat.key], stat.decimals)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </main>
    );
}
