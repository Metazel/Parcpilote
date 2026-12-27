# Panorama : Futuroscope

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Futuroscope (flux synthétique bâti sur la copie OpenStreetMap du parc : 38 attractions, 6 spectacles)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture.
- **Environnement simulé** :
  - Affluence : attentes de pointe ×1,2, courbe d’une journée type ; attente réelle = attente affichée ±20 %.
  - Panne de Le Turbo Splash de 11:00 à 12:00.
  - Le Vélodrôle affiche une attente doublée de 13:00 à 15:00.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 7 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 292 min |
| Marche réelle | 57 min (2.3 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 21 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 9 |
| Premier Access acheté | 0 € |
| Requêtes au flux | osm 1, other 1, destinations 1, children 1, live 16, schedule 1, meteo 14 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 10 étapes, 4/4 incontournables, 165 min d'attente prévues. |
| 09:50 | Contrôle | Le Turbo Splash : 15 min annoncées, 35 min en vrai. |
| 10:40 | Étape | Le Turbo Splash (attente 35 min (annoncé 15)) : 10:00 → 10:40, 4 min à pied. |
| 10:55 | Imprévu | Le Turbo Splash tombe en panne (11:00–12:00). |
| 11:33 | Étape | La Tour Gravity (attente 47 min (annoncé 40)) : 10:41 → 11:33, 1 min à pied. |
| 12:21 | Étape | L'Ascenso-fusée (attente 41 min (annoncé 40)) : 11:35 → 12:21, 2 min à pied. |
| 12:55 | Imprévu | Le Vélodrôle : attente doublée (13:00–15:00). |
| 13:20 | Étape | Le Vélodrôle (attente 51 min (annoncé 45)) : 12:24 → 13:20, 3 min à pied. |
| 14:07 | Étape | Illico Resto de Futuropolis (quick, 45 min (prévu 40)) : 13:22 → 14:07, 2 min à pied. |
| 14:58 | Étape | Cinépolis (attente 44 min (annoncé 40)) : 14:09 → 14:58, 2 min à pied. |
| 14:58 | Appli | Alerte : Pluie dans 32 min (vers 15:30), pendant environ 30 min. À l’abri près d’ici : KinéKid (25 min d’attente). |
| 15:44 | Étape | Sauvetage Academy (attente 38 min (annoncé 40)) : 15:01 → 15:44, 3 min à pied. |
| 15:44 | Appli | Alerte : Partez vers Salut l'artiste - Salle Gérard Bourgeois au plus tard à 15:51. |
| 16:00 | Imprévu | Envie pressante en pleine file. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 3 min à pied. |
| 16:50 | Étape | Salut l'artiste - Salle Gérard Bourgeois (spectacle 16:30, arrivée 16:02) : 16:02 → 16:50, 18 min à pied. |
| 16:50 | Appli | Liste faite, 40 min libres : on refait Le Labyrinthe de Darko. |
| 17:19 | Étape | Le Labyrinthe de Darko (attente 8 min (annoncé 10)) : 17:06 → 17:19, 16 min à pied. |
| 17:19 | Appli | Alerte : Le Labyrinthe de Darko ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
