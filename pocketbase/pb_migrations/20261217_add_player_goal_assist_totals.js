migrate((app) => {
    const collection = app.findCollectionByNameOrId("players");

    collection.fields.add(new Field({
        system: false,
        name: "goals_scored",
        type: "number",
        required: false,
        options: {
            min: 0,
            noDecimal: true,
        },
    }));

    collection.fields.add(new Field({
        system: false,
        name: "assists",
        type: "number",
        required: false,
        options: {
            min: 0,
            noDecimal: true,
        },
    }));

    return app.save(collection);
}, (app) => {
    const collection = app.findCollectionByNameOrId("players");
    collection.fields.removeByName("goals_scored");
    collection.fields.removeByName("assists");
    return app.save(collection);
});
