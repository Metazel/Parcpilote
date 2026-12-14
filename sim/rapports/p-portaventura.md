# Panorama : PortAventura World

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : PortAventura World (flux synthétique bâti sur la copie OpenStreetMap du parc : 63 attractions, 9 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Junior Red Force de 11:00 à 12:00.
  - Red Force affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 3/4 (manqués : Red Force) |
| Attractions faites | 5 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 281 min |
| Marche réelle | 126 min (4.2 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 40 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 6 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 1, destinations 1, children 1, live 14, schedule 1, meteo 12 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 170 min d'attente prévues. |
| 10:40 | Étape | Shambhala (attente 33 min (annoncé 15)) : 10:02 → 10:40, 12 min à pied. |
| 10:55 | Imprévu | Junior Red Force tombe en panne (11:00–12:00). |
| 11:49 | Étape | Tami Tami (attente 55 min (annoncé 55)) : 10:49 → 11:49, 9 min à pied. |
| 11:49 | Appli | Alerte : Junior Red Force est en panne. Le plan a été recalculé. |
| 12:36 | Étape | El Salto de Blas (attente 41 min (annoncé 50)) : 11:50 → 12:36, 1 min à pied. |
| 12:36 | Appli | Alerte : Junior Red Force a rouvert. |
| 12:55 | Imprévu | Red Force : attente doublée (13:00–15:00). |
| 13:22 | Étape | Cookie Monster Corner (quick, 45 min (prévu 40)) : 12:37 → 13:22, 1 min à pied. |
| 14:40 | Étape | Junior Red Force (attente 58 min (annoncé 65)) : 13:37 → 14:40, 15 min à pied. |
| 14:40 | Appli | Alerte : Pluie dans 50 min (vers 15:30), pendant environ 30 min. À l’abri près d’ici : Ocine (25 min d’attente). |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 4 min à pied. |
| 16:14 | Appli | Alerte : Partez vers Stage au plus tard à 15:20. |
| 16:50 | Étape | Stage (spectacle 16:30, arrivée 16:00) : 16:00 → 16:50, 40 min à pied. |
| 18:39 | Étape | Kids Tower (attente 64 min (annoncé 50)) : 17:30 → 18:39, 40 min à pied. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 14:40 · 40 min sans rien à faire avant « Stage » : l’appli n’a rien proposé qui tienne.

### Angles morts

_Aucun._
