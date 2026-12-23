#!/usr/bin/env node
/**
 * Refresh current price data on existing PocketBase players without snapshots.
 * Required env: PB_SUPERUSER_EMAIL, PB_SUPERUSER_PASSWORD.
 * Optional env: NEXT_PUBLIC_POCKETBASE_URL (defaults to local PocketBase).
 * Optional env: DRY_RUN=1, FPL_ID_FIELD (defaults to player_id),
 * PRICE_FIELD (defaults to now_cost).
 */

import { pb } from "../frontend/lib/pb.js";
import { authenticatePocketBaseSuperuser } from "./authenticatePocketBaseSuperuser.js";

const BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/";
const FPL_ID_FIELD = process.env.FPL_ID_FIELD || "player_id";
const PRICE_FIELD = process.env.PRICE_FIELD || "now_cost";
const DRY_RUN = process.env.DRY_RUN === "1";
const CONCURRENCY = 8;
const RETRYABLE_STATUSES = [429, 500, 502, 503, 504];

function requireEnv() {
    const missing = [];
    if (!process.env.PB_SUPERUSER_EMAIL) missing.push("PB_SUPERUSER_EMAIL");
    if (!process.env.PB_SUPERUSER_PASSWORD) missing.push("PB_SUPERUSER_PASSWORD");
    if (missing.length) {
        throw new Error(`Missing environment variables: ${missing.join(", ")}`);
    }
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, options = {}, { retries = 3, timeoutMs = 20000 } = {}) {
    let lastError;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                ...options,
                signal: controller.signal,
                headers: {
                    accept: "application/json",
                    "user-agent": "fpl-stats pricing ingest",
                    ...(options.headers || {}),
                },
            });
            const text = await response.text();
            let body = null;

            try {
                body = text ? JSON.parse(text) : null;
            } catch {
                body = text;
            }

            if (response.ok) return body;

            const error = new Error(
                `HTTP ${response.status} from ${url}: ${String(text).slice(0, 300)}`
            );
            error.status = response.status;
            lastError = error;
            if (!RETRYABLE_STATUSES.includes(response.status) || attempt === retries) {
                throw error;
            }
        } catch (error) {
            lastError = error;
            if (
                attempt === retries ||
                (error.status && !RETRYABLE_STATUSES.includes(error.status))
            ) {
                throw error;
            }
        } finally {
            clearTimeout(timer);
        }

        await sleep(500 * 2 ** attempt);
    }

    throw lastError;
}

function parseNumber(value, field, playerId) {
    if (value === null || value === undefined || value === "") {
        throw new Error(`Player ${playerId}: ${field} is missing`);
    }

    const number = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(number)) {
        throw new Error(
            `Player ${playerId}: ${field} is not a finite number (${JSON.stringify(value)})`
        );
    }
    return number;
}

function normalizeElement(element) {
    if (!element || !Number.isInteger(element.id)) {
        throw new Error("Bootstrap element is missing an integer id");
    }
    if (!Array.isArray(element.price_change_projections)) {
        throw new Error(
            `Player ${element.id}: price_change_projections is missing; FPL schema may have changed`
        );
    }

    const projections = element.price_change_projections
        .map((projection) => {
            if (!Number.isInteger(projection?.offset)) {
                throw new Error(`Player ${element.id}: projection is missing an integer offset`);
            }

            const likelihood = parseNumber(projection.likelihood, "likelihood", element.id);
            if (!Number.isInteger(likelihood) || likelihood < -5 || likelihood > 5) {
                throw new Error(`Player ${element.id}: invalid likelihood score ${likelihood}`);
            }

            return {
                offset: projection.offset,
                projected_percent: parseNumber(
                    projection.projected_percent,
                    "projected_percent",
                    element.id
                ),
                likelihood,
            };
        })
        .sort((a, b) => a.offset - b.offset);

    if (
        projections.length !== 3 ||
        [0, 1, 2].some((offset) => !projections.some((projection) => projection.offset === offset))
    ) {
        throw new Error(`Player ${element.id}: expected price projections for offsets 0, 1, and 2`);
    }

    const nextProjection = projections.find((projection) => projection.offset === 0);
    const nowCost = parseNumber(element.now_cost, "now_cost", element.id);
    if (!Number.isInteger(nowCost) || nowCost < 30 || nowCost > 250) {
        throw new Error(`Player ${element.id}: implausible now_cost ${nowCost}`);
    }

    const currentPercent = parseNumber(
        element.price_change_percent,
        "price_change_percent",
        element.id
    );
    if (Math.abs(currentPercent) > 1000) {
        throw new Error(`Player ${element.id}: implausible price_change_percent ${currentPercent}`);
    }
    if (typeof element.price_change_calibrating !== "boolean") {
        throw new Error(`Player ${element.id}: invalid price_change_calibrating flag`);
    }

    const lockedUntil = element.price_change_locked_until || "";
    if (lockedUntil && !Number.isFinite(Date.parse(lockedUntil))) {
        throw new Error(`Player ${element.id}: invalid price_change_locked_until value`);
    }

    return {
        fplId: element.id,
        update: {
            [PRICE_FIELD]: nowCost,
            price_change_percent: currentPercent,
            price_change_projected_percent: nextProjection.projected_percent,
            price_change_likelihood: nextProjection.likelihood,
            price_change_projections: projections,
            price_change_hourly_rate: parseNumber(
                element.price_change_hourly_rate,
                "price_change_hourly_rate",
                element.id
            ),
            price_change_locked_until: lockedUntil,
            price_change_calibrating: element.price_change_calibrating,
        },
    };
}

function valuesEqual(left, right) {
    if (typeof left === "number" && typeof right === "number") {
        return Math.abs(left - right) < 0.0005;
    }
    if (left && right && typeof left === "object" && typeof right === "object") {
        return JSON.stringify(left) === JSON.stringify(right);
    }
    if ((left === "" || left == null) && (right === "" || right == null)) {
        return true;
    }
    return left === right;
}

function changedFields(existing, update) {
    return Object.entries(update).filter(([field, value]) => !valuesEqual(existing[field], value));
}

async function runPool(items, worker) {
    let index = 0;
    const runners = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
        while (index < items.length) {
            const item = items[index];
            index += 1;
            await worker(item);
        }
    });

    await Promise.all(runners);
}

async function main() {
    requireEnv();

    const startedAt = new Date();
    await authenticatePocketBaseSuperuser();
    const bootstrap = await fetchJson(BOOTSTRAP_URL);
    if (!Array.isArray(bootstrap?.elements) || bootstrap.elements.length < 500) {
        throw new Error(`Unexpected bootstrap elements count: ${bootstrap?.elements?.length}`);
    }

    const normalized = bootstrap.elements.map(normalizeElement);
    const fplIds = new Set(normalized.map((player) => player.fplId));
    if (fplIds.size !== normalized.length) {
        throw new Error("Duplicate FPL player ids in bootstrap data");
    }

    const existingPlayers = await pb.collection("players").getFullList({
        requestKey: null,
    });
    if (existingPlayers.length && !(FPL_ID_FIELD in existingPlayers[0])) {
        throw new Error(
            `Players records do not contain ${FPL_ID_FIELD}; set FPL_ID_FIELD to the FPL ID field`
        );
    }

    const byFplId = new Map(
        existingPlayers.map((player) => [String(player[FPL_ID_FIELD]), player])
    );
    const updates = [];
    let missing = 0;

    for (const player of normalized) {
        const existing = byFplId.get(String(player.fplId));
        if (!existing) {
            missing += 1;
            continue;
        }

        const changes = changedFields(existing, player.update);
        if (changes.length) {
            updates.push({
                recordId: existing.id,
                body: {
                    ...player.update,
                    price_updated_at: startedAt.toISOString(),
                },
            });
        }
    }

    if (missing > Math.max(25, normalized.length * 0.05)) {
        throw new Error(
            `${missing}/${normalized.length} FPL players missing from PocketBase; check ${FPL_ID_FIELD}`
        );
    }

    if (!DRY_RUN) {
        await runPool(updates, async ({ recordId, body }) => {
            await pb.collection("players").update(recordId, body, { requestKey: null });
        });
    }

    console.log(JSON.stringify({
        job: "pricing",
        dryRun: DRY_RUN,
        startedAt: startedAt.toISOString(),
        playersSeen: normalized.length,
        playersUpdated: updates.length,
        playersMissing: missing,
    }));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
