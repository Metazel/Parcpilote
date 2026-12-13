# Profil « Fans du parc »

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Disneyland Paris (journée synthétique)
- **Groupe** : 2 habitués, de l’ouverture à la fermeture.
- **Environnement simulé** :
  - Affluence forte : attentes de pointe ×1,3.
  - Liste construite par le profil de visite seul, réglages conseillés enregistrés.
  - Attente réelle = attente affichée ±20 %.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 8/10 (manqués : Crush's Coaster, Big Thunder Mountain) |
| Attractions faites | 9 |
| Spectacles à l’heure / en retard | 2 / 0 |
| Attente réelle | 556 min |
| Marche réelle | 87 min (3.4 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 15 min |
| Changements de parc / de land | 1 / 7 |
| Plans recalculés | 12 |
| Premier Access acheté | 0 € |
| Requêtes au flux | destinations 1, children 2, live 28, schedule 2, osm 1, other 12 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:30 | Appli | Profil de visite « Fans du parc » : 20 choix dans la liste. |
| 09:30 | Appli | Visite programmée : l’appli conseille de commencer par Disney Adventure World (Disney Adventure World : 10/10 incontournables, 390 min d’attente ; Disneyland Park : 9/10 incontournables, 290 min d’attente). |
| 09:30 | Arrivée | Arrivée 09:30. Plan initial : 13 étapes, 8/10 incontournables, 395 min d'attente prévues. |
| 09:30 | Appli | Hors plan dès le départ : Frozen Ever After (time). |
| 09:30 | Appli | Hors plan dès le départ : Crush's Coaster (time). |
| 09:30 | Appli | Hors plan dès le départ : Mickey and the Magician (time). |
| 09:30 | Appli | Hors plan dès le départ : Buzz Lightyear Laser Blast (time). |
| 09:30 | Appli | Hors plan dès le départ : Indiana Jones and the Temple of Peril (time). |
| 09:30 | Appli | Hors plan dès le départ : The Twilight Zone Tower of Terror (time). |
| 09:30 | Appli | Hors plan dès le départ : "it's a small world" (time). |
| 09:30 | Appli | Hors plan dès le départ : Phantom Manor (time). |
| 09:30 | Appli | Alerte : C’est parti : la visite commence par Disney Adventure World. Le plan suit maintenant les attentes en direct. |
| 10:20 | Étape | Avengers Assemble: Flight Force (attente 40 min (annoncé 40)) : 09:38 → 10:20, 8 min à pied. |
| 11:10 | Étape | Spider-Man W.E.B. Adventure (attente 43 min (annoncé 40)) : 10:22 → 11:10, 2 min à pied. |
| 12:27 | Étape | Ratatouille : L’Aventure Totalement Toquée de Rémy (attente 58 min (annoncé 50)) : 11:24 → 12:27, 14 min à pied. |
| 13:23 | Étape | RC Racer (attente 47 min (annoncé 40)) : 12:34 → 13:23, 7 min à pied. |
| 14:09 | Étape | Café Luminosity (quick, 45 min (prévu 45)) : 13:24 → 14:09, 1 min à pied. |
| 16:25 | Étape | Frozen Ever After (attente 127 min (annoncé 110)) : 14:12 → 16:25, 3 min à pied. |
| 17:55 | Étape | Parade de l'après-midi (spectacle 17:30, arrivée 16:49) : 16:49 → 17:55, 24 min à pied. |
| 18:46 | Étape | Autopia (attente 40 min (annoncé 45)) : 18:01 → 18:46, 6 min à pied. |
| 20:01 | Étape | Peter Pan's Flight (attente 67 min (annoncé 60)) : 18:51 → 20:01, 5 min à pied. |
| 20:36 | Étape | Phantom Manor (attente 23 min (annoncé 20)) : 20:07 → 20:36, 6 min à pied. |
| 20:36 | Appli | Alerte : Partez vers Spectacle nocturne du Château au plus tard à 20:43. |
| 21:55 | Étape | Spectacle nocturne du Château (spectacle 21:35, arrivée 20:43) : 20:43 → 21:55, 7 min à pied. |
| 22:20 | Étape | Star Wars Hyperspace Mountain (attente 18 min (annoncé 20)) : 21:59 → 22:20, 4 min à pied. |

## Rapport QA

### Succès

- 10:20 · Visite programmée : première attraction dans le parc conseillé (Avengers Assemble: Flight Force).

### Échecs (bugs)

_Aucun._

### Frictions

- 20:36 · Spectacle nocturne du Château : arrivée 52 min avant le début ; l’appli n’a rien proposé à faire entre-temps.

### Angles morts

_Aucun._
