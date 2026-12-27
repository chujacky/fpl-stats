import PocketBase from "pocketbase";

const pocketBaseUrl =
    process.env.NEXT_PUBLIC_POCKETBASE_URL || "http://127.0.0.1:8080";

export const pb = new PocketBase(pocketBaseUrl);

// Ingestion intentionally sends bounded-concurrency batches. The SDK's
// default auto-cancellation is designed for interactive UI requests and
// aborts overlapping requests with the same key, which breaks batch creates.
pb.autoCancellation(false);
