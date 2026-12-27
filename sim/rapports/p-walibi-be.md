# Panorama : Walibi Belgium

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Walibi Belgium (flux synthétique bâti sur la copie OpenStreetMap du parc : 41 attractions, 1 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Cobra de 11:00 à 12:00.
  - Kondaa affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 3/4 (manqués : Cobra) |
| Attractions faites | 5 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 278 min |
| Marche réelle | 63 min (2.4 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 41 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 7 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 1, destinations 1, children 1, live 14, schedule 1, meteo 12 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 170 min d'attente prévues. |
| 09:50 | Contrôle | Kondaa : 15 min annoncées, 53 min en vrai. |
| 10:58 | Étape | Kondaa (attente 53 min (annoncé 15)) : 10:00 → 10:58, 7 min à pied. |
| 10:58 | Imprévu | Cobra tombe en panne (11:00–12:00). |
| 12:18 | Étape | Vampire (attente 61 min (annoncé 50)) : 11:12 → 12:18, 14 min à pied. |
| 12:55 | Imprévu | Kondaa : attente doublée (13:00–15:00). |
| 13:26 | Étape | Dalton Terror (attente 53 min (annoncé 50)) : 12:28 → 13:26, 10 min à pied. |
| 14:12 | Étape | Star Saloon (quick, 45 min (prévu 40)) : 13:27 → 14:12, 1 min à pied. |
| 15:28 | Étape | Pulsar (attente 66 min (annoncé 80)) : 14:17 → 15:28, 5 min à pied. |
| 15:28 | Appli | Alerte : Pluie dans 2 min (vers 15:30), pendant environ 30 min. À l’abri près d’ici : Cinema 4D (45 min d’attente). |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 5 min à pied. |
| 16:16 | Appli | Alerte : Partez vers Amphithéâtre au plus tard à 15:51. |
| 16:50 | Étape | Amphithéâtre (spectacle 16:30, arrivée 16:00) : 16:00 → 16:50, 9 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait Tchou-Tchou Express. |
| 17:17 | Étape | Tchou-Tchou Express (attente 15 min (annoncé 15)) : 16:57 → 17:17, 7 min à pied. |
| 17:17 | Appli | Alerte : Tchou-Tchou Express ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
