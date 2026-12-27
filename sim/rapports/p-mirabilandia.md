# Panorama : Mirabilandia

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Mirabilandia (flux synthétique bâti sur la copie OpenStreetMap du parc : 50 attractions, 1 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Autosplash de 11:00 à 12:00.
  - Pepsi theatre affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 9 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 257 min |
| Marche réelle | 46 min (1.6 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 55 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 13 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 1, destinations 1, children 1, live 18, schedule 1, meteo 15 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 165 min d'attente prévues. |
| 10:26 | Étape | Autosplash (attente 21 min (annoncé 15)) : 10:00 → 10:26, 6 min à pied. |
| 10:59 | Étape | Dora’s Train Adventure (attente 23 min (annoncé 25)) : 10:31 → 10:59, 5 min à pied. |
| 10:59 | Imprévu | Autosplash tombe en panne (11:00–12:00). |
| 11:31 | Étape | Pepsi theatre (attente 25 min (annoncé 30)) : 11:01 → 11:31, 2 min à pied. |
| 12:06 | Étape | Monosauro (attente 25 min (annoncé 25)) : 11:36 → 12:06, 5 min à pied. |
| 12:46 | Étape | Ingresso (attente 30 min (annoncé 30)) : 12:11 → 12:46, 5 min à pied. |
| 12:55 | Imprévu | Pepsi theatre : attente doublée (13:00–15:00). |
| 13:33 | Étape | Café Zero Point (quick, 45 min (prévu 40)) : 12:48 → 13:33, 2 min à pied. |
| 14:18 | Étape | Bicisauro (attente 36 min (annoncé 30)) : 13:37 → 14:18, 4 min à pied. |
| 14:56 | Étape | Rexplorer (attente 31 min (annoncé 35)) : 14:20 → 14:56, 2 min à pied. |
| 14:56 | Appli | Alerte : Pluie dans 34 min (vers 15:30), pendant environ 30 min. |
| 15:39 | Étape | Rubble’s Rapids (attente 32 min (annoncé 40)) : 15:02 → 15:39, 6 min à pied. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 2 min à pied. |
| 16:10 | Appli | Alerte : Partez vers Nickelodeon Theater au plus tard à 16:07. |
| 16:50 | Étape | Nickelodeon Theater (spectacle 16:30, arrivée 16:13) : 16:13 → 16:50, 3 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait Bikini Bottom Express. |
| 17:14 | Étape | Bikini Bottom Express (attente 17 min (annoncé 20)) : 16:52 → 17:14, 2 min à pied. |
| 17:14 | Appli | Alerte : Bikini Bottom Express ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
