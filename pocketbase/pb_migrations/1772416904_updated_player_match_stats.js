/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findAllCollections().find((item) => item && item.name === "player_match_stats")
  if (!collection) return;

  // update collection data
  unmarshal({
    "createRule": ""
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findAllCollections().find((item) => item && item.name === "player_match_stats")
  if (!collection) return;

  // update collection data
  unmarshal({
    "createRule": null
  }, collection)

  return app.save(collection)
})
