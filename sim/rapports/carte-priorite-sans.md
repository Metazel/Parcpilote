# Carte de Priorité : la même journée sans la carte (témoin)

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Disneyland Paris (journée synthétique)
- **Groupe** : 6 personnes dont un enfant de 125 cm ; sans carte d’accès (journée témoin). Budget Premier Access de 30 € par personne, achat accepté s’il est conseillé. Départ vers 19:00.
- **Environnement simulé** :
  - Affluence forte : attentes de pointe ×1,3 (samedi d’été).
  - Carte de Priorité, attente réelle inconnue de l’appli : 6 à 18 min par la file Premier Access, 2 à 10 min sinon (jamais plus que la file normale).
  - Attente réelle en file normale = attente affichée ±20 %.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 5/5 |
| Attractions faites | 14 |
| Spectacles à l’heure / en retard | 0 / 0 |
| Attente réelle | 313 min |
| Marche réelle | 101 min (3.4 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 15 min |
| Changements de parc / de land | 0 / 7 |
| Plans recalculés | 15 |
| Premier Access acheté | 174 € |
| Requêtes au flux | destinations 1, children 2, live 34, schedule 2, osm 1, other 16 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:30 | Appli | Visite programmée : l’appli conseille de commencer par Disneyland Park (Disneyland Park : 5/5 incontournables, 215 min d’attente ; Disney Adventure World : 5/5 incontournables, 225 min d’attente). |
| 09:30 | Arrivée | Arrivée 09:30. Plan initial : 9 étapes, 5/5 incontournables, 360 min d'attente prévues. |
| 09:30 | Appli | Hors plan dès le départ : Buzz Lightyear Laser Blast (time). |
| 09:30 | Appli | Alerte : C’est parti : la visite commence par Disneyland Park. Le plan suit maintenant les attentes en direct. |
| 09:30 | Appli | Premier Access conseillé et acheté : Peter Pan's Flight, retour 10:25, 90 € (gain 80 min). |
| 10:10 | Étape | Star Wars Hyperspace Mountain (attente 26 min (annoncé 25)) : 09:41 → 10:10, 11 min à pied. |
| 10:10 | Appli | Premier Access conseillé et acheté : Big Thunder Mountain, retour 11:00, 84 € (gain 50 min). |
| 10:54 | Étape | Dumbo the Flying Elephant (attente 32 min (annoncé 30)) : 10:20 → 10:54, 10 min à pied. |
| 11:13 | Étape | Peter Pan's Flight (Premier Access, attente 10 min (annoncé 10)) : 11:00 → 11:13, 6 min à pied. |
| 11:13 | Appli | Alerte : Partez vers Peter Pan's Flight au plus tard à 11:20. |
| 11:34 | Étape | Big Thunder Mountain (Premier Access, attente 10 min (annoncé 10)) : 11:20 → 11:34, 7 min à pied. |
| 12:28 | Étape | Phantom Manor (attente 40 min (annoncé 35)) : 11:42 → 12:28, 8 min à pied. |
| 13:22 | Étape | Cool Post (quick, 50 min (prévu 45)) : 12:32 → 13:22, 4 min à pied. |
| 14:07 | Étape | Pirates of the Caribbean (attente 30 min (annoncé 35)) : 13:24 → 14:07, 2 min à pied. |
| 15:03 | Étape | "it's a small world" (attente 32 min (annoncé 40)) : 14:20 → 15:03, 13 min à pied. |
| 15:52 | Étape | Star Tours: The Adventures Continue (attente 39 min (annoncé 45)) : 15:08 → 15:52, 5 min à pied. |
| 16:58 | Étape | Buzz Lightyear Laser Blast (attente 55 min (annoncé 60)) : 15:58 → 16:58, 6 min à pied. |
| 16:58 | Appli | Liste faite, 122 min libres : on refait Le Passage Enchanté d'Aladdin. |
| 17:17 | Étape | Le Passage Enchanté d'Aladdin (attente 4 min (annoncé 5)) : 17:08 → 17:17, 10 min à pied. |
| 17:17 | Appli | Liste faite, 103 min libres : on refait La Cabane des Robinson. |
| 17:42 | Étape | La Cabane des Robinson (attente 5 min (annoncé 5)) : 17:22 → 17:42, 5 min à pied. |
| 17:42 | Appli | Liste faite, 78 min libres : on refait Alice's Curious Labyrinth. |
| 18:17 | Étape | Alice's Curious Labyrinth (attente 10 min (annoncé 10)) : 17:52 → 18:17, 10 min à pied. |
| 18:17 | Appli | Liste faite, 43 min libres : on refait Le Carrousel de Lancelot. |
| 18:35 | Étape | Le Carrousel de Lancelot (attente 12 min (annoncé 15)) : 18:21 → 18:35, 4 min à pied. |
| 18:35 | Appli | Liste faite, 25 min libres : on refait Le Carrousel de Lancelot. |
| 18:45 | Étape | Le Carrousel de Lancelot (attente 8 min (annoncé 10)) : 18:35 → 18:45, 0 min à pied. |

## Rapport QA

### Succès

- 10:10 · Visite programmée : première attraction dans le parc conseillé (Star Wars Hyperspace Mountain).

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
