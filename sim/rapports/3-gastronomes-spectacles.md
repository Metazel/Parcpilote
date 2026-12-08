# Couple gastronome et seniors amateurs de spectacles

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Puy du Fou (mode estimé, plan OpenStreetMap réel)
- **Groupe** : 4 adultes dont deux seniors (marchent nettement plus lentement que « tranquille »), aucun enfant. Table réservée à 12:30 pour 1 h 15. Cinq grands spectacles, arrivée 25 min avant pour être bien placés. Boutique en fin de journée. Départ 19:00.
- **Environnement simulé** :
  - Programme du jour importé depuis un texte fictif réécrit (horaires inventés).
  - Chaleur : 34 °C de 14:00 à 18:00 (l’appli ne connaît pas la météo).
  - Séance de 17:15 du Dernier Panache supprimée à 16:30.
  - Attentes estimées par l’appli ; une file corrigée par le groupe.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 0/0 |
| Attractions faites | 0 |
| Spectacles à l’heure / en retard | 2 / 0 |
| Attente réelle | 61 min |
| Marche réelle | 50 min (1.3 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 304 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 12 |
| Premier Access acheté | 0 € |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:30 | Appli | Programme importé : 17 éléments (5 spectacles reconnus, 1 nouveaux). |
| 09:30 | Appli | Séance 11:30 de « Le Signe du Triomphe » écartée : impossible d’y arriver à temps avec les autres choix. |
| 09:30 | Appli | Séance 15:30 de « Mousquetaire de Richelieu » écartée : impossible d’y arriver à temps avec les autres choix. |
| 09:30 | Appli | Table réservée : Le Relais de Poste, 12:30. |
| 09:30 | Arrivée | Arrivée 09:30. Plan initial : 4 étapes, 0/0 incontournables, 0 min d'attente prévues. |
| 09:30 | Appli | Alerte : Impossible d’arriver à temps pour Mousquetaire de Richelieu. |
| 09:30 | Appli | Alerte : Impossible d’arriver à temps pour Le Signe du Triomphe. |
| 10:00 | Imprévu | Le groupe voit 35 min de file à l’entrée du labyrinthe et veut le dire à l’appli. |
| 10:00 | Appli | Alerte : Partez vers Les Vikings au plus tard à 09:57. |
| 11:15 | Étape | Les Vikings (spectacle 10:45, arrivée 10:26) : 10:26 → 11:15, 29 min à pied. |
| 13:52 | Étape | Le Relais de Poste (table, 80 min (prévu 75)) : 12:32 → 13:52, 10 min à pied. |
| 13:52 | Appli | Alerte : Partez vers votre table (Le Relais de Poste, réservée à 12:30) au plus tard à 12:22. |
| 14:00 | Imprévu | Chaleur : 34 °C jusqu’à 18:00. |
| 14:00 | Appli | Alerte : Partez vers Le Bal des Oiseaux Fantômes au plus tard à 14:11. |
| 15:15 | Étape | Le Bal des Oiseaux Fantômes (spectacle 14:45, arrivée 14:03) : 14:03 → 15:15, 11 min à pied. |
| 16:30 | Imprévu | La séance de 17:15 du Dernier Panache est supprimée. |
| 16:30 | Appli | Séance retirée : le spectacle sort du plan. |
| 16:30 | Appli | Alerte : Partez vers Le Dernier Panache au plus tard à 16:37. |
| 18:15 | Imprévu | Arrêt boutique souvenirs avant la sortie (20 min). |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 09:30 · Séances qui se chevauchent (Le Signe du Triomphe, Mousquetaire de Richelieu) : l’appli en écarte avec « Impossible d’arriver à temps », sans dire avec quoi elles entrent en conflit ni demander laquelle garder.
- 09:30 · « Le labyrinthe des animaux » (visite libre, sans séance) est classé spectacle : impossible de l’ajouter au plan sans inventer une séance.
- 09:30 · « Le Grand Carillon » (visite libre, sans séance) est classé spectacle : impossible de l’ajouter au plan sans inventer une séance.
- 09:57 · Les Vikings : arrivée 19 min avant le début, le groupe voulait 25 min (places, pas de choix de marge dans l'appli).
- 10:00 · Impossible de corriger l’attente d’un lieu classé spectacle (labyrinthe) : « Signaler une attente » ne vaut que pour les attractions.
- 11:15 · 67 min sans rien à faire avant « Le Relais de Poste » : l’appli n’a rien proposé qui tienne (temps libre non proposé tant que des attractions restent au plan).
- 15:15 · 82 min sans rien à faire avant « Le Dernier Panache » : l’appli n’a rien proposé qui tienne (temps libre non proposé tant que des attractions restent au plan).

### Angles morts

- 14:00 · Chaleur : ni zones ombragées, ni bancs, ni rythme ralenti proposés automatiquement.
- 18:15 · Boutiques et consigne : pas d’étape « souvenirs » dans le plan ; à faire hors appli.
