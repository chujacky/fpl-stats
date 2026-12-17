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
