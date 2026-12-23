import { pb } from "../frontend/lib/pb.js";

export async function authenticatePocketBaseSuperuser() {
    const email = process.env.PB_SUPERUSER_EMAIL;
    const password = process.env.PB_SUPERUSER_PASSWORD;

    if (!email || !password) {
        throw new Error(
            "Set PB_SUPERUSER_EMAIL and PB_SUPERUSER_PASSWORD before running an ingestion script"
        );
    }

    await pb.collection("_superusers").authWithPassword(email, password);
}
