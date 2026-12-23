"use client";

import { useEffect, useMemo, useState } from "react";
import {
    ArrowDownRight,
    ArrowUpRight,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Search,
} from "lucide-react";
import { getTeamsMap } from "@/lib/pbHelpers";
import { pb } from "@/lib/pb";
import styles from "./page.module.css";

const HIGH_LIKELIHOOD_SCORE = 4;
const PAGE_SIZE = 20;
const PROGRESS_SCALE = 120;

function toNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function getDirection(player) {
    const likelihood = toNumber(player.price_change_likelihood);
    const signal = likelihood || toNumber(player.price_change_projected_percent) ||
        toNumber(player.price_change_percent) || 0;

    if (signal > 0) return "rise";
    if (signal < 0) return "fall";
    return "steady";
}

function getLikelihoodLabel(player) {
    const likelihood = toNumber(player.price_change_likelihood);
    if (likelihood === null) {
        return "No forecast";
    }

    if (likelihood === 0) {
        return "No strong signal";
    }

    const strength = Math.abs(likelihood);
    let level = "Early signal";
    if (strength >= 4) {
        level = "Very likely";
    } else if (strength >= 2) {
        level = "Possible";
    }

    return `${level} to ${likelihood > 0 ? "rise" : "fall"}`;
}

function isLocked(player) {
    if (!player.price_change_locked_until) {
        return false;
    }

    const lockedUntil = Date.parse(player.price_change_locked_until);
    return Number.isFinite(lockedUntil) && lockedUntil > Date.now();
}

function formatPercent(value) {
    const number = toNumber(value);
    if (number === null) {
        return "—";
    }

    const sign = number > 0 ? "+" : "";
    return `${sign}${number.toFixed(1)}%`;
}

function formatPrice(value) {
    const number = toNumber(value);
    return number === null ? "—" : `£${(number / 10).toFixed(1)}m`;
}

function formatRelativeTime(value) {
    const timestamp = typeof value === "number" ? value : Date.parse(value);
    if (!Number.isFinite(timestamp)) {
        return "Not synced yet";
    }

    const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;
    return `${Math.floor(hours / 24)} days ago`;
}

function getNextUkMidnight() {
    const londonFormatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    });
    const nowParts = Object.fromEntries(
        londonFormatter.formatToParts(new Date())
            .filter(({ type }) => type !== "literal")
            .map(({ type, value }) => [type, Number(value)])
    );
    const nextDay = new Date(Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day + 1));
    const dateString = nextDay.toISOString().slice(0, 10);
    const utcMidnight = new Date(`${dateString}T00:00:00.000Z`);
    const targetParts = Object.fromEntries(
        londonFormatter.formatToParts(utcMidnight)
            .filter(({ type }) => type !== "literal")
            .map(({ type, value }) => [type, Number(value)])
    );
    const londonTimeAtUtcMidnight = Date.UTC(
        targetParts.year,
        targetParts.month - 1,
        targetParts.day,
        targetParts.hour,
        targetParts.minute
    );
    const timezoneOffset = londonTimeAtUtcMidnight - utcMidnight.getTime();

    return new Date(utcMidnight.getTime() - timezoneOffset);
}

function formatNextUpdate() {
    const nextUpdate = getNextUkMidnight();
    const ukTime = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).format(nextUpdate);
    const localTime = new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        hour: "numeric",
        minute: "2-digit",
    }).format(nextUpdate);

    return `${ukTime} UK · ${localTime} local`;
}

function PriceProgress({ player, direction }) {
    const current = toNumber(player.price_change_percent);
    const projected = toNumber(player.price_change_projected_percent);
    const currentWidth = current === null
        ? 0
        : Math.min(Math.abs(current), PROGRESS_SCALE) / PROGRESS_SCALE * 100;
    const projectedPosition = projected === null
        ? null
        : Math.min(Math.abs(projected), PROGRESS_SCALE) / PROGRESS_SCALE * 100;

    return (
        <div className={styles.progressCell}>
            <div className={styles.progressLabels}>
                <span>{formatPercent(current)} now</span>
                <span>{formatPercent(projected)} projected</span>
            </div>
            <div
                className={`${styles.progressTrack} ${styles[direction]}`}
                role="img"
                aria-label={`Current progress ${formatPercent(current)}, projected ${formatPercent(projected)}`}
            >
                <span
                    className={styles.progressFill}
                    style={{ width: `${currentWidth}%` }}
                />
                <span className={styles.thresholdMark} title="100% price-change threshold" />
                {projectedPosition !== null && (
                    <span
                        className={styles.projectionMark}
                        style={{ left: `${projectedPosition}%` }}
                        title={`Projected ${formatPercent(projected)}`}
                    />
                )}
            </div>
            <div className={styles.thresholdCaption}>
                <span>0%</span>
                <span>100% threshold</span>
            </div>
        </div>
    );
}

export default function PriceTrackerPage() {
    const [players, setPlayers] = useState([]);
    const [teamsMap, setTeamsMap] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [teamError, setTeamError] = useState("");
    const [directionFilter, setDirectionFilter] = useState("all");
    const [predictedOnly, setPredictedOnly] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [currentPage, setCurrentPage] = useState(1);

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
                console.error("Failed to load price-tracker players:", playersResult.reason);
                setError("Could not load players. Check that PocketBase is available and try again.");
            }

            if (teamsResult.status === "fulfilled") {
                setTeamsMap(teamsResult.value);
            } else {
                console.error("Failed to load price-tracker teams:", teamsResult.reason);
                setTeamError("Team names could not be loaded; player price data is still available.");
            }

            setLoading(false);
        }

        loadData();
        return () => {
            isCurrent = false;
        };
    }, []);

    const latestUpdate = useMemo(() => {
        return players.reduce((latest, player) => {
            const timestamp = Date.parse(player.price_updated_at);
            return Number.isFinite(timestamp) && timestamp > latest ? timestamp : latest;
        }, 0);
    }, [players]);

    const hasPriceData = players.some((player) =>
        toNumber(player.price_change_percent) !== null ||
        toNumber(player.price_change_projected_percent) !== null
    );

    const summary = useMemo(() => {
        let rises = 0;
        let falls = 0;
        let nearThreshold = 0;

        for (const player of players) {
            const likelihood = toNumber(player.price_change_likelihood) ?? 0;
            if (likelihood >= HIGH_LIKELIHOOD_SCORE) rises += 1;
            if (likelihood <= -HIGH_LIKELIHOOD_SCORE) falls += 1;

            const current = Math.abs(toNumber(player.price_change_percent) ?? 0);
            if (current >= 75 && current < 100) nearThreshold += 1;
        }

        return { rises, falls, nearThreshold };
    }, [players]);

    const filteredPlayers = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        return players
            .filter((player) => {
                const direction = getDirection(player);
                const likelihood = toNumber(player.price_change_likelihood);
                const searchMatches = !query || [
                    player.web_name,
                    player.first_name,
                    player.second_name,
                    teamsMap[player.team_id],
                ].some((value) => String(value ?? "").toLowerCase().includes(query));

                return (
                    (directionFilter === "all" || direction === directionFilter) &&
                    (!predictedOnly || (likelihood !== null && likelihood !== 0)) &&
                    searchMatches
                );
            })
            .sort((a, b) => {
                const left = Math.abs(toNumber(a.price_change_projected_percent) ?? 0);
                const right = Math.abs(toNumber(b.price_change_projected_percent) ?? 0);
                return right - left;
            });
    }, [players, directionFilter, predictedOnly, searchTerm, teamsMap]);

    const totalPages = Math.max(1, Math.ceil(filteredPlayers.length / PAGE_SIZE));
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const pageEnd = Math.min(pageStart + PAGE_SIZE, filteredPlayers.length);
    const pagePlayers = filteredPlayers.slice(pageStart, pageEnd);

    return (
        <main className={styles.page}>
            <header className={styles.header}>
                <div>
                    <h1 className={styles.title}>Price changes</h1>
                    <p className={styles.subtitle}>
                        Track player progress and the official FPL price projections.
                    </p>
                </div>
            </header>

            <section className={styles.updatePanel} aria-label="Price update schedule">
                <div className={styles.updateItem}>
                    <Clock3 size={17} aria-hidden="true" />
                    <span><strong>Next update</strong> {formatNextUpdate()}</span>
                </div>
                <div className={styles.updateItem}>
                    <span className={styles.liveDot} aria-hidden="true" />
                    <span>
                        <strong>Updated</strong> {formatRelativeTime(latestUpdate || null)}
                        <span className={styles.sourceLabel}>Official FPL predictor data</span>
                    </span>
                </div>
            </section>

            <section className={styles.summaryGrid} aria-label="Price change summary">
                <article className={`${styles.summaryCard} ${styles.riseCard}`}>
                    <div className={styles.summaryIcon}><ArrowUpRight size={18} /></div>
                    <div>
                        <p>Likely rises</p>
                        <strong>{summary.rises}</strong>
                    </div>
                </article>
                <article className={`${styles.summaryCard} ${styles.fallCard}`}>
                    <div className={styles.summaryIcon}><ArrowDownRight size={18} /></div>
                    <div>
                        <p>Likely falls</p>
                        <strong>{summary.falls}</strong>
                    </div>
                </article>
                <article className={`${styles.summaryCard} ${styles.nearCard}`}>
                    <div className={styles.summaryIcon}><span>100</span></div>
                    <div>
                        <p>Near threshold</p>
                        <strong>{summary.nearThreshold}</strong>
                    </div>
                </article>
            </section>

            <section className={styles.trackerSection}>
                <div className={styles.sectionHeading}>
                    <div>
                        <h2>Player price tracker</h2>
                    </div>
                    <label className={styles.likelihoodToggle}>
                        <input
                            type="checkbox"
                            checked={predictedOnly}
                            onChange={(event) => {
                                setPredictedOnly(event.target.checked);
                                setCurrentPage(1);
                            }}
                        />
                        <span>Predicted to rise/fall</span>
                    </label>
                </div>

                <div className={styles.toolbar}>
                    <div className={styles.tabs} role="group" aria-label="Filter by direction">
                        {[
                            ["all", "All players"],
                            ["rise", "Risers"],
                            ["fall", "Fallers"],
                        ].map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                className={directionFilter === value ? styles.activeTab : ""}
                                aria-pressed={directionFilter === value}
                                onClick={() => {
                                    setDirectionFilter(value);
                                    setCurrentPage(1);
                                }}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    <label className={styles.searchBox}>
                        <Search size={17} aria-hidden="true" />
                        <span className={styles.visuallyHidden}>Search players or teams</span>
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(event) => {
                                setSearchTerm(event.target.value);
                                setCurrentPage(1);
                            }}
                            placeholder="Search player or team..."
                        />
                    </label>
                </div>

                {teamError && <p className={styles.warning}>{teamError}</p>}
                {loading ? (
                    <p className={styles.message}>Loading price data…</p>
                ) : error ? (
                    <p className={`${styles.message} ${styles.error}`}>{error}</p>
                ) : !hasPriceData ? (
                    <div className={styles.emptyState}>
                        <h3>Price data is not synced yet</h3>
                        <p>
                            Run the <strong>Ingest FPL data</strong> workflow to load the latest
                            official price projections into PocketBase.
                        </p>
                    </div>
                ) : filteredPlayers.length === 0 ? (
                    <p className={styles.message}>No players match these filters.</p>
                ) : (
                    <>
                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th scope="col">Player</th>
                                        <th scope="col">Price</th>
                                        <th scope="col">
                                            <span className={styles.desktopOnly}>Progress</span>
                                            <span className={styles.mobileOnly}>Projected</span>
                                        </th>
                                        <th scope="col">Likelihood</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pagePlayers.map((player) => {
                                        const direction = getDirection(player);
                                        const locked = isLocked(player);
                                        const calibrating = player.price_change_calibrating === true;

                                        return (
                                            <tr
                                                key={player.player_id}
                                                className={locked || calibrating ? styles.mutedRow : ""}
                                            >
                                                <th scope="row">
                                                    <div className={styles.playerName}>{player.web_name}</div>
                                                    <div className={styles.playerMeta}>
                                                        {teamsMap[player.team_id] || "—"}
                                                        {locked && <span className={styles.statusTag}>Locked</span>}
                                                        {!locked && calibrating && (
                                                            <span className={styles.statusTag}>Calibrating</span>
                                                        )}
                                                    </div>
                                                </th>
                                                <td className={styles.numericCell}>{formatPrice(player.now_cost)}</td>
                                                <td>
                                                    <div className={styles.desktopProgress}>
                                                        <PriceProgress player={player} direction={direction} />
                                                    </div>
                                                    <span className={styles.mobileProjected}>
                                                        {formatPercent(player.price_change_projected_percent)}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`${styles.likelihoodBadge} ${styles[direction]}`}>
                                                        {getLikelihoodLabel(player)}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {totalPages > 1 && (
                            <nav className={styles.pagination} aria-label="Price tracker pagination">
                                <span className={styles.paginationSummary}>
                                    Showing {pageStart + 1}–{pageEnd} of {filteredPlayers.length}
                                </span>
                                <div className={styles.paginationControls}>
                                    <button
                                        type="button"
                                        aria-label="Previous page"
                                        disabled={currentPage === 1}
                                        onClick={() => setCurrentPage((page) => page - 1)}
                                    >
                                        <ChevronLeft size={16} aria-hidden="true" />
                                    </button>
                                    <span aria-live="polite">
                                        {currentPage} / {totalPages}
                                    </span>
                                    <button
                                        type="button"
                                        aria-label="Next page"
                                        disabled={currentPage === totalPages}
                                        onClick={() => setCurrentPage((page) => page + 1)}
                                    >
                                        <ChevronRight size={16} aria-hidden="true" />
                                    </button>
                                </div>
                            </nav>
                        )}
                    </>
                )}
            </section>
        </main>
    );
}
