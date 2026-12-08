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
| Attractions faites | 11 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 545 min |
| Marche réelle | 98 min (4.2 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 9 min |
| Changements de parc / de land | 1 / 7 |
| Plans recalculés | 14 |
| Premier Access acheté | 52 € |
| Requêtes au flux | destinations 1, children 2, live 36, schedule 2, osm 1, other 16 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:15 | Arrivée | Arrivée 09:15. Plan initial : 15 étapes, 6/6 incontournables, 440 min d'attente prévues. |
| 09:15 | Appli | Hors plan dès le départ : Spider-Man W.E.B. Adventure (time). |
| 10:22 | Étape | Crush's Coaster (attente 49 min (annoncé 35)) : 09:30 → 10:22, 6 min à pied. |
| 10:22 | Appli | Premier Access conseillé et acheté : Avengers Assemble: Flight Force, retour 11:10, 52 € (gain 80 min). |
| 10:25 | Imprévu | Crush’s Coaster affiche 90 min d’attente. |
| 11:24 | Étape | The Twilight Zone Tower of Terror (attente 53 min (annoncé 45)) : 10:27 → 11:24, 5 min à pied. |
| 11:48 | Étape | Avengers Assemble: Flight Force (Premier Access, attente 10 min (annoncé 10)) : 11:36 → 11:48, 12 min à pied. |
| 11:48 | Appli | Alerte : Partez vers Avengers Assemble: Flight Force au plus tard à 11:57. |
| 12:00 | Imprévu | Tower of Terror tombera en panne à 13:10 (inconnu du groupe). |
| 13:08 | Étape | Star Wars Hyperspace Mountain (attente 54 min (annoncé 60)) : 12:11 → 13:08, 23 min à pied. |
| 13:35 | Étape | Cool Station (quick, 25 min (prévu 25)) : 13:10 → 13:35, 2 min à pied. |
| 14:37 | Étape | Star Wars Hyperspace Mountain (attente 57 min (annoncé 70)) : 13:37 → 14:37, 2 min à pied. |
| 16:00 | Imprévu | Un ado veut faire Hyperspace Mountain une troisième fois. |
| 16:17 | Étape | Big Thunder Mountain (attente 87 min (annoncé 95)) : 14:46 → 16:17, 9 min à pied. |
| 17:16 | Étape | Phantom Manor (attente 48 min (annoncé 40)) : 16:22 → 17:16, 5 min à pied. |
| 18:09 | Étape | Indiana Jones and the Temple of Peril (attente 46 min (annoncé 45)) : 17:21 → 18:09, 5 min à pied. |
| 18:52 | Étape | Star Tours: The Adventures Continue (attente 28 min (annoncé 30)) : 18:19 → 18:52, 10 min à pied. |
| 19:49 | Étape | Star Wars Hyperspace Mountain (attente 51 min (annoncé 50)) : 18:55 → 19:49, 3 min à pied. |
| 20:21 | Étape | Cool Station (quick, 30 min (prévu 25)) : 19:51 → 20:21, 2 min à pied. |
| 20:21 | Appli | 27 min avant « Spectacle nocturne du Château » : on fait Casey Jr. – le Petit Train du Cirque. |
| 20:41 | Étape | Casey Jr. – le Petit Train du Cirque (attente 13 min (annoncé 15)) : 20:25 → 20:41, 4 min à pied. |
| 20:41 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:45. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:46) : 20:46 → 21:55, 5 min à pied. |
| 22:00 | Étape | Pirates of the Caribbean : fermée à l'arrivée, signalée. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 20:41 · Spectacle nocturne du Château : arrivée 49 min avant le début ; l’appli n’a rien proposé à faire entre-temps.
- 21:55 · Pirates of the Caribbean fermée à l'arrivée (22:00) : panne survenue pendant le trajet.

### Angles morts

_Aucun._
