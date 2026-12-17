migrate((app) => {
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
    let collection = app.findCollectionByNameOrId("player_match_stats");
    app.delete(collection);
});