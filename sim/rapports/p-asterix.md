# Panorama : Parc Astérix

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Parc Astérix (flux synthétique bâti sur la copie OpenStreetMap du parc : 51 attractions, 4 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de La Descente du Nil de 11:00 à 12:00.
  - Cétautomatix affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 9 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 286 min |
| Marche réelle | 56 min (1.9 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 20 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 11 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, destinations 1, children 1, live 17, schedule 1, other 24, meteo 14 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 165 min d'attente prévues. |
| 10:24 | Étape | La Descente du Nil (attente 19 min (annoncé 15)) : 10:00 → 10:24, 5 min à pied. |
| 10:54 | Étape | La forêt sans retour (Peur sur le Parc) (attente 23 min (annoncé 20)) : 10:26 → 10:54, 2 min à pied. |
| 10:55 | Imprévu | La Descente du Nil tombe en panne (11:00–12:00). |
| 11:32 | Étape | Le tombeau des dieux (Peur sur le Parc) (attente 29 min (annoncé 25)) : 10:58 → 11:32, 4 min à pied. |
| 12:09 | Étape | Cétautomatix (attente 28 min (annoncé 25)) : 11:36 → 12:09, 4 min à pied. |
| 12:47 | Étape | Aéro Dynamix (attente 28 min (annoncé 30)) : 12:14 → 12:47, 5 min à pied. |
| 12:55 | Imprévu | Cétautomatix : attente doublée (13:00–15:00). |
| 13:34 | Étape | La Table du Chef (quick, 45 min (prévu 40)) : 12:49 → 13:34, 2 min à pied. |
| 14:23 | Étape | Les petits Drakkars (attente 40 min (annoncé 40)) : 13:38 → 14:23, 4 min à pied. |
| 15:20 | Étape | Pégase Express (attente 46 min (annoncé 40)) : 14:29 → 15:20, 6 min à pied. |
| 15:20 | Appli | Alerte : Pluie dans 10 min (vers 15:30), pendant environ 30 min. À l’abri près d’ici : Attention Menhir ! (30 min d’attente). |
| 15:20 | Appli | 39 min avant « Main Basse sur la Joconde » : on fait Aire de Jeux du Petit Chêne. |
| 15:50 | Étape | Aire de Jeux du Petit Chêne (attente 17 min (annoncé 20)) : 15:28 → 15:50, 8 min à pied. |
| 15:50 | Appli | Alerte : Partez vers Main Basse sur la Joconde au plus tard à 16:04. |
| 15:50 | Appli | Alerte : Impossible d’arriver à temps pour Main Basse sur la Joconde. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 3 min à pied. |
| 16:50 | Étape | Main Basse sur la Joconde (spectacle 16:30, arrivée 15:56) : 15:56 → 16:50, 6 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait L'Envol d'Ibis. |
| 17:21 | Étape | L'Envol d'Ibis (attente 22 min (annoncé 20)) : 16:54 → 17:21, 4 min à pied. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
