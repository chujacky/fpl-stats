/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findAllCollections().find((item) => item && item.name === "player_match_stats");
  if (!collection) return;

  return app.delete(collection);
}, (app) => {
  const collection = new Collection({
    "createRule": null,
    "deleteRule": null,
    "fields": [
      {
        "autogeneratePattern": "[a-z0-9]{15}",
        "hidden": false,
        "id": "text3208210256",
        "max": 15,
        "min": 15,
        "name": "id",
        "pattern": "^[a-z0-9]+$",
        "presentable": false,
        "primaryKey": true,
        "required": true,
        "system": true,
        "type": "text"
      },
      {
        "hidden": false,
        "id": "number2582050271",
        "max": null,
        "min": null,
        "name": "player_id",
        "onlyInt": false,
        "presentable": false,
        "required": true,
        "system": false,
        "type": "number"
      },
      {
        "hidden": false,
        "id": "number3320769076",
        "max": null,
        "min": null,
        "name": "round",
        "onlyInt": false,
        "presentable": false,
        "required": false,
        "system": false,
        "type": "number"
      },
      {
        "hidden": false,
        "id": "number2957522039",
        "max": null,
        "min": null,
        "name": "expected_goals",
        "onlyInt": false,
        "presentable": false,
        "required": false,
        "system": false,
        "type": "number"
      },
      {
        "hidden": false,
        "id": "number3094799949",
        "max": null,
        "min": null,
        "name": "expected_assists",
        "onlyInt": false,
        "presentable": false,
        "required": false,
        "system": false,
        "type": "number"
      },
      {
        "hidden": false,
        "id": "number2691386019",
        "max": null,
        "min": null,
        "name": "minutes",
        "onlyInt": false,
        "presentable": false,
        "required": false,
        "system": false,
        "type": "number"
      }
    ],
    "id": "pbc_3677822324",
    "indexes": [
      "CREATE INDEX idx_player_stats_player_id ON player_match_stats (player_id)",
      "CREATE INDEX idx_player_stats_round ON player_match_stats (round)"
    ],
    "listRule": "",
    "name": "player_match_stats",
    "system": false,
    "type": "base",
    "updateRule": null,
    "viewRule": ""
  });

  return app.save(collection);
})
