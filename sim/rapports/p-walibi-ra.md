# Panorama : Walibi Rhône-Alpes

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Walibi Rhône-Alpes (flux synthétique bâti sur la copie OpenStreetMap du parc : 31 attractions, 0 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Rencontre avec la mascotte Walibi de 11:00 à 12:00.
  - Le pouvoir de Gaïa affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 8 |
| Spectacles à l’heure / en retard | 0 / 0 |
| Attente réelle | 292 min |
| Marche réelle | 62 min (1.5 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 36 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 11 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 1, destinations 1, children 1, live 15, schedule 1, meteo 13 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 9 étapes, 4/4 incontournables, 165 min d'attente prévues. |
| 10:25 | Étape | Rencontre avec la mascotte Walibi (attente 20 min (annoncé 15)) : 10:00 → 10:25, 4 min à pied. |
| 10:55 | Imprévu | Rencontre avec la mascotte Walibi tombe en panne (11:00–12:00). |
| 11:03 | Étape | Volt-O-Vent (attente 25 min (annoncé 25)) : 10:33 → 11:03, 8 min à pied. |
| 11:35 | Étape | Timber (attente 26 min (annoncé 25)) : 11:04 → 11:35, 1 min à pied. |
| 12:11 | Étape | WoodStock Express (attente 29 min (annoncé 30)) : 11:37 → 12:11, 2 min à pied. |
| 12:51 | Étape | MonORail (attente 33 min (annoncé 35)) : 12:13 → 12:51, 2 min à pied. |
| 12:55 | Imprévu | Le pouvoir de Gaïa : attente doublée (13:00–15:00). |
| 13:39 | Étape | Wild Rock Café (quick, 45 min (prévu 40)) : 12:54 → 13:39, 3 min à pied. |
| 15:05 | Étape | Le pouvoir de Gaïa (attente 78 min (annoncé 70)) : 13:42 → 15:05, 3 min à pied. |
| 15:05 | Appli | Alerte : Pluie dans 25 min (vers 15:30), pendant environ 30 min. |
| 15:59 | Étape | Bambooz River (attente 32 min (annoncé 30)) : 15:22 → 15:59, 17 min à pied. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 4 min à pied. |
| 16:14 | Étape | Mystic : abandonnée en cours de route ou de file. |
| 17:00 | Étape | Mystic (attente 34 min (annoncé 40)) : 16:21 → 17:00, 7 min à pied. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 16:14 · Mystic : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.

### Angles morts

_Aucun._
