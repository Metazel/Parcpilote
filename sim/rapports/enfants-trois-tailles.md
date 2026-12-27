# Trois enfants de tailles différentes, deux escapades

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Disneyland Paris (journée synthétique)
- **Groupe** : 5 personnes : deux parents et trois enfants, Zoé (95 cm), Léa (118 cm) et Tom (142 cm). À 11:00, Léa et Tom partent avec leur père sur une attraction interdite à Zoé ; à 15:30, Tom seul (avec son père) part sur une grande attraction. Départ vers 19:00.
- **Environnement simulé** :
  - Affluence forte : attentes de pointe ×1,3 (samedi d’été).
  - Attente réelle = attente affichée ±20 %.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 4/4 |
| Attractions faites | 6 |
| Spectacles à l’heure / en retard | 0 / 0 |
| Attente réelle | 235 min |
| Marche réelle | 52 min (2 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 209 min |
| Changements de parc / de land | 0 / 4 |
| Plans recalculés | 20 |
| Premier Access acheté | 0 € |
| Requêtes au flux | destinations 1, children 2, live 46, schedule 2, osm 1, other 21 |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:30 | Appli | Visite programmée : l’appli conseille de commencer par Disneyland Park (Disneyland Park : 4/4 incontournables, 120 min d’attente ; Disney Adventure World : 4/4 incontournables, 130 min d’attente). |
| 09:30 | Arrivée | Arrivée 09:30. Plan initial : 7 étapes, 4/4 incontournables, 230 min d'attente prévues. |
| 09:30 | Appli | Hors plan dès le départ : Big Thunder Mountain (height). |
| 09:30 | Appli | Hors plan dès le départ : Star Tours: The Adventures Continue (height). |
| 09:30 | Appli | Hors plan dès le départ : Star Wars Hyperspace Mountain (height). |
| 09:30 | Appli | Hors plan dès le départ : Indiana Jones and the Temple of Peril (height). |
| 09:30 | Appli | Alerte : C’est parti : la visite commence par Disneyland Park. Le plan suit maintenant les attentes en direct. |
| 10:21 | Étape | Peter Pan's Flight (attente 38 min (annoncé 40)) : 09:40 → 10:21, 10 min à pied. |
| 11:05 | Étape | Phantom Manor (attente 29 min (annoncé 25)) : 10:30 → 11:05, 9 min à pied. |
| 11:05 | Imprévu | Léa et Tom partent avec leur père (escapade : les enfants cochés sont Léa et Tom). |
| 11:05 | Appli | Escapade : Big Thunder Mountain, retour prévu 12:23, rendez-vous à Buzz Lightyear Laser Blast (73 min annoncées). |
| 11:58 | Étape | Pirates of the Caribbean (attente 34 min (annoncé 30)) : 11:11 → 11:58, 6 min à pied. |
| 11:58 | Appli | Alerte : Escapade : le plan a changé, nouveau rendez-vous à Buzz Lightyear Laser Blast vers 12:23. Prévenez Léa et Tom. |
| 11:58 | Appli | Alerte : Escapade : le plan a changé, nouveau rendez-vous à Pirates of the Caribbean vers 12:19. Prévenez Léa et Tom. |
| 13:06 | Étape | Buzz Lightyear Laser Blast (attente 53 min (annoncé 45)) : 12:08 → 13:06, 10 min à pied. |
| 13:06 | Étape | Les grands reviennent de Big Thunder Mountain (12:13). |
| 13:54 | Étape | Cool Station (quick, 45 min (prévu 45)) : 13:09 → 13:54, 3 min à pied. |
| 13:54 | Appli | Alerte : Léa et Tom sont de retour de Big Thunder Mountain : le groupe repart ensemble. |
| 14:51 | Étape | "it's a small world" (attente 39 min (annoncé 35)) : 14:01 → 14:51, 7 min à pied. |
| 15:30 | Imprévu | Tom part seul avec son père (escapade : seul Tom est coché). |
| 15:30 | Appli | Escapade : Indiana Jones and the Temple of Peril, retour prévu 16:43, rendez-vous à Dumbo the Flying Elephant (73 min annoncées). |
| 15:42 | Étape | Dumbo the Flying Elephant (attente 42 min (annoncé 40)) : 14:58 → 15:42, 7 min à pied. |
| 15:42 | Appli | Alerte : Escapade : le plan a changé, nouveau rendez-vous là où vous êtes vers 16:43. Prévenez Tom. |
| 16:41 | Étape | Les grands reviennent de Indiana Jones and the Temple of Peril (16:41). |

## Rapport QA

### Succès

- 09:30 · Ma liste, Big Thunder Mountain : « Pour Léa et Tom, pas pour Zoé : en escapade. »
- 09:30 · Ma liste, Star Wars Hyperspace Mountain : « Pour Tom, pas pour Zoé et Léa : en escapade. »
- 09:30 · Ma liste, Indiana Jones and the Temple of Peril : « Pour Tom, pas pour Zoé et Léa : en escapade. »
- 10:21 · Visite programmée : première attraction dans le parc conseillé (Peter Pan's Flight).
- 11:05 · Escapade de Léa et Tom : seulement des attractions à leur taille (4 proposées).
- 13:06 · Escapade tenue : retour à 12:13 pour 12:23 annoncé.
- 15:30 · Escapade de Tom : Indiana Jones and the Temple of Peril, retour annoncé à 16:43.
- 16:41 · Escapade tenue : retour à 16:41 pour 16:43 annoncé.

### Échecs (bugs)

_Aucun._

### Frictions

_Aucun._

### Angles morts

_Aucun._
