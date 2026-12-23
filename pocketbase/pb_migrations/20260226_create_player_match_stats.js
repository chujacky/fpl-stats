/// <reference path="../pb_data/types.d.ts" />

migrate((db) => {
    const playersCollection = db.findAllCollections().find((item) => item && item.name === "players");
    if (!playersCollection) {
        throw new Error("The players collection must exist before player_match_stats");
    }

    const collection = new Collection({
        name: "player_match_stats",
        type: "base",
        updateRule: "",
        listRule: "",
        viewRule: "",
        fields: [
            {
                name: "player",
                type: "relation",
                required: true,
                collectionId: playersCollection.id,
                cascadeDelete: true,
                maxSelect: 1,
            },
            {
                name: "fixture_id",
                type: "number",
                required: true,
                options: { noDecimal: true },
            },
            {
                name: "gameweek",
                type: "number",
                required: true,
                options: { noDecimal: true },
            },
            { name: "minutes", type: "number" },
            { name: "goals_scored", type: "number" },
            { name: "assists", type: "number" },
            { name: "clean_sheets", type: "number" },
            { name: "goals_conceded", type: "number" },
            { name: "bonus", type: "number" },
            { name: "yellow_cards", type: "number" },
            { name: "red_cards", type: "number" },
            { name: "saves", type: "number" },
            { name: "expected_goals", type: "number" },
            { name: "expected_assists", type: "number" },
            { name: "defensive_contribution", type: "number" },
        ],
        indexes: [
            "CREATE UNIQUE INDEX idx_player_fixture_unique ON player_match_stats (player, fixture_id)"
        ]
    });

    return db.save(collection);

}, (db) => {

    const collection = db.findCollectionByNameOrId("player_match_stats");

    if (collection) {
        return db.delete(collection);
    }

});