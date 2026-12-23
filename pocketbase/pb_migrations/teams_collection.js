migrate((app) => {
    if (app.findAllCollections().some((collection) => collection && collection.name === "teams")) return;

    let collection = new Collection({
        type: "base",
        name: "teams",
        listRule: "",
        viewRule: "",
        createRule: null,
        updateRule: null,
        deleteRule: null,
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
    let collection = app.findAllCollections().find((item) => item && item.name === "teams");
    if (!collection) return;

    app.delete(collection);
});