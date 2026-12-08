# Famille de trois générations qui se scinde

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Disneyland Paris (journée synthétique)
- **Groupe** : 6 personnes : grands-parents (marchent plus lentement que le rythme « tranquille »), parents, enfant de 4 ans (95 cm, poussette), ado de 14 ans (162 cm). Pique-nique à midi, parade à 17:30. L’ado veut deux grands huit pendant que les petits font des attractions douces, puis rendez-vous. Départ du parc vers 19:00.
- **Environnement simulé** :
  - Affluence forte : attentes de pointe ×1,4 (samedi d’été).
  - Panne de Pirates of the Caribbean de 14:00 à 15:15.
  - Averse de 20 min à 15:00, servie par une météo synthétique au format Open-Meteo.
  - Attente réelle = attente affichée ±20 %.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 3/3 |
| Attractions faites | 6 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 353 min |
| Marche réelle | 115 min (2.7 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 15 min |
| Changements de parc / de land | 0 / 4 |
| Plans recalculés | 11 |
| Premier Access acheté | 0 € |
| Requêtes au flux | destinations 1, children 2, live 38, schedule 2, osm 1, meteo 17 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:20 | Arrivée | Arrivée 09:20. Plan initial : 10 étapes, 3/3 incontournables, 215 min d'attente prévues. |
| 09:20 | Appli | Hors plan dès le départ : Big Thunder Mountain (height). |
| 09:20 | Appli | Hors plan dès le départ : Star Wars Hyperspace Mountain (height). |
| 10:23 | Étape | Peter Pan's Flight (attente 44 min (annoncé 30)) : 09:36 → 10:23, 16 min à pied. |
| 10:40 | Imprévu | L’enfant de 4 ans a envie de faire pipi, maintenant. |
| 10:40 | Appli | « Un besoin ? » propose Toilettes à 4 min à pied. |
| 10:58 | Étape | Casey Jr. – le Petit Train du Cirque : abandonnée en cours de route ou de file. |
| 11:15 | Étape | Le Carrousel de Lancelot (attente 12 min (annoncé 15)) : 11:01 → 11:15, 3 min à pied. |
| 12:03 | Étape | Dumbo the Flying Elephant (attente 40 min (annoncé 40)) : 11:21 → 12:03, 6 min à pied. |
| 13:08 | Étape | Aire de pique-nique (picnic, 55 min (prévu 60)) : 12:13 → 13:08, 10 min à pied. |
| 13:55 | Imprévu | Pirates of the Caribbean tombe en panne (14:00–15:15). |
| 14:00 | Imprévu | Le groupe se scinde : l’ado et son père partent faire un grand huit. |
| 14:00 | Appli | Escapade : Star Wars Hyperspace Mountain, retour prévu 15:19, rendez-vous à Buzz Lightyear Laser Blast (87 min annoncées). |
| 14:00 | Appli | Alerte : Pirates of the Caribbean est en panne. Le plan a été recalculé. |
| 14:05 | Imprévu | Ils veulent enchaîner un second grand huit, puis retrouver la famille à 15:30. |
| 14:05 | Appli | Rendez-vous fixé à 15:30 : Le Carrousel de Lancelot. |
| 14:05 | Appli | Alerte : Escapade : le plan a changé, les grands vous retrouveront à Rendez-vous avec « les grands » : Le Carrousel de Lancelot vers 15:22. Prévenez-les. |
| 14:14 | Étape | Phantom Manor (attente 51 min (annoncé 45)) : 13:17 → 14:14, 9 min à pied. |
| 14:14 | Appli | Alerte : Escapade : le plan a changé, les grands vous retrouveront à "it's a small world" vers 15:23. Prévenez-les. |
| 14:14 | Appli | Alerte : Pluie dans 46 min (vers 15:00), pendant environ 30 min. À l’abri près d’ici : Les Voyages de Pinocchio (35 min d’attente). |
| 15:00 | Imprévu | Averse de 20 minutes. |
| 15:20 | Appli | Alerte : Pirates of the Caribbean a rouvert. |
| 15:20 | Appli | Alerte : Partez vers Rendez-vous avec « les grands » : Le Carrousel de Lancelot au plus tard à 15:12. |
| 15:20 | Étape | Casey Jr. – le Petit Train du Cirque (attente 30 min (annoncé 25)) : 14:31 → 15:04, 17 min à pied. |
| 15:35 | Étape | Rendez-vous avec « les grands » : Le Carrousel de Lancelot (rendez-vous) : 15:25 → 15:35, 5 min à pied. |
| 15:35 | Étape | Les grands reviennent de Star Wars Hyperspace Mountain (15:27). |
| 16:05 | Imprévu | Coup de fatigue des grands-parents : pause à l’ombre, sans savoir combien de temps. |
| 16:40 | Appli | Alerte : Pause de 35 min terminée. Ne tient plus dans la journée : Pirates of the Caribbean. |
| 16:40 | Appli | Alerte : Les grands sont de retour de Star Wars Hyperspace Mountain : le groupe repart ensemble. |
| 16:40 | Appli | « On a fini ! » après 35 min : 2 → 1 attractions au plan. |
| 16:40 | Étape | "it's a small world" : abandonnée en cours de route ou de file. |
| 17:55 | Étape | Parade de l'après-midi (spectacle 17:30, arrivée 16:52) : 16:52 → 17:55, 12 min à pied. |
| 18:58 | Étape | "it's a small world" (attente 38 min (annoncé 35)) : 18:09 → 18:58, 14 min à pied. |

## Rapport QA

### Succès

- 15:00 · Averse annoncée à l’avance : « Pluie dans 46 min (vers 15:00), pendant environ 30 min. À l’abri près d’ici : Les Voyages de Pinocchio (35 min d’attente). »
- 15:00 · Pendant l’averse, l’appli propose 3 attractions couvertes (Phantom Manor, Mickey's PhilharMagic, Blanche-Neige et les Sept Nains).
- 15:20 · Rendez-vous tenu : arrivée 15:25 pour 15:30.
- 15:35 · Escapade tenue : retour à 15:27 pour 15:19 annoncé.

### Échecs (bugs)

_Aucun._

### Frictions

- 10:58 · Casey Jr. – le Petit Train du Cirque : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.
- 15:35 · Escapade : rendez-vous annoncé « Buzz Lightyear Laser Blast », mais à 15:27 la famille était à « Rendez-vous avec « les grands » : Le Carrousel de Lancelot » (le plan a bougé entre-temps, rien ne prévient les grands).
- 16:40 · "it's a small world" : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.

### Angles morts

- 14:05 · Escapade : une seule attraction à la fois ; enchaîner deux grands huit avant le rendez-vous n’est pas prévu.
