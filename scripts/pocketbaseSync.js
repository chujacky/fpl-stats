// Shared helpers for fast PocketBase syncs: diff in memory against a
// preloaded snapshot, then write only changed records with bounded
// concurrency instead of one awaited request at a time.

export function valuesEqual(left, right) {
    if (Object.is(left, right)) {
        return true;
    }

    const leftNumber = typeof left === "string" && left !== "" ? Number(left) : left;
    const rightNumber = typeof right === "string" && right !== "" ? Number(right) : right;
    if (typeof leftNumber === "number" && typeof rightNumber === "number"
        && !Number.isNaN(leftNumber) && !Number.isNaN(rightNumber)) {
        return Math.abs(leftNumber - rightNumber) < 0.0005;
    }

    return (left === "" || left == null) && (right === "" || right == null);
}

export function recordChanged(existing, data) {
    return Object.entries(data).some(
        ([field, value]) => !valuesEqual(existing[field], value)
    );
}

export async function runConcurrent(items, limit, worker) {
    let index = 0;
    const runners = Array.from(
        { length: Math.min(limit, items.length) },
        async () => {
            while (index < items.length) {
                const item = items[index];
                index += 1;
                await worker(item);
            }
        }
    );
    await Promise.all(runners);
}

// Upserts `records` into a collection. `existingByKey` maps a stable key
// to the current PocketBase record; `keyOf` computes that key for an
// incoming record. Only creates/changed updates hit the network.
export async function syncRecords(pb, collection, records, existingByKey, keyOf, limit = 10) {
    const writes = [];
    let unchanged = 0;

    // requestKey: null disables PocketBase SDK auto-cancellation for these
    // intentional concurrent writes; otherwise overlapping creates to the
    // same collection abort each other.

    for (const data of records) {
        const existing = existingByKey.get(keyOf(data));
        if (!existing) {
            writes.push(() => pb.collection(collection).create(data, { requestKey: null }));
        } else if (recordChanged(existing, data)) {
            writes.push(() => pb.collection(collection).update(existing.id, data, { requestKey: null }));
        } else {
            unchanged += 1;
        }
    }

    await runConcurrent(writes, limit, (write) => write());
    return { written: writes.length, unchanged };
}
