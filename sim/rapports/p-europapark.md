# Panorama : Europa-Park

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Europa-Park (flux synthétique bâti sur la copie OpenStreetMap du parc : 93 attractions, 2 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Skandinavien de 11:00 à 12:00.
  - VirtualLine: blue fire Megacoaster affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 13 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 329 min |
| Marche réelle | 43 min (1.2 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 34 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 16 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 25, destinations 1, children 1, live 23, schedule 1, meteo 20 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 08:50 | Arrivée | Arrivée 08:50. Plan initial : 10 étapes, 4/4 incontournables, 135 min d'attente prévues. |
| 09:17 | Étape | Skandinavien (attente 12 min (annoncé 10)) : 09:00 → 09:17, 6 min à pied. |
| 09:40 | Étape | VirtualLine: blue fire Megacoaster (attente 15 min (annoncé 15)) : 09:20 → 09:40, 3 min à pied. |
| 10:07 | Étape | Whale Adventures - Northern Lights (attente 20 min (annoncé 20)) : 09:42 → 10:07, 2 min à pied. |
| 10:39 | Étape | Portugal (attente 22 min (annoncé 20)) : 10:12 → 10:39, 5 min à pied. |
| 10:55 | Imprévu | Skandinavien tombe en panne (11:00–12:00). |
| 11:08 | Étape | Atlantica SuperSplash (attente 22 min (annoncé 25)) : 10:41 → 11:08, 2 min à pied. |
| 11:54 | Étape | Österreich (attente 35 min (annoncé 30)) : 11:14 → 11:54, 6 min à pied. |
| 12:31 | Étape | Alpenexpress „Enzian“ (attente 29 min (annoncé 35)) : 11:57 → 12:31, 3 min à pied. |
| 12:55 | Imprévu | VirtualLine: blue fire Megacoaster : attente doublée (13:00–15:00). |
| 13:18 | Étape | Märchenwald (attente 38 min (annoncé 40)) : 12:35 → 13:18, 4 min à pied. |
| 14:05 | Étape | Jack’s Deli (quick, 45 min (prévu 40)) : 13:20 → 14:05, 2 min à pied. |
| 14:05 | Appli | 119 min avant « Globe Theater » : on fait Wichtelhausen. |
| 14:34 | Étape | Wichtelhausen (attente 22 min (annoncé 20)) : 14:07 → 14:34, 2 min à pied. |
| 14:34 | Appli | Alerte : Pluie dans 56 min (vers 15:30), pendant environ 30 min. À l’abri près d’ici : Arthur (25 min d’attente). |
| 14:34 | Appli | 92 min avant « Globe Theater » : on fait Wichtelhausen. |
| 15:01 | Étape | Wichtelhausen (attente 22 min (annoncé 20)) : 14:34 → 15:01, 0 min à pied. |
| 15:01 | Appli | 65 min avant « Globe Theater » : on fait Wichtelhausen. |
| 15:27 | Étape | Wichtelhausen (attente 21 min (annoncé 20)) : 15:01 → 15:27, 0 min à pied. |
| 15:27 | Appli | 39 min avant « Globe Theater » : on fait Wichtelhausen. |
| 15:53 | Étape | Wichtelhausen (attente 21 min (annoncé 20)) : 15:27 → 15:53, 0 min à pied. |
| 15:53 | Appli | Alerte : Partez vers Globe Theater au plus tard à 16:06. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 1 min à pied. |
| 16:50 | Étape | Globe Theater (spectacle 16:30, arrivée 15:57) : 15:57 → 16:50, 4 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait London Bus. |
| 17:14 | Étape | London Bus (attente 17 min (annoncé 20)) : 16:52 → 17:14, 2 min à pied. |
| 17:14 | Appli | Alerte : London Bus ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
