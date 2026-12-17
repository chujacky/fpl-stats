migrate((app) => {
    let collection = new Collection({
        type: "base",
        name: "players",
        listRule: "",
        viewRule: "",
        fields: [
            { type: "number", name: "player_id", required: true },
            { type: "text", name: "first_name" },
            { type: "text", name: "second_name" },
            { type: "text", name: "web_name" },
            { type: "number", name: "team_id" },
            { type: "number", name: "position" },
            { type: "number", name: "now_cost" },
            { type: "text", name: "status" },
        ],
        indexes: [
            "CREATE UNIQUE INDEX idx_players_id ON players (player_id)"
        ],
    });

    app.save(collection);
}, (app) => {
    let collection = app.findCollectionByNameOrId("players");
    app.delete(collection);
});