# Couple gastronome et seniors amateurs de spectacles

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Puy du Fou (mode estimé, plan OpenStreetMap réel)
- **Groupe** : 4 adultes dont deux seniors (marchent nettement plus lentement que « tranquille »), aucun enfant. Table réservée à 12:30 pour 1 h 15. Cinq grands spectacles, arrivée 25 min avant pour être bien placés, et quatre lieux en visite libre (labyrinthe, carillon, clairière, automates). Boutique en fin de journée. Départ 19:00.
- **Environnement simulé** :
  - Programme du jour importé depuis un texte fictif réécrit (horaires inventés).
  - Chaleur : 34 °C de 14:00 à 18:00.
  - Séance de 17:15 du Dernier Panache supprimée à 16:30.
  - Attentes estimées par l’appli ; une file corrigée par le groupe.

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 0/0 |
| Attractions faites | 4 |
| Spectacles à l’heure / en retard | 3 / 0 |
| Attente réelle | 181 min |
| Marche réelle | 89 min (2.2 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 39 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 8 |
| Premier Access acheté | 0 € |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:30 | Appli | Programme importé : 17 éléments (5 spectacles reconnus, 1 nouveaux). |
| 09:30 | Appli | Table réservée : Le Relais de Poste, 12:30. |
| 09:30 | Arrivée | Arrivée 09:30. Plan initial : 8 étapes, 0/0 incontournables, 70 min d'attente prévues. |
| 09:30 | Appli | Alerte : Mousquetaire de Richelieu (15:30) chevauche Le Bal des Oiseaux Fantômes (14:45), gardé : Mousquetaire de Richelieu est retiré du plan. |
| 09:30 | Appli | Alerte : Le Signe du Triomphe (11:30) chevauche Les Vikings (10:45), gardé : Le Signe du Triomphe est retiré du plan. |
| 10:16 | Étape | Les Automates musiciens (attente 10 min (annoncé 10)) : 09:46 → 10:16, 16 min à pied. |
| 10:16 | Appli | Alerte : Partez vers Les Vikings au plus tard à 10:16. |
| 10:16 | Imprévu | Le groupe voit 35 min de file à l’entrée du labyrinthe et veut le dire à l’appli. |
| 10:16 | Appli | Attente du labyrinthe corrigée : 35 min. |
| 11:15 | Étape | Les Vikings (spectacle 10:45, arrivée 10:34) : 10:34 → 11:15, 18 min à pied. |
| 11:15 | Appli | Alerte : Les Vikings est passé : retiré du plan. |
| 12:03 | Étape | La Clairière aux daims (attente 20 min (annoncé 20)) : 11:23 → 12:03, 8 min à pied. |
| 12:03 | Appli | Alerte : Le Signe du Triomphe est passé : retiré du plan. |
| 13:51 | Étape | Le Relais de Poste (table, 80 min (prévu 75)) : 12:31 → 13:51, 4 min à pied. |
| 13:51 | Appli | Alerte : Partez vers votre table (Le Relais de Poste, réservée à 12:30) au plus tard à 12:27. |
| 14:00 | Imprévu | Chaleur : 34 °C jusqu’à 18:00. Les seniors veulent s’asseoir. |
| 14:00 | Appli | Alerte : Partez vers Le Bal des Oiseaux Fantômes au plus tard à 14:11. |
| 15:15 | Étape | Le Bal des Oiseaux Fantômes (spectacle 14:45, arrivée 14:02) : 14:02 → 15:15, 11 min à pied. |
| 16:25 | Étape | Le labyrinthe des animaux (attente 35 min (annoncé 35)) : 15:30 → 16:25, 15 min à pied. |
| 16:25 | Appli | Alerte : Partez vers Le Dernier Panache au plus tard à 16:37. |
| 16:25 | Appli | Alerte : Mousquetaire de Richelieu est passé : retiré du plan. |
| 16:30 | Imprévu | La séance de 17:15 du Dernier Panache est supprimée. |
| 16:30 | Appli | Séance retirée : le spectacle sort du plan. |
| 17:45 | Étape | Le Dernier Panache (spectacle 17:15, arrivée 16:33) : 16:33 → 17:45, 8 min à pied. |
| 18:34 | Étape | Le Grand Carillon (attente 20 min (annoncé 20)) : 17:54 → 18:34, 9 min à pied. |
| 18:34 | Imprévu | Arrêt boutique souvenirs avant la sortie (20 min). |

## Rapport QA

### Succès

- 14:00 · Chaleur annoncée par la météo du parc (34 °C ressentis), avec le point d’eau le plus proche.

### Échecs (bugs)

_Aucun._

### Frictions

- 10:16 · Les Vikings : arrivée 11 min avant le début, le groupe voulait 25 min (marge choisie dans l’appli : « Bien placés »).

### Angles morts

- 14:00 · S’asseoir : aucun banc ni abri dans la copie OpenStreetMap actuelle du parc (ajoutés à la prochaine copie mensuelle).
- 18:34 · Boutique : aucune dans la copie OpenStreetMap actuelle du parc (ajoutées à la prochaine copie mensuelle).
