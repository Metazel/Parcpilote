# Panorama : Parc Spirou Provence (mode estimé)

_Rapport généré par le banc d’essai (`npm run sim`) : journée synthétique, vrai code de ParcPilote._

## Scénario

- **Parc** : Parc Spirou Provence (mode estimé, plan OpenStreetMap réel)
- **Groupe** : Famille de 4 (enfant de 9 ans, 125 cm), rythme normal, déjeuner sur le pouce à 12:30. Les 4 attractions les plus courues en incontournables, 4 autres si possible, un spectacle l’après-midi s’il y en a. Arrivée à l’ouverture, départ 30 min avant la fermeture. Le parc n’a pas de flux : la famille saisit les séances lues sur place et corrige une attente.
- **Environnement simulé** :
  - Attentes estimées par l’appli selon une journée type ; aucune donnée en direct.
  - Averse de 20 min à 15:30 (météo synthétique au format Open-Meteo).

## Bilan chiffré

| Indicateur | Valeur |
| --- | --- |
| Incontournables faits | 0/0 |
| Attractions faites | 13 |
| Spectacles à l’heure / en retard | 0 / 0 |
| Attente réelle | 295 min |
| Marche réelle | 34 min (1.1 km à vol d’oiseau) |
| Temps sans étape (attente d’un horaire, de rien) | 30 min |
| Changements de parc / de land | 0 / 0 |
| Plans recalculés | 16 |
| Premier Access acheté | 0 € |

## Journée en accéléré

| Heure | Quoi | Détail |
| --- | --- | --- |
| 09:50 | Appli | Liste : 8 attractions du plan OpenStreetMap (Le Z, Blorks Attack, Boule et Bill Déboulent, Houba en incontournables). |
| 09:50 | Arrivée | Arrivée 09:50. Plan initial : 9 étapes, 4/4 incontournables, 180 min d'attente prévues. |
| 10:13 | Étape | Le Z (attente 15 min (annoncé 15)) : 09:53 → 10:13, 3 min à pied. |
| 10:35 | Étape | Blorks Attack (attente 15 min (annoncé 15)) : 10:15 → 10:35, 2 min à pied. |
| 11:04 | Étape | Boule et Bill Déboulent (attente 20 min (annoncé 20)) : 10:39 → 11:04, 4 min à pied. |
| 11:04 | Imprévu | La famille voit 40 min de file sur la première attraction de sa liste et le dit à l’appli. |
| 11:04 | Appli | Attente corrigée : 40 min. |
| 11:32 | Étape | Rantanplan (attente 20 min (annoncé 20)) : 11:07 → 11:32, 3 min à pied. |
| 11:59 | Étape | Houbi (attente 20 min (annoncé 20)) : 11:34 → 11:59, 2 min à pied. |
| 12:25 | Étape | Houba (attente 20 min (annoncé 20)) : 12:00 → 12:25, 1 min à pied. |
| 12:59 | Étape | Fantasio Rodéo (attente 25 min (annoncé 25)) : 12:29 → 12:59, 4 min à pied. |
| 13:46 | Étape | La Case à Frites (quick, 45 min (prévu 40)) : 13:01 → 13:46, 2 min à pied. |
| 14:23 | Étape | Da wave (attente 25 min (annoncé 25)) : 13:53 → 14:23, 7 min à pied. |
| 14:23 | Appli | Liste faite, 187 min libres : on refait Da wave. |
| 14:53 | Étape | Da wave (attente 25 min (annoncé 25)) : 14:23 → 14:53, 0 min à pied. |
| 14:53 | Appli | Alerte : Pluie dans 37 min (vers 15:30), pendant environ 30 min. |
| 14:53 | Appli | Liste faite, 157 min libres : on refait Da wave. |
| 15:23 | Étape | Da wave (attente 25 min (annoncé 25)) : 14:53 → 15:23, 0 min à pied. |
| 15:23 | Appli | Liste faite, 127 min libres : on refait Da wave. |
| 15:53 | Étape | Da wave (attente 25 min (annoncé 25)) : 15:23 → 15:53, 0 min à pied. |
| 15:53 | Appli | Liste faite, 97 min libres : on refait Da wave. |
| 16:00 | Imprévu | Envie pressante. |
| 16:00 | Appli | « Un besoin ? » propose Toilettes à 1 min à pied. |
| 16:08 | Étape | Da wave : abandonnée en cours de route ou de file. |
| 16:38 | Étape | Da wave (attente 25 min (annoncé 25)) : 16:08 → 16:38, 0 min à pied. |
| 16:38 | Appli | Liste faite, 52 min libres : on refait La Rivière Tropicale. |
| 17:07 | Étape | La Rivière Tropicale (attente 20 min (annoncé 20)) : 16:42 → 17:07, 4 min à pied. |
| 17:07 | Appli | Alerte : La Rivière Tropicale ne tient plus d’ici la fermeture ou votre départ : choisissez-en une autre. |

## Rapport QA

### Succès

_Aucun._

### Échecs (bugs)

_Aucun._

### Frictions

- 16:08 · Da wave : file quittée pour un imprévu ; l’appli recalcule depuis là où est le groupe.

### Angles morts

- 09:50 · Aucun spectacle dans le plan OpenStreetMap du parc : à ajouter à la main.
