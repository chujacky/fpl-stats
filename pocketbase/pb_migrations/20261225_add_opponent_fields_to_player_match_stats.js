migrate((app) => {
    const collection = app.findCollectionByNameOrId("player_match_stats");

    collection.fields.add(new Field({
        system: false,
        name: "opponent_team_id",
        type: "number",
        required: false,
        options: { noDecimal: true },
    }));
    collection.fields.add(new Field({
        system: false,
        name: "was_home",
        type: "bool",
        required: false,
    }));

    return app.save(collection);
}, (app) => {
    const collection = app.findCollectionByNameOrId("player_match_stats");
    collection.fields.removeByName("opponent_team_id");
    collection.fields.removeByName("was_home");
    return app.save(collection);
});
