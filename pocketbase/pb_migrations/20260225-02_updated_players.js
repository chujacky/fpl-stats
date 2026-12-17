migrate((app) => {
    const collection = app.findCollectionByNameOrId("players");

    collection.fields.add(
        new Field({
            system: false,
            name: "clean_sheets",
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
            name: "form",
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

    collection.fields.removeByName("clean_sheets");
    collection.fields.removeByName("form");

    return app.save(collection);
});