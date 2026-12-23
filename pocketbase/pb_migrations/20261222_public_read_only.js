migrate((app) => {
    for (const name of ["player_match_stats", "players", "teams"]) {
        const collection = app.findAllCollections().find((item) => item && item.name === name);
        if (!collection) continue;

        unmarshal({
            "listRule": "",
            "viewRule": "",
            "createRule": null,
            "updateRule": null,
            "deleteRule": null,
        }, collection);
        app.save(collection);
    }
}, (app) => {
    const previousWriteRules = {
        player_match_stats: {
            createRule: "",
            updateRule: "",
            deleteRule: "",
        },
        players: {
            createRule: "",
            updateRule: "",
            deleteRule: "",
        },
        teams: {
            createRule: "",
            updateRule: null,
            deleteRule: "",
        },
    };

    for (const [name, rules] of Object.entries(previousWriteRules)) {
        const collection = app.findCollectionByNameOrId(name);
        unmarshal(rules, collection);
        app.save(collection);
    }
});
