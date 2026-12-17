migrate((app) => {
    let collection = new Collection({
        type: "base",
        name: "teams",
        listRule: "",
        viewRule: "",
        fields: [
            { type: "number", name: "team_id", required: true },
            { type: "text", name: "name" },
            { type: "text", name: "short_name" },
        ],
        indexes: [
            "CREATE UNIQUE INDEX idx_teams_id ON teams (team_id)"
        ],
    });

    app.save(collection);
}, (app) => {
    let collection = app.findCollectionByNameOrId("teams");
    app.delete(collection);
});