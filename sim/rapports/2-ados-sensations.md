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
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 519 min |
| Marche réelle | 131 min (5.3 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 21 min |
| Changements de parc / de land | 4 / 3 |
| Plans recalculés | 12 |
| Premier Access acheté | 52 € |
| Requêtes au flux | destinations 1, children 2, live 34, schedule 2, osm 1, other 16 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:15 | Appli | Visite programmée : l’appli conseille de commencer par Disneyland Park (Disneyland Park : 6/6 incontournables, 395 min d’attente ; Disney Adventure World : 6/6 incontournables, 395 min d’attente). |
| 09:15 | Arrivée | Arrivée 09:15. Plan initial : 15 étapes, 6/6 incontournables, 440 min d'attente prévues. |
| 09:15 | Appli | Hors plan dès le départ : Spider-Man W.E.B. Adventure (time). |
| 09:15 | Appli | Alerte : C’est parti : la visite commence par Disneyland Park. Le plan suit maintenant les attentes en direct. |
| 09:48 | Étape | Indiana Jones and the Temple of Peril (attente 16 min (annoncé 15)) : 09:30 → 09:48, 9 min à pied. |
| 09:48 | Appli | Premier Access conseillé et acheté : Avengers Assemble: Flight Force, retour 10:40, 52 € (gain 75 min). |
| 10:25 | Imprévu | Crush’s Coaster affiche 90 min d’attente. |
| 11:01 | Étape | Big Thunder Mountain (attente 61 min (annoncé 50)) : 09:56 → 11:01, 8 min à pied. |
| 11:01 | Appli | Alerte : Partez vers Avengers Assemble: Flight Force au plus tard à 11:11. |
| 11:01 | Appli | Alerte : Partez vers Avengers Assemble: Flight Force au plus tard à 11:12. |
| 11:39 | Étape | Avengers Assemble: Flight Force (Premier Access, attente 10 min (annoncé 10)) : 11:27 → 11:39, 26 min à pied. |
| 11:39 | Appli | Alerte : Impossible d’arriver à temps pour Avengers Assemble: Flight Force. |
| 12:00 | Imprévu | Tower of Terror tombera en panne à 13:10 (inconnu du groupe). |
| 12:49 | Étape | Star Tours: The Adventures Continue (attente 42 min (annoncé 40)) : 12:02 → 12:49, 23 min à pied. |
| 13:16 | Étape | Rocket Café (quick, 25 min (prévu 25)) : 12:51 → 13:16, 2 min à pied. |
| 13:16 | Appli | Alerte : The Twilight Zone Tower of Terror est en panne. Le plan a été recalculé. |
| 14:20 | Étape | Star Wars Hyperspace Mountain (attente 58 min (annoncé 70)) : 13:19 → 14:20, 3 min à pied. |
| 14:20 | Appli | Alerte : The Twilight Zone Tower of Terror a rouvert. |
| 16:00 | Imprévu | Un ado veut faire Hyperspace Mountain une troisième fois. |
| 16:56 | Étape | Crush's Coaster (attente 129 min (annoncé 125)) : 14:44 → 16:56, 24 min à pied. |
| 18:03 | Étape | The Twilight Zone Tower of Terror (attente 58 min (annoncé 60)) : 17:01 → 18:03, 5 min à pied. |
| 19:25 | Étape | Star Wars Hyperspace Mountain (attente 56 min (annoncé 55)) : 18:26 → 19:25, 23 min à pied. |
| 19:57 | Étape | Cool Station (quick, 30 min (prévu 25)) : 19:27 → 19:57, 2 min à pied. |
| 20:43 | Étape | Star Wars Hyperspace Mountain (attente 41 min (annoncé 40)) : 19:59 → 20:43, 2 min à pied. |
| 20:43 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:48. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:47) : 20:47 → 21:55, 4 min à pied. |

## Rapport QA

### Succès

- 09:48 · Visite programmée : première attraction dans le parc conseillé (Indiana Jones and the Temple of Peril).

### Échecs (bugs)

_Aucun._

### Frictions

- 20:43 · Spectacle nocturne du Château : arrivée 48 min avant le début ; l’appli n’a rien proposé à faire entre-temps.

### Angles morts

_Aucun._
