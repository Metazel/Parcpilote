# Panorama : Walibi Holland

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Walibi Holland (flux synthétique bâti sur la copie OpenStreetMap du parc : 37 attractions, 1 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Xpress: Platform 13 de 11:00 à 12:00.
  - Condor affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 3/4 (manqués : Condor) |
| Attractions faites | 7 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 295 min |
| Marche réelle | 48 min (1.4 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 35 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 10 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 1, destinations 1, children 1, live 16, schedule 1, meteo 13 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 165 min d'attente prévues. |
| 09:50 | Contrôle | Xpress: Platform 13 : 15 min annoncées, 43 min en vrai. |
| 10:48 | Étape | Xpress: Platform 13 (attente 43 min (annoncé 15)) : 10:00 → 10:48, 5 min à pied. |
| 10:55 | Imprévu | Xpress: Platform 13 tombe en panne (11:00–12:00). |
| 11:44 | Étape | Crazy River (attente 43 min (annoncé 45)) : 10:56 → 11:44, 8 min à pied. |
| 12:58 | Étape | Drako (attente 62 min (annoncé 55)) : 11:51 → 12:58, 7 min à pied. |
| 12:58 | Imprévu | Condor : attente doublée (13:00–15:00). |
| 13:47 | Étape | Dizzies Ice Cream (quick, 45 min (prévu 40)) : 13:02 → 13:47, 4 min à pied. |
| 14:50 | Étape | Lost Gravity (attente 56 min (annoncé 55)) : 13:49 → 14:50, 2 min à pied. |
| 14:50 | Appli | Alerte : Pluie dans 40 min (vers 15:30), pendant environ 30 min. |
| 14:50 | Appli | 63 min avant « Main Stage » : on fait Super Swing. |
| 15:17 | Étape | Super Swing (attente 15 min (annoncé 15)) : 14:57 → 15:17, 7 min à pied. |
| 15:17 | Appli | 36 min avant « Main Stage » : on fait Super Swing. |
| 15:37 | Étape | Super Swing (attente 15 min (annoncé 15)) : 15:17 → 15:37, 0 min à pied. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 2 min à pied. |
| 16:50 | Étape | Main Stage (spectacle 16:30, arrivée 15:44) : 15:44 → 16:50, 7 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait Le Tour des Jardins. |
| 17:14 | Étape | Le Tour des Jardins (attente 15 min (annoncé 15)) : 16:54 → 17:14, 4 min à pied. |
| 17:14 | Appli | Alerte : Le Tour des Jardins ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 15:37 · Main Stage : arrivée 46 min avant le début ; l’appli n’a rien proposé à faire entre-temps.

### Angles morts

_Aucun._
