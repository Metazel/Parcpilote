# Panorama : Nigloland

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Nigloland (flux synthétique bâti sur la copie OpenStreetMap du parc : 33 attractions, 0 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Krampus Expédition de 11:00 à 12:00.
  - La Descente en Schlitt’ affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 6 |
| Spectacles à l’heure / en retard | 0 / 0 |
| Attente réelle | 327 min |
| Marche réelle | 37 min (0.9 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 36 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 9 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, destinations 1, children 1, live 15, schedule 1, other 24, meteo 12 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 9 étapes, 4/4 incontournables, 165 min d'attente prévues. |
| 09:50 | Contrôle | Krampus Expédition : 15 min annoncées, 37 min en vrai. |
| 10:42 | Étape | Krampus Expédition (attente 37 min (annoncé 15)) : 10:00 → 10:42, 4 min à pied. |
| 10:55 | Imprévu | Krampus Expédition tombe en panne (11:00–12:00). |
| 11:41 | Étape | La Descente en Schlitt’ (attente 52 min (annoncé 50)) : 10:44 → 11:41, 2 min à pied. |
| 12:26 | Étape | Le Parc à Daims (attente 35 min (annoncé 30)) : 11:46 → 12:26, 5 min à pied. |
| 12:55 | Imprévu | La Descente en Schlitt’ : attente doublée (13:00–15:00). |
| 13:14 | Étape | Lara Clette et La Taverne (quick, 45 min (prévu 40)) : 12:29 → 13:14, 3 min à pied. |
| 14:28 | Étape | Noisette Express (attente 66 min (annoncé 70)) : 13:17 → 14:28, 3 min à pied. |
| 15:39 | Étape | La Tour des Petits Fantômes (attente 58 min (annoncé 60)) : 14:36 → 15:39, 8 min à pied. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 4 min à pied. |
| 16:14 | Étape | Le Donjon de l'Extrême : abandonnée en cours de route ou de file. |
| 17:05 | Étape | Le Donjon de l'Extrême (attente 44 min (annoncé 40)) : 16:16 → 17:05, 2 min à pied. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 16:14 · Le Donjon de l'Extrême : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.

### Angles morts

_Aucun._
