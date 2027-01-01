migrate((app) => {
    const collection = app.findCollectionByNameOrId("players");

    collection.fields.add(new Field({
        system: false,
        name: "minutes_last5",
        type: "number",
        required: false,
        options: { min: 0, noDecimal: true },
    }));
    collection.fields.add(new Field({
        system: false,
        name: "expected_goals_last5",
        type: "number",
        required: false,
        options: { min: 0 },
    }));
    collection.fields.add(new Field({
        system: false,
        name: "expected_assists_last5",
        type: "number",
        required: false,
        options: { min: 0 },
    }));
    collection.fields.add(new Field({
        system: false,
        name: "expected_goal_involvements_last5",
        type: "number",
        required: false,
        options: { min: 0 },
    }));
    collection.fields.add(new Field({
        system: false,
        name: "expected_goals_per90_last5",
        type: "number",
        required: false,
        options: { min: 0 },
    }));
    collection.fields.add(new Field({
        system: false,
        name: "expected_assists_per90_last5",
        type: "number",
        required: false,
        options: { min: 0 },
    }));

    return app.save(collection);
}, (app) => {
    const collection = app.findCollectionByNameOrId("players");
    collection.fields.removeByName("minutes_last5");
    collection.fields.removeByName("expected_goals_last5");
    collection.fields.removeByName("expected_assists_last5");
    collection.fields.removeByName("expected_goal_involvements_last5");
    collection.fields.removeByName("expected_goals_per90_last5");
    collection.fields.removeByName("expected_assists_per90_last5");
    return app.save(collection);
});
