# ParcPilote : contexte pour les sessions Claude

À lire avant toute intervention sur ce dépôt. Les réponses au propriétaire (David Scemama, compte GitHub `Metazel`) se font en français, de façon synthétique, structurée et orientée action.

## Le produit

- Application web installable (PWA) d'aide à la visite de parcs d'attractions. À tout moment, elle donne la meilleure prochaine étape pour le groupe. Elle tient compte des attentes en direct, de la marche, des spectacles, des repas, du Single Rider, du Premier Access, de la Carte Facilité, des attractions répétées et du groupe scindé.
- Version : voir `package.json` (0.24.0 au 08/12/2026). Le site est publié sur https://metazel.github.io/Parcpilote/ à chaque push sur `main`.
- Parcs couverts (`src/data/destinations.ts`) :
  - **En direct** (données ThemeParks.wiki) : Disneyland Paris, Parc Astérix, Europa-Park, Futuroscope, Nigloland, Walibi Rhône-Alpes, Walibi Belgium, Walibi Holland, Gardaland, Mirabilandia et PortAventura World.
  - **Mode estimé** : Puy du Fou et Parc Spirou. Les attentes sont estimées et corrigeables ; les spectacles, séances et horaires sont saisis par le visiteur ou importés depuis le texte du programme qu'il colle (`src/data/programme.ts`, `importProgramme` du store).
- Seul Disneyland Paris a un référentiel détaillé, avec démo, Heures de Magie en Plus et Carte Facilité. Ailleurs, la structure (parcs, entrées) se déduit du flux en direct.

## Architecture

- Tout se passe dans le navigateur, **sans serveur ni compte**, et les données restent sur le téléphone (localStorage, chaque champ validé à la relecture). C'est un choix de sécurité et de frugalité : ne pas ajouter de serveur sans accord explicite.
- Stack :
  - Preact 11, TypeScript strict (`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`) ;
  - Vite 8 ; Leaflet pour la carte ;
  - Vitest pour les tests unitaires ; Playwright Python avec axe-core pour la recette ;
  - deux dépendances d'exécution seulement : `preact` et `leaflet`.
- Arborescence :
  - `src/domain/` : logique pure. Planificateur (course d'orientation avec fenêtres horaires), marche, temps, types.
  - `src/data/` : parcs proposés, adaptateur ThemeParks.wiki, OpenStreetMap (Overpass, format compact v3 par parc), mode estimé, démo, restauration.
  - `src/state/` : stockage validé, `AppStore`, calcul du plan dans un worker avec repli synchrone.
  - `src/ui/` : écrans Maintenant, Plan, Carte, Ma liste, Groupe.
- Origines réseau autorisées par la CSP : api.themeparks.wiki, Overpass, api.open-meteo.com (météo, accord du propriétaire le 08/12), tuiles OpenStreetMap. Toute nouvelle origine doit être justifiée.

## Commandes

```bash
npm ci
npm run check          # types + lint + tests unitaires
npm run sim            # banc d'essai : journées simulées, rapports dans sim/rapports/
npm run build && npm run build:single
python3 e2e/run_e2e.py # recette navigateur (serveur local, API simulées)
```

Depuis l'environnement Claude, api.themeparks.wiki, Overpass et Nominatim sont injoignables. La recette les simule ; seul le navigateur du visiteur les atteint réellement.

## Règles de travail (non négociables)

1. **Sécurité d'abord** (consigne du propriétaire : « Évites tout risque de vulnérabilité dans la conception »).
   - Moindre privilège.
   - Aucune donnée externe affichée ou stockée sans validation.
   - Liens externes en https uniquement (`safeUrl`).
   - Aucun secret dans le code, les workflows ou les tâches planifiées.
   - Ne jamais utiliser ni recopier un identifiant ou un jeton collé dans la conversation.
2. **Jamais de push direct sur `main`.** Travailler sur une branche, puis ouvrir une PR. Le ruleset « Protéger main » exige une PR et les contrôles « Vérifier », « Construire » et « Recette navigateur ».
3. **Règle de fusion « option A »**, validée par le propriétaire :
   - Claude fusionne seul les mises à jour Dependabot mineures ou correctives, et les correctifs de sécurité, une fois les contrôles verts.
   - Les évolutions explicitement demandées par le propriétaire sont fusionnées après CI verte.
   - Tout le reste attend son accord : mise à jour majeure, changement de réglages, ajout de dépendance ou de serveur.
4. **Exigences transverses du propriétaire**, à appliquer à chaque évolution :
   - Conformité : loi, CNIL, RGAA (accessibilité vérifiée par axe-core en recette).
   - Démarche : partir des cas d'usage, définir un MVP testé (métier, sécurité, limites, frugalité), évaluer la fiabilité des services tiers et le risque juridique.
   - Mise en ligne : tests fonctionnels obligatoires.
5. **Juridique** : ne pas reprendre le contenu d'un site tiers sans autorisation ou licence compatible. Exemple : les mentions légales du Puy du Fou interdisent toute reproduction sans accord écrit préalable.
6. À chaque version, mettre à jour le README, le numéro dans `package.json` et `package-lock.json`, et le nombre de tests cité dans le README et `ci.yml`.

## Outillage GitHub depuis Claude

- Accès au dépôt : `add_repo(owner="Metazel", repo="Parcpilote", access="push")`, puis clonage.
- API REST via `gh api repos/Metazel/Parcpilote/...`. GraphQL et `gh pr create` ou `gh pr merge` ne passent pas.
  - Ouvrir une PR : `gh api repos/Metazel/Parcpilote/pulls -f title=… -f head=<branche> -f base=main -F body=@fichier.md`
  - Fusionner : `gh api -X PUT repos/Metazel/Parcpilote/pulls/<n>/merge -f merge_method=squash`
- État des contrôles : `gh api repos/Metazel/Parcpilote/commits/<sha>/check-runs`. Les journaux et les artefacts ne sont pas lisibles, mais les annotations le sont.
- Les alertes Dependabot ne sont pas lisibles (droits restreints) ; contrôler en local avec `npm audit` et `pip-audit -r e2e/requirements.txt`.

## Automatisations en place

- **CI et publication** (`.github/workflows/ci.yml`) :
  - Déclenchée à chaque push et PR, avec une exécution planifiée le lundi à 05:17 UTC (audit).
  - Jobs : Vérifier, Construire, Recette navigateur, Publier (GitHub Pages, sur `main` seulement).
  - Permissions minimales par job ; actions épinglées par empreinte SHA.
- **Données OpenStreetMap** (`.github/workflows/osm.yml`) : du 3 au 6 de chaque mois à 03:23 UTC, heure creuse d'Overpass (et à la demande). Chaque nuit ne retélécharge que les parcs dont la copie a plus de 20 jours (`FRESH_MS`), en repartant de la branche du mois si elle existe. Job « Télécharger » en lecture seule (`npm run osm:site`, `src/data/osmSite.ts`) ; job « Proposer » (`contents: write`, sans npm) qui contrôle les `static/osm/<parc>.json` et pousse une branche `donnees-osm-AAAA-MM`. La maintenance du lundi ouvre la PR (un PR ouvert par `GITHUB_TOKEN` ne déclencherait pas la CI) et la fusionne une fois verte si elle ne touche que `static/osm/*.json` (accord du propriétaire, 05/12).
- **Dependabot** (`.github/dependabot.yml`) : npm, pip (`/e2e`) et GitHub Actions, le lundi à 06:00, avec un délai de 14 jours sur les nouvelles versions.
- **Tâche planifiée Claude « Maintenance hebdo ParcPilote »** : le lundi à 10:47 (heure de Paris), avec approbation automatique et notifications push et e-mail. Elle applique l'option A et produit un rapport. Elle appartient au compte et n'est rattachée à aucune conversation.
- **Réglages du dépôt** : public, `main` par défaut, suppression des branches fusionnées activée, auto-merge GitHub désactivé.

## Suivi au 05/12/2026

- 0.7.0 publiée le 05/11 (PR #10 et #12 fusionnées).
- 0.8.0 (09/11) : recette en données réelles depuis le navigateur du propriétaire (flux ThemeParks.wiki et Overpass réels). Corrigés : Nigloland sans positions, parcs annexes exclus (`onlyParks`), jour de fermeture et prochaine ouverture (`scheduleOutlook`, `liveNotice`), horaires non publiés, nouvel essai OSM. Cas réels reproduits dans `tests/realdata.test.ts` (structures réelles, valeurs inventées).
- 0.9.0 (09/11) : « Préparer et vivre sa visite », pensé par moments de la visite (tableau dans le README). Plan prévisionnel d'un jour à venir (`src/data/forecast.ts`, `parseOpenings`, `AppStore.forecast`, sans toucher à la journée en cours), carte « Par où commencer », « Un besoin ? » (`nearest`, `mapFocus`), pause (`pauseUntil`) et « Plus tard » (`later`), filtre « Pour les enfants » (`forChildren`, seulement si la liste est graduée).
- 0.10.0 (05/12) : **version de test** à soumettre aux testeurs recrutés par le propriétaire. Futuroscope (Aquascope écarté par `excludeAreas`, noms français OSM à 12 m par `nameFromSights`, mesuré sur les vrais flux depuis le navigateur du propriétaire), attentes du mode estimé selon une journée type (`estimatedWait`), écran « Aide et avis » (`AboutScreen`, `src/ui/feedback.ts` : avis envoyé par le testeur via le partage du téléphone, sans serveur ni service tiers), effacement de toutes les données (`forgetAll`), version affichée (`__APP_VERSION__`).
- 0.10.1 (05/12) : Overpass saturé constaté sur les vrais flux (502 « at capacity », 43 s pour une petite requête) ; délai porté à 60 s et nouveaux essais à 30 s, 2 min puis toutes les 5 min (`OSM_RETRY_MS`, dans `tick`).
- 0.11.0 (05/12, accord du propriétaire) : plans OSM servis par le site. Ordre de lecture dans `loadOsm` : copie de l'appareil de moins de 30 jours, copie du site (`fetchSiteOsm`, acceptée jusqu'à 120 jours, `OSM_SITE_MAX_AGE_MS`), copie ancienne de l'appareil, puis Overpass. Fichiers ODbL avec champ `attribution` et `static/osm/LISEZMOI.md`. La recette sert un 404 pour `/osm/*.json` sauf dans le scénario dédié.
- 0.12.0 (05/12) : partage du plan et de la liste (P3 de la feuille de route). `src/data/share.ts` (lien `#liste=1~<parc>~<id>!m*2,…`, validé, retiré de l'adresse, appliqué seulement après choix : `offerShare`, `applyShare('replace'|'add')`), `src/ui/sharePlan.ts`, `ShareButton`, `ShareOffer`. Rappels au choix (`settings.reminders`, `Alert.remind`, `useReminders` : vibration et notification du service worker, application ouverte ; table réservée ajoutée aux rappels de départ).
- 0.13.0 (06/12) : « plus joli, plus fun » demandé par le propriétaire. Carnet du jour (`DayProgress.log`, `LogEntry`, `logStep` dans `completeStep`, `Carnet.tsx` : tampons, cases vides, `daySummary`, `dayText`, « Partager notre journée »), pictogrammes par type d'étape (`Glyph.tsx`), guirlande de fanions (fond du `body`, SVG en data URI), intensité des attractions dans Ma liste, « Incontournable » en jaune. Une seule animation : le tampon qui s'imprime (coupée si `prefers-reduced-motion`).
- 0.14.0 (06/12) : retours du propriétaire sur la 0.13 (guirlande refusée, tampons appréciés, « plus de fun, d'animation, de couleur », effigies du parc). Guirlande retirée ; bandeau du parc (`ParkBanner.tsx` : ciel et effigie originale par parc, jamais de logo, mascotte ni personnage : risque juridique) ; exploits du jour (`src/domain/exploits.ts`, `exploitInput`, `celebration` du store, `Celebration.tsx`) ; confettis (`Burst`) ; billet qui glisse en place avec focus sur le nouveau titre. Animations décoratives ≤ 5 s (WCAG 2.2.2) et coupées si `prefers-reduced-motion`.
- 0.15.0 (06/12) : scènes illustrées détaillées par parc (`ParkScenes.tsx`, 320 × 160, animations SVG `begin="indefinite"` lancées par `ParkBanner` à l'arrivée sauf `prefers-reduced-motion`, et rejouables par le bouton ▶). Demande du propriétaire : « château de princesse ou approchant », « village gaulois traversé par une attraction mythique » ; réponse : dessins originaux qui évoquent, sans reproduire le château Disney, une attraction précise, un logo ou un personnage. Le contraste du nom du parc est testé (`tests/scenes.test.ts`).
- 0.16.0 (06/12) : jeux pour patienter dans la file (demande du propriétaire), dans `src/games/` chargé à la demande (morceau séparé, mis en cache par le service worker) : logique pure testée (`logic.ts` : tour de blocs, défense tour par tour, enquête générée avec solution unique, Qui est-ce à 16 figures historiques distinguables), écrans `Tower`, `Defense`, `Mystery`, `WhoIs`, menu `GamesScreen` (jeu du parc en tête, `featuredGame`), records validés (`scores.ts`, clé `parcpilote:jeux`, effacée par `forgetAll`). Aucun personnage de bande dessinée ni contenu des parcs. Onglet `games` (bouton « Jeux » et « Jouer en attendant » sur le billet), bandeau du parc masqué sur les jeux.
- 0.16.1 (06/12) : recette rendue stable après un échec sur `main` (contraste mesuré pendant le glissement du billet) : la recette émule « moins d'animations » par défaut (`PHONE.reduced_motion`), sauf le scénario qui rejoue la scène ; et, avec « moins d'animations », plus aucune transition CSS (une transition de 0,01 ms décalait le lien d'évitement d'une image).
- 0.17.0 (06/12) : demandes du propriétaire. Pause sans durée (`DayProgress.openPause`, `startPause`, `endPause` : plan recalculé depuis « maintenant », ce qui ne tient plus est annoncé, une pause repas compte le repas). Escapade des grands (`GroupProfile.bigHeightCm`, `escapeOptions`, `startEscape` : heure de retour et lieu de rendez-vous pris dans le plan du groupe, `endEscape` : tampon « (les grands) », `DayProgress.escape`) ; les attractions trop grandes pour les petits restent hors du plan du groupe. Jeux en famille (`src/games/family.ts`, `FamilyGames.tsx` : Qui suis-je ?, Cherche et trouve, Petit bac, Ni oui ni non).
- 0.17.1 (06/12) : boutons laiton (« On a fini ! », gros bouton des jeux) illisibles au survol (fond sombre de `.btn-primary:hover`) ; survol laiton, contraste vérifié en recette sur le bouton survolé.
- 0.18.0 (06/12) : type, tailles et âge des attractions (demande du propriétaire, « notamment au Futuroscope »). Constat sur les vrais flux : Futuroscope, Walibi et PortAventura ne publient rien ; Astérix, Europa-Park, Gardaland, Nigloland publient des tailles dans le document de chaque attraction (`/entity/<id>`, pas dans `/children`), ambiguës. Choix du propriétaire : saisie par la famille, tailles du flux « à vérifier », référentiel ParcPilote (jamais copié du site d'un parc). `src/domain/rideFacts.ts` (types, fusion visiteur > référentiel > OSM > flux > catalogue, `enrichCatalog` idempotent via `base`, `suitsChildren`), `src/data/rideRef.ts` (types seulement), `factsFromEntity` et `fetchEntityFacts` (`FEED_HEIGHTS`, cache 30 jours), faits OSM dans un champ `facts` séparé de la copie mensuelle (anciens clients intacts), `rideFactsStore.ts`, `store.set` enrichit tout catalogue, `RideFacts.tsx` (étiquettes, « Préciser »), filtre par type, précisions jointes à l'avis. La recette déplie les sections paresseuses avant axe (`AXE_RUN`).
- 0.19.0 (06/12) : demandes du propriétaire. Temps libre une fois la liste faite (`AppStore.freeTime` : plus aucune attraction au plan, temps jusqu'à la fermeture ou jusqu'au départ pour la prochaine étape à heure fixe, attractions qui tiennent avec le retour compté ; `fillWith` : un tour de plus, étape suivante ; `FreeTime.tsx`). Lien pour faire découvrir l'application (`appLink`, `inviteText`, Aide et avis). Groupes (point par message, rendez-vous, fusion) : en 0.20 ; position en direct laissée aux outils existants (choix du propriétaire, pas de serveur).
- 0.20.0 (06/12) : groupes séparés (demande du propriétaire ; choix : point par message + partage de position des messageries existantes, pas de serveur). `src/data/groups.ts` (liens `#groupe=1~parc~nom~minute~lieu~lat,lon~id~suivant~minute` et `#rdv=1~parc~de~lieu~lat,lon~id~minute~durée`, validés, 12 h max, 5 km du parc), `DayProgress.groups` et `meeting`, `settings.groupName`. Store : `placeChoices`, `statusToSend`, `receiveStatus`, `offerMeeting`/`answerMeeting`, `setMeeting` (rendez-vous planifié comme un spectacle `MEET_ID` ajouté au catalogue du seul planificateur), `mergePreview`/`applyMerge` (fusion des listes, points à arbitrer, `planInputNow` extrait de `recompute`). UI : `Groups.tsx` (`GroupsPanel`, `MeetingOffer`, `MergeDialog`), « Finir la visite ensemble » dans `ShareOffer`, groupes sur la carte.
- 0.20.1 (06/12) : libellé « Refaire quel type d'attraction ? » au-dessus de la liste (il se coupait en colonne étroite).
- 0.20.2 (07/12) : Overpass saturé en journée (relances du 06 et 07/12 à 15 h et 21 h UTC : 0/13 puis 7/13 parcs). Demande du propriétaire : téléchargement aux heures creuses, tenté du 3 au 6 du mois vers 4 h (Paris) ; une copie de moins de 20 jours n'est pas retéléchargée (`FRESH_MS`, statut `fresh`), échec du workflow seulement si aucun parc obtenu alors que certains restent à faire.
- 0.21.0 (08/12) : banc d'essai demandé par le propriétaire (« ne pas dépendre de personnes réelles »). `sim/feed.ts` (`SyntheticDlp` : flux ThemeParks.wiki synthétique, événements `down`/`wait`/`no-show`, copies OSM du site redatées), `sim/engine.ts` (`Sim` : le persona suit le plan, marche et files réelles, imprévus à l'heure y compris en pleine file, invariants = bugs qui font échouer, frictions et angles morts au rapport), `sim/scenarios.ts` (3 journées), `sim/report.ts`, `vitest.sim.config.ts`, `npm run sim` dans le job « Vérifier ». Bug trouvé et corrigé : un spectacle (ou rendez-vous) pour lequel le groupe était parti sortait du plan avec « Impossible d'arriver à temps » pendant l'attente ou le spectacle (`PlanInput.atShowId`, `HELD_SHOW_GRACE_MIN`, message « est passé » pour un spectacle commencé).
- 0.21.1 (08/12) : partage entre groupes vu par le propriétaire. Un téléphone neuf ignorait un message d'un autre parc (lieu contrôlé contre le parc affiché) et ne voyait rien pendant la création du groupe. Désormais : lieu contrôlé contre le parc du message (`ParkLocator`), passage automatique sur ce parc pour un nouveau venu (`isNewcomer`), sinon proposition (`pendingPark`, `ParkSwitchOffer`, `acceptPark`) ; nouvelles et nom de groupe visibles dès l'accueil (`NewcomerNews`) ; groupes visibles même liste vide ; message illisible signalé ; ligne « Pas encore ParcPilote ? » dans les messages. `E2E_ONLY` pour rejouer une partie de la recette en local.
- 0.22.0 (08/12) : recommandations du banc d'essai acceptées par le propriétaire. Cache journalier de la structure du flux (`StructureCache` dans `loadLive`) ; « visite libre » en mode estimé (`persisted.freeVisits`, `withFreeVisits` appliqué dans `store.set`, `setFreeVisit`) ; heure de départ (`GroupProfile.leaveAtMin`, `planSnapshot` borne la fermeture, `leaveAt`) ; marge avant spectacle (`GroupProfile.showArrival`, `showMargin`, `SHOW_JUST_MARGIN_MIN`) et spectacle gardé avec moins de marge (`SHOW_MIN_MARGIN_MIN`, `SimResult.short`, pénalité `SHORT_MARGIN_PENALTY`) ; chevauchements nommés (`DroppedAnchor.reason`/`with`, `Alert.action` « keep-show », `runAlertAction`) ; escapade (`Escape.offAt`/`before`, `ESCAPE_MAX_RIDES`, `followEscape`, rendez-vous refusé avant le retour) ; temps libre avant une étape à heure fixe ; attente avant ouverture (`PlanInput.typicalPeak`, `PEAK_BY_INTENSITY`) ; attente inhabituelle (`unusualWait`, DLP) ; POI `rest` (bancs, abris) et `shop` (souvenirs) dans OSM, ignorés par les anciennes versions ; boutique proposée avant le départ (`leavingAlert`). Banc d'essai : l'heure de départ est donnée à l'appli, le groupe attend l'ouverture d'une attraction.
- 0.23.0 (08/12) : météo du parc (demande du propriétaire : « pluie dans 30 min / durée de la précipitation en cours »). Open-Meteo retenu (gratuit non commercial, sans clé, CC BY 4.0, pluie au quart d'heure AROME) ; l'API Météo-France demande une clé, impossible sans serveur. `src/data/weather.ts` (`weatherUrl` : coordonnées du parc arrondies à 0,01°, `parseWeather` borné, `weatherNews`), store `weather`, `refreshWeather` (15 min, jamais en démo, parc ouvert), `weatherAlert` (une heure avant la pluie), `coveredNearby` (`isCovered` : parcours scéniques et films, hors parcours en plein air), `WeatherPanel` (abri, point d'eau, source citée). CSP `connect-src` + `https://api.open-meteo.com`. Banc d'essai : ciel synthétique au format Open-Meteo (`withSky`).
- 0.24.0 (08/12) : panorama du banc d'essai sur tous les parcs (demande du propriétaire). `sim/parks.ts` (`SyntheticOsmPark` : flux ThemeParks.wiki bâti sur `static/osm/<parc>.json`, ids `api-e-…`), `sim/panorama.ts` (même famille dans 10 parcs en direct + Spirou en mode estimé, `panoramaReport` → `0-panorama.md`), `SimFeed` dans l'engine, invariants de frugalité (bugs). Bugs trouvés et corrigés : faits du flux par attraction redemandés à chaque actualisation quand absents (~200 requêtes/jour ; `entityFactsTried`, 6 h) ; spectacle laissé dans le plan alors qu'on y arriverait en retard, ou retiré pour de bon d'après un plan transitoire (`settle` re-résout sans lui, raison `too-late` vs `late`, choix gardé tant que seul le plan du moment l'exclut) ; attraction commencée juste avant l'heure de départ (`PlanInput.leaveAt` : finie avant le départ). Tables réservées toujours gardées au plan.
- TypeScript 7 : PR #16 fermée le 09/11 à la demande du propriétaire (typescript-eslint ne le gère pas). La tâche du lundi surveille et rouvre la PR (`@dependabot reopen`) quand ce sera possible ; fusion soumise à accord (majeure).
- Sécurité de l'outillage (05/12, PR #25, option A) : avis critique `cross-spawn` (via eslint) corrigé en 7.1.2, et alerte minimatch close par typescript-eslint 8.74.0 (minimatch 11), le correctif amont qu'attendait le propriétaire. `npm audit` : 0 vulnérabilité.
- Puy du Fou : **pas d'autorisation** de reprendre le programme (réponse du propriétaire le 05/11). La tâche quotidienne de reprise est abandonnée. Alternative livrée en 0.7.0 : lien vers le programme officiel et import du texte copié par le visiteur depuis une photo (analyse sur le téléphone, rien de republié).
- Phase 2 possible, avec accord (nouvelle dépendance) : OCR intégré (Tesseract.js auto-hébergé) si l'essai en parc montre que le copier-coller du téléphone gêne.
- Piste non prioritaire : Queue-Times comme source de secours. Elle impose un relais en ligne, car ce service n'autorise pas l'appel direct depuis le navigateur.
- À faire : un essai réel dans un parc autre que Disneyland Paris, car les flux n'ont été testés qu'en simulation. Prévu au Parc Spirou (ouvert les 7, 8 et 11/11, puis fermé jusqu'en avril) avec la fiche « 3_Recette_terrain_ParcPilote.md » du projet Claude. Les retours alimentent les tests de `programme.test.ts` avec des textes réécrits (ne jamais committer le texte d'un programme officiel : risque juridique).
