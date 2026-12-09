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
| Attractions faites | 8 |
| Spectacles à l’heure / en retard | 2 / 0 |
| Attente réelle | 491 min |
| Marche réelle | 140 min (5.3 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 20 min |
| Changements de parc / de land | 4 / 5 |
| Plans recalculés | 12 |
| Premier Access acheté | 48 € |
| Requêtes au flux | destinations 1, children 2, live 32, schedule 2, osm 1, other 15 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:15 | Appli | Visite programmée : l’appli conseille de commencer par Disneyland Park (Disneyland Park : 7/7 incontournables, 380 min d’attente ; Disney Adventure World : 6/7 incontournables, 395 min d’attente). |
| 09:15 | Arrivée | Arrivée 09:15. Plan initial : 15 étapes, 7/7 incontournables, 405 min d'attente prévues. |
| 09:15 | Appli | Hors plan dès le départ : Spider-Man W.E.B. Adventure (time). |
| 09:15 | Appli | Hors plan dès le départ : Pirates of the Caribbean (time). |
| 09:15 | Appli | Alerte : C’est parti : la visite commence par Disneyland Park. Le plan suit maintenant les attentes en direct. |
| 09:15 | Contrôle | Big Thunder Mountain : 25 min annoncées, 52 min en vrai. |
| 10:26 | Étape | Big Thunder Mountain (attente 52 min (annoncé 25)) : 09:30 → 10:26, 10 min à pied. |
| 10:26 | Imprévu | Crush’s Coaster affiche 90 min d’attente. |
| 10:26 | Appli | Premier Access conseillé et acheté : The Twilight Zone Tower of Terror, retour 11:10, 48 € (gain 55 min). |
| 11:04 | Étape | Indiana Jones and the Temple of Peril (attente 28 min (annoncé 30)) : 10:34 → 11:04, 8 min à pied. |
| 11:44 | Étape | The Twilight Zone Tower of Terror (Premier Access, attente 10 min (annoncé 10)) : 11:30 → 11:44, 26 min à pied. |
| 11:44 | Appli | Alerte : Impossible d’arriver à temps pour The Twilight Zone Tower of Terror. |
| 12:00 | Imprévu | Tower of Terror tombera en panne à 13:10 (inconnu du groupe). |
| 13:04 | Étape | Star Wars Hyperspace Mountain (attente 54 min (annoncé 60)) : 12:07 → 13:04, 23 min à pied. |
| 13:31 | Étape | Cool Station (quick, 25 min (prévu 25)) : 13:06 → 13:31, 2 min à pied. |
| 13:31 | Appli | Alerte : Partez vers TOGETHER: a Pixar Musical Adventure au plus tard à 13:44. |
| 15:10 | Étape | TOGETHER: a Pixar Musical Adventure (spectacle 14:45, arrivée 13:50) : 13:50 → 15:10, 19 min à pied. |
| 16:00 | Imprévu | Un ado veut faire Hyperspace Mountain une troisième fois. |
| 17:12 | Étape | Crush's Coaster (attente 114 min (annoncé 110)) : 15:15 → 17:12, 5 min à pied. |
| 18:28 | Étape | Avengers Assemble: Flight Force (attente 61 min (annoncé 65)) : 17:25 → 18:28, 13 min à pied. |
| 19:45 | Étape | Star Wars Hyperspace Mountain (attente 51 min (annoncé 55)) : 18:51 → 19:45, 23 min à pied. |
| 20:17 | Étape | Cool Station (quick, 30 min (prévu 25)) : 19:47 → 20:17, 2 min à pied. |
| 20:17 | Appli | 31 min avant « Spectacle nocturne du Château » : on fait Casey Jr. – le Petit Train du Cirque. |
| 20:37 | Étape | Casey Jr. – le Petit Train du Cirque (attente 13 min (annoncé 15)) : 20:21 → 20:37, 4 min à pied. |
| 20:37 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:45. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:42) : 20:42 → 21:55, 5 min à pied. |

## Rapport QA

### Succès

- 10:26 · Visite programmée : première attraction dans le parc conseillé (Big Thunder Mountain).

### Échecs (bugs)

_Aucun._

### Frictions

- 13:31 · TOGETHER: a Pixar Musical Adventure : arrivée 55 min avant le début ; l’appli n’a rien proposé à faire entre-temps.
- 20:37 · Spectacle nocturne du Château : arrivée 53 min avant le début ; l’appli n’a rien proposé à faire entre-temps.

### Angles morts

_Aucun._
