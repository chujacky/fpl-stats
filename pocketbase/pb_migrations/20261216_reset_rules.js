migrate((app) => {
    for (const name of ["player_match_stats", "players", "teams"]) {
        const collection = app.findAllCollections().find((item) => item && item.name === name);
        if (!collection) continue;

        unmarshal({
            "deleteRule": ""
        }, collection);
        app.save(collection);
    }
}, (app) => {
    for (const name of ["player_match_stats", "players", "teams"]) {
        const collection = app.findCollectionByNameOrId(name);
        unmarshal({
            "deleteRule": null
        }, collection);
        app.save(collection);
    }
});
