migrate((app) => {
    const collection = app.findCollectionByNameOrId("players");
    const fields = [
        { name: "price_change_percent", type: "number" },
        { name: "price_change_projected_percent", type: "number" },
        { name: "price_change_likelihood", type: "number" },
        { name: "price_change_projections", type: "json" },
        { name: "price_change_hourly_rate", type: "number" },
        { name: "price_change_locked_until", type: "date" },
        { name: "price_change_calibrating", type: "bool" },
        { name: "price_updated_at", type: "date" },
    ];

    for (const { name, type } of fields) {
        collection.fields.add(new Field({
            system: false,
            name,
            type,
            required: false,
        }));
    }

    return app.save(collection);
}, (app) => {
    const collection = app.findCollectionByNameOrId("players");

    for (const name of [
        "price_change_percent",
        "price_change_projected_percent",
        "price_change_likelihood",
        "price_change_projections",
        "price_change_hourly_rate",
        "price_change_locked_until",
        "price_change_calibrating",
        "price_updated_at",
    ]) {
        collection.fields.removeByName(name);
    }

    return app.save(collection);
});
