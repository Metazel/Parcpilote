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
| Attente réelle | 529 min |
| Marche réelle | 114 min (4.7 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 24 min |
| Changements de parc / de land | 3 / 4 |
| Plans recalculés | 13 |
| Premier Access acheté | 56 € |
| Requêtes au flux | destinations 1, children 2, live 34, schedule 2, osm 1, other 15 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:15 | Arrivée | Arrivée 09:15. Plan initial : 15 étapes, 6/6 incontournables, 440 min d'attente prévues. |
| 09:15 | Appli | Hors plan dès le départ : Spider-Man W.E.B. Adventure (time). |
| 10:22 | Étape | Crush's Coaster (attente 49 min (annoncé 35)) : 09:30 → 10:22, 6 min à pied. |
| 10:22 | Appli | Premier Access conseillé et acheté : Big Thunder Mountain, retour 11:15, 56 € (gain 85 min). |
| 10:25 | Imprévu | Crush’s Coaster affiche 90 min d’attente. |
| 11:24 | Étape | The Twilight Zone Tower of Terror (attente 53 min (annoncé 45)) : 10:27 → 11:24, 5 min à pied. |
| 12:00 | Imprévu | Tower of Terror tombera en panne à 13:10 (inconnu du groupe). |
| 12:00 | Appli | Alerte : Impossible d’arriver à temps pour Big Thunder Mountain. |
| 12:05 | Étape | Big Thunder Mountain (Premier Access, attente 10 min (annoncé 10)) : 11:51 → 12:05, 27 min à pied. |
| 12:48 | Étape | Indiana Jones and the Temple of Peril (attente 33 min (annoncé 40)) : 12:13 → 12:48, 8 min à pied. |
| 13:17 | Étape | Cool Post (quick, 25 min (prévu 25)) : 12:52 → 13:17, 4 min à pied. |
| 14:56 | Étape | Big Thunder Mountain (attente 90 min (annoncé 95)) : 13:22 → 14:56, 5 min à pied. |
| 16:00 | Imprévu | Un ado veut faire Hyperspace Mountain une troisième fois. |
| 16:35 | Étape | Avengers Assemble: Flight Force (attente 71 min (annoncé 85)) : 15:22 → 16:35, 26 min à pied. |
| 17:56 | Étape | Star Wars Hyperspace Mountain (attente 55 min (annoncé 65)) : 16:58 → 17:56, 23 min à pied. |
| 18:45 | Étape | Star Wars Hyperspace Mountain (attente 46 min (annoncé 55)) : 17:56 → 18:45, 0 min à pied. |
| 19:39 | Étape | Star Wars Hyperspace Mountain (attente 51 min (annoncé 50)) : 18:45 → 19:39, 0 min à pied. |
| 20:11 | Étape | Cool Station (quick, 30 min (prévu 25)) : 19:41 → 20:11, 2 min à pied. |
| 20:41 | Étape | Star Tours: The Adventures Continue (attente 22 min (annoncé 25)) : 20:14 → 20:41, 3 min à pied. |
| 20:41 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:45. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:46) : 20:46 → 21:55, 5 min à pied. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 20:41 · Spectacle nocturne du Château : arrivée 49 min avant le début ; l’appli n’a rien proposé à faire entre-temps.

### Angles morts

_Aucun._
