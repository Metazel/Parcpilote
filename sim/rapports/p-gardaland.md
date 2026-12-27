# Panorama : Gardaland

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Gardaland (flux synthétique bâti sur la copie OpenStreetMap du parc : 46 attractions, 5 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Mammut de 11:00 à 12:00.
  - Dragon Rush affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 3/4 (manqués : Dragon Rush) |
| Attractions faites | 5 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 307 min |
| Marche réelle | 53 min (1.3 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 30 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 9 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 25, destinations 1, children 1, live 13, schedule 1, meteo 11 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 170 min d'attente prévues. |
| 09:50 | Contrôle | Mammut : 15 min annoncées, 49 min en vrai. |
| 10:57 | Étape | Mammut (attente 49 min (annoncé 15)) : 10:03 → 10:57, 13 min à pied. |
| 10:57 | Imprévu | Mammut tombe en panne (11:00–12:00). |
| 12:02 | Étape | Raptor (attente 52 min (annoncé 45)) : 11:05 → 12:02, 8 min à pied. |
| 12:59 | Étape | Shaman (attente 43 min (annoncé 45)) : 12:11 → 12:59, 9 min à pied. |
| 12:59 | Imprévu | Dragon Rush : attente doublée (13:00–15:00). |
| 13:47 | Étape | Restauration (quick, 45 min (prévu 40)) : 13:02 → 13:47, 3 min à pied. |
| 15:07 | Étape | OrtoBruco Tour (attente 72 min (annoncé 70)) : 13:50 → 15:07, 3 min à pied. |
| 15:07 | Appli | Alerte : Pluie dans 23 min (vers 15:30), pendant environ 30 min. À l’abri près d’ici : 4D Cinema (40 min d’attente). |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 2 min à pied. |
| 16:10 | Appli | Alerte : Partez vers Pagoda Giappoese au plus tard à 16:08. |
| 16:10 | Étape | Wolf Legend : abandonnée en cours de route ou de file. |
| 16:50 | Étape | Pagoda Giappoese (spectacle 16:30, arrivée 16:12) : 16:12 → 16:50, 2 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait Jumanji: The Labyrinth. |
| 17:12 | Étape | Jumanji: The Labyrinth (attente 10 min (annoncé 15)) : 16:57 → 17:12, 7 min à pied. |
| 17:12 | Appli | Alerte : Jumanji: The Labyrinth ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 16:10 · Wolf Legend : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.

### Angles morts

_Aucun._
