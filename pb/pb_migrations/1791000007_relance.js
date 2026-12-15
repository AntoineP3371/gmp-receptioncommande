/// <reference path="../pb_data/types.d.ts" />
// Relance d'un commandeur dont le colis est déjà réceptionné : nombre de relances et date de la dernière.
migrate((app) => {
  const c = app.findCollectionByNameOrId("colis");
  c.fields.add(new NumberField({ name: "relances" }));
  c.fields.add(new TextField({ name: "relance_le" }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("colis");
  c.fields.removeByName("relances");
  c.fields.removeByName("relance_le");
  app.save(c);
});
