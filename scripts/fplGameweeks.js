export function getLatestFinishedGameweek(events) {
    if (!Array.isArray(events)) {
        throw new Error("FPL bootstrap response did not include gameweek events");
    }

    const latestGameweek = events.reduce((latest, event) => {
        if (event?.finished === true && Number.isInteger(event.id)) {
            return Math.max(latest, event.id);
        }
        return latest;
    }, 0);

    if (latestGameweek === 0) {
        throw new Error("FPL API did not report any finished gameweeks");
    }

    return latestGameweek;
}

export function getCurrentGameweek(events) {
    if (!Array.isArray(events)) {
        throw new Error("FPL bootstrap response did not include gameweek events");
    }

    const current = events.find((event) => event?.is_current === true);
    return Number.isInteger(current?.id) ? current.id : null;
}

// Gameweeks a normal (non-backfill) run should refresh: the current
// gameweek while it is live/provisional, plus the latest finished one
// so final bonus/data_checked corrections land even after rollover.
export function getTargetGameweeks(events) {
    const targets = new Set();
    try {
        targets.add(getLatestFinishedGameweek(events));
    } catch {
        // No finished gameweek yet (season start); current only.
    }
    const current = getCurrentGameweek(events);
    if (current != null) {
        targets.add(current);
    }
    return [...targets].sort((a, b) => a - b);
}
