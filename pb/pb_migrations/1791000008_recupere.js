/// <reference path="../pb_data/types.d.ts" />
// Date à laquelle le colis a été récupéré par son destinataire (vide = pas encore).
migrate((app) => {
  const c = app.findCollectionByNameOrId("colis");
  c.fields.add(new TextField({ name: "recup_le" }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("colis");
  c.fields.removeByName("recup_le");
  app.save(c);
});
