migrate((app) => {
    if (app.findAllCollections().some((collection) => collection && collection.name === "player_match_stats")) return;

    let collection = new Collection({
        type: "base",
        name: "player_match_stats",
        listRule: "",
        viewRule: "",
        fields: [
            { type: "number", name: "player_id", required: true },
            { type: "number", name: "round" },
            { type: "number", name: "expected_goals" },
            { type: "number", name: "expected_assists" },
            { type: "number", name: "minutes" },
        ],
        indexes: [
            "CREATE INDEX idx_player_stats_player_id ON player_match_stats (player_id)",
            "CREATE INDEX idx_player_stats_round ON player_match_stats (round)"
        ],
    });

    app.save(collection);
}, (app) => {
    let collection = app.findAllCollections().find((item) => item && item.name === "player_match_stats");
    if (!collection || collection.fields.getByName("player")) return;

    app.delete(collection);
});