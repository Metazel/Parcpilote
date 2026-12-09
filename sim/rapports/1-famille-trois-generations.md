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
| Attractions faites | 8 |
| Spectacles à l’heure / en retard | 1 / 0 |
| Attente réelle | 339 min |
| Marche réelle | 136 min (3.3 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 15 min |
| Changements de parc / de land | 0 / 5 |
| Plans recalculés | 12 |
| Premier Access acheté | 0 € |
| Requêtes au flux | destinations 1, children 2, live 36, schedule 2, osm 1, meteo 16 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:20 | Appli | Visite programmée : l’appli conseille de commencer par Disneyland Park (Disneyland Park : 3/3 incontournables, 155 min d’attente ; Disney Adventure World : 3/3 incontournables, 165 min d’attente). |
| 09:20 | Arrivée | Arrivée 09:20. Plan initial : 10 étapes, 3/3 incontournables, 215 min d'attente prévues. |
| 09:20 | Appli | Hors plan dès le départ : Big Thunder Mountain (height). |
| 09:20 | Appli | Hors plan dès le départ : Star Wars Hyperspace Mountain (height). |
| 09:20 | Appli | Alerte : C’est parti : la visite commence par Disneyland Park. Le plan suit maintenant les attentes en direct. |
| 10:23 | Étape | Peter Pan's Flight (attente 44 min (annoncé 30)) : 09:36 → 10:23, 16 min à pied. |
| 10:40 | Imprévu | L’enfant de 4 ans a envie de faire pipi, maintenant. |
| 10:40 | Appli | « Un besoin ? » propose Toilettes à 4 min à pied. |
| 10:58 | Étape | Casey Jr. – le Petit Train du Cirque : abandonnée en cours de route ou de file. |
| 11:48 | Étape | Dumbo the Flying Elephant (attente 40 min (annoncé 40)) : 11:06 → 11:48, 8 min à pied. |
| 12:24 | Étape | Casey Jr. – le Petit Train du Cirque (attente 25 min (annoncé 25)) : 11:56 → 12:24, 8 min à pied. |
| 12:51 | Étape | Le Carrousel de Lancelot (attente 20 min (annoncé 20)) : 12:29 → 12:51, 5 min à pied. |
| 13:52 | Étape | Aire de pique-nique (picnic, 55 min (prévu 60)) : 12:57 → 13:52, 6 min à pied. |
| 13:55 | Imprévu | Pirates of the Caribbean tombe en panne (14:00–15:15). |
| 14:00 | Imprévu | Le groupe se scinde : l’ado et son père partent faire un grand huit. |
| 14:00 | Appli | Escapade : Star Wars Hyperspace Mountain, retour prévu 15:23, rendez-vous à "it's a small world" (87 min annoncées). |
| 14:00 | Appli | Alerte : Pirates of the Caribbean est en panne. Le plan a été recalculé. |
| 14:05 | Imprévu | Ils veulent enchaîner un second grand huit, puis retrouver la famille à 15:30. |
| 14:05 | Appli | Rendez-vous fixé à 17:15 : Le Carrousel de Lancelot. |
| 14:05 | Appli | Alerte : Impossible d’arriver à temps pour Rendez-vous avec « les grands » : Le Carrousel de Lancelot. |
| 14:05 | Appli | Alerte : Rendez-vous de 15:30 non ajouté : les grands ne seront de retour que vers 17:10. Fixez-le plus tard, ou terminez l’escapade d’abord. |
| 14:59 | Étape | Phantom Manor (attente 52 min (annoncé 45)) : 14:01 → 14:59, 9 min à pied. |
| 14:59 | Appli | Alerte : Pluie dans 1 min (vers 15:00), pendant environ 30 min. À l’abri près d’ici : Les Voyages de Pinocchio (35 min d’attente). |
| 15:00 | Imprévu | Averse de 20 minutes. |
| 15:20 | Appli | Alerte : Pirates of the Caribbean a rouvert. |
| 16:01 | Étape | "it's a small world" (attente 33 min (annoncé 40)) : 15:17 → 16:01, 18 min à pied. |
| 16:01 | Étape | Les grands reviennent de Star Wars Hyperspace Mountain (15:27). |
| 16:01 | Appli | 32 min avant « Parade de l'après-midi » : on fait Le Passage Enchanté d'Aladdin. |
| 16:05 | Imprévu | Coup de fatigue des grands-parents : pause à l’ombre, sans savoir combien de temps. |
| 16:40 | Appli | Alerte : Pause de 35 min terminée : tout le programme tient encore. |
| 16:40 | Appli | Alerte : Les grands sont de retour de Star Wars Hyperspace Mountain, puis Big Thunder Mountain : le groupe repart ensemble. |
| 16:40 | Appli | « On a fini ! » après 35 min : 2 → 2 attractions au plan. |
| 16:40 | Étape | Le Passage Enchanté d'Aladdin : abandonnée en cours de route ou de file. |
| 17:06 | Étape | Le Passage Enchanté d'Aladdin (attente 5 min (annoncé 5)) : 16:56 → 17:06, 16 min à pied. |
| 17:06 | Appli | Alerte : Impossible d’arriver à temps pour Parade de l'après-midi. |
| 17:55 | Étape | Parade de l'après-midi (spectacle 17:30, arrivée 17:13) : 17:13 → 17:55, 7 min à pied. |
| 17:55 | Appli | Alerte : Rendez-vous avec « les grands » : Le Carrousel de Lancelot est passé : retiré du plan. |
| 18:47 | Étape | Pirates of the Caribbean (attente 29 min (annoncé 30)) : 18:05 → 18:47, 10 min à pied. |

## Rapport QA

### Succès

- 10:23 · Visite programmée : première attraction dans le parc conseillé (Peter Pan's Flight).
- 14:05 · Escapade : second grand huit enchaîné (Star Wars Hyperspace Mountain, puis Big Thunder Mountain), retour annoncé à 17:10.
- 14:05 · Rendez-vous de 15:30 refusé : l’appli rappelle que les grands ne seront de retour que vers 17:10.
- 15:00 · Averse annoncée à l’avance : « Pluie dans 1 min (vers 15:00), pendant environ 30 min. À l’abri près d’ici : Les Voyages de Pinocchio (35 min d’attente). »
- 15:00 · Pendant l’averse, l’appli propose 3 attractions couvertes (Phantom Manor, Mickey's PhilharMagic, Les Voyages de Pinocchio).
- 16:01 · Escapade tenue : retour à 15:27 pour 15:23 annoncé.

### Échecs (bugs)

_Aucun._

### Frictions

- 10:58 · Casey Jr. – le Petit Train du Cirque : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.
- 16:40 · Le Passage Enchanté d'Aladdin : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.
- 17:06 · Parade de l'après-midi : arrivée 17 min avant le début, le groupe voulait 20 min (marge choisie dans l’appli : « Bien placés »).

### Angles morts

_Aucun._
