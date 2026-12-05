# Données OpenStreetMap servies par ParcPilote

Un fichier par parc (`<parc>.json`) : allées piétonnes, toilettes, restauration, points d'eau,
aires de pique-nique et, pour certains parcs, attractions et théâtres nommés.

- **Source** : © les contributeurs OpenStreetMap, https://www.openstreetmap.org/copyright
- **Licence** : Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/
  Ces fichiers sont une base de données dérivée d'OpenStreetMap ; ils restent sous ODbL 1.0,
  et toute réutilisation doit citer OpenStreetMap et garder cette licence.
- **Production** : extraction Overpass une fois par mois (workflow « Données OpenStreetMap » du
  dépôt https://github.com/Metazel/Parcpilote), sur une zone fixe autour de chaque parc, puis
  mise en forme compacte (`scripts/osm-site.mjs`, `src/data/osmSite.ts`). Le champ `fetchedAt`
  donne la date d'extraction.
