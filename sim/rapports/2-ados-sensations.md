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
| Attractions faites | 9 |
| Spectacles à l’heure / en retard | 2 / 0 |
| Attente réelle | 495 min |
| Marche réelle | 127 min (4.9 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 24 min |
| Changements de parc / de land | 3 / 6 |
| Plans recalculés | 13 |
| Premier Access acheté | 52 € |
| Requêtes au flux | destinations 1, children 2, live 34, schedule 2, osm 1, other 15 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:15 | Appli | Visite programmée : l’appli conseille de commencer par Disney Adventure World (Disney Adventure World : 7/7 incontournables, 370 min d’attente ; Disneyland Park : 7/7 incontournables, 380 min d’attente). |
| 09:15 | Arrivée | Arrivée 09:15. Plan initial : 14 étapes, 7/7 incontournables, 370 min d'attente prévues. |
| 09:15 | Appli | Hors plan dès le départ : RC Racer (time). |
| 09:15 | Appli | Hors plan dès le départ : Spider-Man W.E.B. Adventure (time). |
| 09:15 | Appli | Hors plan dès le départ : Pirates of the Caribbean (time). |
| 09:15 | Appli | Alerte : C’est parti : la visite commence par Disney Adventure World. Le plan suit maintenant les attentes en direct. |
| 10:22 | Étape | Crush's Coaster (attente 49 min (annoncé 35)) : 09:30 → 10:22, 6 min à pied. |
| 10:22 | Appli | Premier Access conseillé et acheté : Avengers Assemble: Flight Force, retour 11:10, 52 € (gain 80 min). |
| 10:25 | Imprévu | Crush’s Coaster affiche 90 min d’attente. |
| 11:24 | Étape | The Twilight Zone Tower of Terror (attente 53 min (annoncé 45)) : 10:27 → 11:24, 5 min à pied. |
| 11:48 | Étape | Avengers Assemble: Flight Force (Premier Access, attente 10 min (annoncé 10)) : 11:36 → 11:48, 12 min à pied. |
| 11:48 | Appli | Alerte : Partez vers Avengers Assemble: Flight Force au plus tard à 11:57. |
| 12:00 | Imprévu | Tower of Terror tombera en panne à 13:10 (inconnu du groupe). |
| 12:58 | Étape | Star Tours: The Adventures Continue (attente 42 min (annoncé 40)) : 12:11 → 12:58, 23 min à pied. |
| 13:25 | Étape | Rocket Café (quick, 25 min (prévu 25)) : 13:00 → 13:25, 2 min à pied. |
| 14:28 | Étape | Star Wars Hyperspace Mountain (attente 57 min (annoncé 70)) : 13:28 → 14:28, 3 min à pied. |
| 15:35 | Étape | Indiana Jones and the Temple of Peril (attente 56 min (annoncé 55)) : 14:37 → 15:35, 9 min à pied. |
| 15:35 | Appli | Alerte : Partez vers TOGETHER: a Pixar Musical Adventure au plus tard à 15:42. |
| 16:00 | Imprévu | Un ado veut faire Hyperspace Mountain une troisième fois. |
| 17:10 | Étape | TOGETHER: a Pixar Musical Adventure (spectacle 16:45, arrivée 15:58) : 15:58 → 17:10, 23 min à pied. |
| 17:10 | Contrôle | Big Thunder Mountain : 85 min annoncées, 65 min en vrai. |
| 18:43 | Étape | Big Thunder Mountain (attente 65 min (annoncé 85)) : 17:34 → 18:43, 24 min à pied. |
| 19:46 | Étape | Star Wars Hyperspace Mountain (attente 51 min (annoncé 50)) : 18:52 → 19:46, 9 min à pied. |
| 20:18 | Étape | Cool Station (quick, 30 min (prévu 25)) : 19:48 → 20:18, 2 min à pied. |
| 20:18 | Appli | 30 min avant « Spectacle nocturne du Château » : on fait Casey Jr. – le Petit Train du Cirque. |
| 20:38 | Étape | Casey Jr. – le Petit Train du Cirque (attente 13 min (annoncé 15)) : 20:22 → 20:38, 4 min à pied. |
| 20:38 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:45. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:43) : 20:43 → 21:55, 5 min à pied. |

## Rapport QA

### Succès

- 10:22 · Visite programmée : première attraction dans le parc conseillé (Crush's Coaster).

### Échecs (bugs)

_Aucun._

### Frictions

- 15:35 · TOGETHER: a Pixar Musical Adventure : arrivée 47 min avant le début ; l’appli n’a rien proposé à faire entre-temps.
- 20:38 · Spectacle nocturne du Château : arrivée 52 min avant le début ; l’appli n’a rien proposé à faire entre-temps.

### Angles morts

_Aucun._
