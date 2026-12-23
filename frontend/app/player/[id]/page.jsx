import PlayerDetailClient from "./PlayerDetailClient";

export async function generateStaticParams() {
    if (process.env.GITHUB_PAGES !== "true") {
        return [];
    }

    const response = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/");
    if (!response.ok) {
        throw new Error(`FPL bootstrap request failed: ${response.status}`);
    }

    const bootstrap = await response.json();
    if (
        !Array.isArray(bootstrap?.elements) ||
        !bootstrap.elements.every((player) => player && Number.isInteger(player.id))
    ) {
        throw new Error("FPL bootstrap response is missing valid player IDs");
    }

    return bootstrap.elements.map((player) => ({ id: String(player.id) }));
}

export default function PlayerDetailPage() {
    return <PlayerDetailClient />;
}
