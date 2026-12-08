# Ados accros aux sensations fortes

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Disneyland Paris (journée synthétique)
- **Groupe** : 4 ados de 15–17 ans (plus petit 158 cm), marchent vite, acceptent le Single Rider, 15 € par personne de Premier Access. Grands huit en priorité, certains deux fois. Dîner rapide, feu d’artifice à 21:35.
- **Environnement simulé** :
  - Affluence très forte : attentes de pointe ×1,5.
  - Crush’s Coaster affiche 90 min de 10:30 à 13:00.
  - Panne de The Twilight Zone Tower of Terror de 13:10 à 14:00.
  - Attente réelle = attente affichée ±20 %.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 6/6 |
| Attractions faites | 10 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 537 min |
| Marche réelle | 122 min (4.9 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 38 min |
| Changements de parc / de land | 2 / 6 |
| Plans recalculés | 12 |
| Premier Access acheté | 52 € |
| Requêtes au flux | destinations 18, children 36, live 36, schedule 36, osm 1 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:15 | Arrivée | Arrivée 09:15. Plan initial : 16 étapes, 6/6 incontournables, 195 min d'attente prévues. |
| 09:15 | Contrôle | Star Wars Hyperspace Mountain : 15 min annoncées, 37 min en vrai. |
| 10:15 | Étape | Star Wars Hyperspace Mountain (attente 37 min (annoncé 15)) : 09:35 → 10:15, 20 min à pied. |
| 10:15 | Appli | Premier Access conseillé et acheté : Avengers Assemble: Flight Force, retour 11:05, 52 € (gain 80 min). |
| 10:25 | Imprévu | Crush’s Coaster affiche 90 min d’attente. |
| 10:49 | Étape | Star Tours: The Adventures Continue (attente 26 min (annoncé 30)) : 10:18 → 10:49, 3 min à pied. |
| 11:24 | Étape | Avengers Assemble: Flight Force (Premier Access, attente 10 min (annoncé 10)) : 11:12 → 11:24, 23 min à pied. |
| 11:24 | Appli | Alerte : Partez vers Avengers Assemble: Flight Force au plus tard à 11:39. |
| 12:00 | Imprévu | Tower of Terror tombera en panne à 13:10 (inconnu du groupe). |
| 12:19 | Étape | RC Racer (attente 40 min (annoncé 40)) : 11:37 → 12:19, 13 min à pied. |
| 12:45 | Étape | Café Luminosity (quick, 25 min (prévu 25)) : 12:20 → 12:45, 1 min à pied. |
| 14:26 | Étape | Crush's Coaster (attente 93 min (annoncé 90)) : 12:50 → 14:26, 5 min à pied. |
| 15:39 | Étape | The Twilight Zone Tower of Terror (attente 64 min (annoncé 65)) : 14:31 → 15:39, 5 min à pied. |
| 16:00 | Imprévu | Un ado veut faire Hyperspace Mountain une troisième fois. |
| 17:39 | Étape | Big Thunder Mountain (attente 89 min (annoncé 95)) : 16:06 → 17:39, 27 min à pied. |
| 18:35 | Étape | Indiana Jones and the Temple of Peril (attente 46 min (annoncé 45)) : 17:47 → 18:35, 8 min à pied. |
| 19:38 | Étape | Star Wars Hyperspace Mountain (attente 51 min (annoncé 50)) : 18:44 → 19:38, 9 min à pied. |
| 20:10 | Étape | Cool Station (quick, 30 min (prévu 25)) : 19:40 → 20:10, 2 min à pied. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:50) : 20:50 → 21:55, 2 min à pied. |
| 21:55 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:48. |
| 22:38 | Étape | Star Wars Hyperspace Mountain (attente 36 min (annoncé 30)) : 21:59 → 22:38, 4 min à pied. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 20:10 · 38 min sans rien à faire avant « Spectacle nocturne du Château » : l’appli n’a rien proposé qui tienne (temps libre non proposé tant que des attractions restent au plan).
- 22:38 · Frugalité : la structure du parc (liste des attractions, horaires, destinations) est retéléchargée à chaque actualisation (36 fois la liste des attractions, 18 fois les destinations), alors qu’elle ne change pas dans la journée.

### Angles morts

- 22:38 · Heure de départ du groupe (22:00) : l’appli ne la connaît pas et planifie jusqu’à 22:38.
