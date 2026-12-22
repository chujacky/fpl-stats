migrate((app) => {
    const collection = app.findCollectionByNameOrId("players");
    const fields = ["minutes", "yellow_cards", "red_cards", "saves"];

    for (const name of fields) {
        collection.fields.add(new Field({
            system: false,
            name,
            type: "number",
            required: false,
            options: {
                min: 0,
                noDecimal: true,
            },
        }));
    }

    return app.save(collection);
}, (app) => {
    const collection = app.findCollectionByNameOrId("players");

    for (const name of ["minutes", "yellow_cards", "red_cards", "saves"]) {
        collection.fields.removeByName(name);
    }

    return app.save(collection);
});
