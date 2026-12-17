migrate((app) => {
    const collection = app.findCollectionByNameOrId("players");

    collection.fields.add(
        new Field({
            system: false,
            name: "total_points",
            type: "number",
            required: false,
            options: {
                min: 0,
                noDecimal: true,
            },
        })
    );

    collection.fields.add(
        new Field({
            system: false,
            name: "bonus",
            type: "number",
            required: false,
            options: {
                min: 0,
                noDecimal: true,
            },
        })
    );

    collection.fields.add(
        new Field({
            system: false,
            name: "defensive_contribution",
            type: "number",
            required: false,
            options: {
                min: 0,
                noDecimal: true,
            },
        })
    );

    collection.fields.add(
        new Field({
            system: false,
            name: "expected_goals",
            type: "number",
            required: false,
            options: {
                min: 0,
                noDecimal: false, // allow decimals
            },
        })
    );

    collection.fields.add(
        new Field({
            system: false,
            name: "expected_assists",
            type: "number",
            required: false,
            options: {
                min: 0,
                noDecimal: false,
            },
        })
    );

    return app.save(collection);

}, (app) => {
    const collection = app.findCollectionByNameOrId("players");

    collection.fields.removeByName("total_points");
    collection.fields.removeByName("bonus");
    collection.fields.removeByName("defensive_contribution");
    collection.fields.removeByName("expected_goals");
    collection.fields.removeByName("expected_assists");

    return app.save(collection);
});