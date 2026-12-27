# Carte de Priorité : la même journée avec la carte

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Disneyland Paris (journée synthétique)
- **Groupe** : 6 personnes dont un enfant de 125 cm ; la mère a la Carte de Priorité (titulaire + 4, la 6e personne fait les attractions de son côté). Budget Premier Access de 30 € par personne, achat accepté s’il est conseillé. Départ vers 19:00.
- **Environnement simulé** :
  - Affluence forte : attentes de pointe ×1,3 (samedi d’été).
  - Carte de Priorité, attente réelle inconnue de l’appli : 6 à 18 min par la file Premier Access, 2 à 10 min sinon (jamais plus que la file normale).
  - Attente réelle en file normale = attente affichée ±20 %.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 5/5 |
| Attractions faites | 24 |
| Spectacles à l’heure / en retard | 0 / 0 |
| Attente réelle | 187 min |
| Marche réelle | 154 min (4.5 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 30 min |
| Changements de parc / de land | 0 / 9 |
| Plans recalculés | 26 |
| Premier Access acheté | 0 € |
| Requêtes au flux | destinations 1, children 2, live 56, schedule 2, osm 1, other 24 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:30 | Appli | Visite programmée : l’appli conseille de commencer par Disneyland Park (Disneyland Park : 5/5 incontournables, 85 min d’attente ; Disney Adventure World : 5/5 incontournables, 85 min d’attente). |
| 09:30 | Arrivée | Arrivée 09:30. Plan initial : 10 étapes, 5/5 incontournables, 85 min d'attente prévues. |
| 09:30 | Appli | Alerte : C’est parti : la visite commence par Disneyland Park. Le plan suit maintenant les attentes en direct. |
| 10:06 | Étape | Big Thunder Mountain (Carte de Priorité, attente 16 min (annoncé 10)) : 09:46 → 10:06, 16 min à pied. |
| 10:26 | Étape | Phantom Manor (Carte de Priorité, attente 6 min (annoncé 10)) : 10:14 → 10:26, 8 min à pied. |
| 10:50 | Étape | Pirates of the Caribbean (Carte de Priorité, attente 5 min (annoncé 5)) : 10:32 → 10:50, 6 min à pied. |
| 11:09 | Étape | Peter Pan's Flight (Carte de Priorité, attente 8 min (annoncé 10)) : 10:58 → 11:09, 8 min à pied. |
| 11:35 | Étape | Dumbo the Flying Elephant (Carte de Priorité, attente 18 min (annoncé 10)) : 11:15 → 11:35, 6 min à pied. |
| 12:00 | Étape | "it's a small world" (Carte de Priorité, attente 7 min (annoncé 10)) : 11:42 → 12:00, 7 min à pied. |
| 12:17 | Étape | Star Tours: The Adventures Continue (Carte de Priorité, attente 7 min (annoncé 10)) : 12:05 → 12:17, 5 min à pied. |
| 12:33 | Étape | Star Wars Hyperspace Mountain (Carte de Priorité, attente 9 min (annoncé 10)) : 12:21 → 12:33, 4 min à pied. |
| 12:56 | Étape | Buzz Lightyear Laser Blast (Carte de Priorité, attente 14 min (annoncé 10)) : 12:37 → 12:56, 4 min à pied. |
| 13:50 | Étape | Cool Station (quick, 50 min (prévu 45)) : 13:00 → 13:50, 4 min à pied. |
| 13:50 | Appli | Liste faite, 310 min libres : on refait Blanche-Neige et les Sept Nains. |
| 14:04 | Étape | Blanche-Neige et les Sept Nains (Carte de Priorité, attente 6 min (annoncé 5)) : 13:55 → 14:04, 5 min à pied. |
| 14:04 | Appli | Liste faite, 296 min libres : on refait Le Carrousel de Lancelot. |
| 14:13 | Étape | Le Carrousel de Lancelot (Carte de Priorité, attente 5 min (annoncé 5)) : 14:06 → 14:13, 2 min à pied. |
| 14:13 | Appli | Liste faite, 287 min libres : on refait Les Voyages de Pinocchio. |
| 14:23 | Étape | Les Voyages de Pinocchio (Carte de Priorité, attente 3 min (annoncé 5)) : 14:17 → 14:23, 4 min à pied. |
| 14:23 | Appli | Liste faite, 277 min libres : on refait Casey Jr. – le Petit Train du Cirque. |
| 14:34 | Étape | Casey Jr. – le Petit Train du Cirque (Carte de Priorité, attente 4 min (annoncé 5)) : 14:27 → 14:34, 4 min à pied. |
| 14:34 | Appli | Liste faite, 266 min libres : on refait Le Pays des Contes de Fées. |
| 14:52 | Étape | Le Pays des Contes de Fées (Carte de Priorité, attente 8 min (annoncé 5)) : 14:38 → 14:52, 4 min à pied. |
| 14:52 | Appli | Liste faite, 248 min libres : on refait Les Mystères du Nautilus. |
| 15:12 | Étape | Les Mystères du Nautilus (Carte de Priorité, attente 4 min (annoncé 5)) : 14:58 → 15:12, 6 min à pied. |
| 15:12 | Appli | Liste faite, 228 min libres : on refait Mickey's PhilharMagic. |
| 15:35 | Étape | Mickey's PhilharMagic (Carte de Priorité, attente 4 min (annoncé 5)) : 15:19 → 15:35, 7 min à pied. |
| 15:35 | Appli | Liste faite, 205 min libres : on refait Le Passage Enchanté d'Aladdin. |
| 15:56 | Étape | Le Passage Enchanté d'Aladdin (attente 5 min (annoncé 5)) : 15:46 → 15:56, 11 min à pied. |
| 15:56 | Appli | Liste faite, 184 min libres : on refait La Cabane des Robinson. |
| 16:22 | Étape | La Cabane des Robinson (attente 6 min (annoncé 5)) : 16:01 → 16:22, 5 min à pied. |
| 16:22 | Appli | Liste faite, 158 min libres : on refait Thunder Mesa Riverboat Landing. |
| 16:46 | Étape | Thunder Mesa Riverboat Landing (Carte de Priorité, attente 4 min (annoncé 5)) : 16:27 → 16:46, 5 min à pied. |
| 16:46 | Appli | Liste faite, 134 min libres : on refait Alice's Curious Labyrinth. |
| 17:17 | Étape | Alice's Curious Labyrinth (Carte de Priorité, attente 10 min (annoncé 5)) : 16:52 → 17:17, 6 min à pied. |
| 17:17 | Appli | Liste faite, 103 min libres : on refait Mad Hatter's Tea Cups. |
| 17:29 | Étape | Mad Hatter's Tea Cups (Carte de Priorité, attente 3 min (annoncé 5)) : 17:24 → 17:29, 7 min à pied. |
| 17:29 | Appli | Liste faite, 91 min libres : on refait Autopia. |
| 18:02 | Étape | Autopia (Carte de Priorité, attente 18 min (annoncé 10)) : 17:39 → 18:02, 10 min à pied. |
| 18:02 | Appli | Liste faite, 58 min libres : on refait Orbitron. |
| 18:16 | Étape | Orbitron (Carte de Priorité, attente 7 min (annoncé 10)) : 18:07 → 18:16, 5 min à pied. |
| 18:16 | Appli | Liste faite, 44 min libres : on refait Mickey's PhilharMagic. |
| 18:43 | Étape | Mickey's PhilharMagic (Carte de Priorité, attente 10 min (annoncé 5)) : 18:21 → 18:43, 5 min à pied. |
| 18:43 | Appli | Alerte : Mickey's PhilharMagic ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

- 10:06 · Visite programmée : première attraction dans le parc conseillé (Big Thunder Mountain).

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
