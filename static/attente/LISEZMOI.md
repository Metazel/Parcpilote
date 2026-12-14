# Modèle des attentes servi par ParcPilote

Un fichier par parc (`<parc>.json`) : pour chaque attraction, son **attente habituelle** par
type de jour (semaine, samedi, dimanche) et par demi-heure de 8 h à minuit, l'écart d'un jour à
l'autre et la part du temps où elle est en panne.

- **Ce n'est pas un relevé** : ce sont des statistiques calculées par ParcPilote (moyennes à
  oubli exponentiel, demi-vie de 4 semaines, arrondies à 5 minutes et à la demi-heure). Aucune
  attente relevée n'est conservée ni publiée.
- **Source des attentes** : les temps affichés par les parcs, lus toutes les 15 minutes via
  ThemeParks.wiki (Powered by ThemeParks.wiki, https://themeparks.wiki). Conformément à leurs
  conditions, seules des statistiques dérivées sont publiées ; ces fichiers ne sont pas un flux
  de données et ne doivent pas être utilisés comme tel.
- **Production** : workflow « Historique des attentes » du dépôt
  https://github.com/Metazel/Parcpilote (`scripts/attente.mjs`, `src/data/waitHistory.ts`,
  `src/domain/waitModel.ts`), publication hebdomadaire.
- **Usage** : l'application l'utilise pour prévoir les attentes et repérer les creux qui se
  répètent. Les attentes affichées par les parcs sont souvent approximatives ; le modèle aussi.
