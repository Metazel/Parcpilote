# ParcPilote

Assistant de visite de parcs d'attractions : à tout moment, la meilleure prochaine étape pour le groupe, en tenant compte des temps d'attente en direct, de la marche, des spectacles choisis, des repas, du Single Rider, du Premier Access et de la Carte Facilité. Version 0.33.2 (version de test).

| Parc | Données |
| --- | --- |
| Disneyland Paris (2 parcs, référentiel détaillé, démo, Heures de Magie en Plus, Carte Facilité, Carte de Priorité) | En direct |
| Parc Astérix, Europa-Park, Futuroscope, Nigloland, Walibi Rhône-Alpes, Walibi Belgium, Walibi Holland, Gardaland, Mirabilandia, PortAventura World | En direct (liste, positions, attentes, séances et horaires lus dans le flux ; parc principal seulement : sans Rulantica ni Traumatica à Europa-Park, sans Ferrari Land ni Caribe Aquatic Park à PortAventura) |
| Puy du Fou, Parc Spirou Provence | Mode estimé : pas de flux public ; spectacles et attractions issus d'OpenStreetMap ou ajoutés par vous, attentes estimées à corriger sur place, séances, horaires, attentes et fermetures saisis ou importés depuis le programme du jour (texte copié d'une photo) |

## Ce que fait l'application

### Les moments de la visite (0.9.0)

| Moment | Ce que fait l'application |
| --- | --- |
| Je prépare une visite d'un ou plusieurs jours | **Groupe → « Préparer la visite »** : la démarche en quatre étapes, les journées de visite (jusqu'à 7) et, à Disneyland Paris, les parcs de chaque journée. Chaque journée a sa part de la liste : ce qui est dans ses parcs, sur la première journée de ce parc, ou sur une autre (« Jour », ou « Chaque jour ») ; **Ma liste → Journée** prépare la liste de chacune. |
| Qui sommes-nous ? | Groupe → Préparer la visite → **« Choisir un profil de visite »** (ou, pour chaque journée préparée, « Profil de visite ») : Sensations fortes, En tribu avec des tout-petits, En amoureux, Fans du parc, Première visite, Visite accessible. Un aperçu montre la liste de départ (incontournables, si possible), ce qui serait retiré et les réglages conseillés ; on remplace ou on complète la liste, et les réglages arrivent dans le formulaire, à enregistrer. Bâti sur les données de ParcPilote (type, intensité, taille, accès payant, attentes du jour), dans tous les parcs ; jamais repris d'un guide ou du site d'un parc. |
| Voir un spectacle | Ma liste, pour chaque spectacle : **« Au meilleur moment »** (le plan choisit la séance qui s'insère le mieux dans la journée) ou **une séance imposée** (le plan s'organise pour y être à l'heure). Pour un jour à venir : les séances habituelles, vues par l'appli ces 30 derniers jours, et celles que vous saisissez (programme, application officielle) ; le jour J, la séance imposée est recalée sur la vraie, et si elle n'existe pas, le plan choisit la meilleure et le dit. |
| Je programme une visite à venir | **Plan → Jour** : plan prévisionnel heure par heure du jour choisi parmi les ouvertures publiées (sinon les deux semaines à venir, horaires habituels à vérifier), avec des attentes estimées d'après une journée type. La journée en cours n'est pas modifiée. **« Programmer cette visite »** garde le jour et le parc de départ sur le téléphone ; « Annuler la programmation » l'efface. |
| Un parc ou deux | Disneyland Paris, deux parcs le même jour : **« Commencer par »** compare les deux départs (incontournables, attractions, attente) et dit lequel est conseillé ; le groupe peut en choisir un autre, et tout le plan est réorganisé (la première attraction est dans le parc choisi). **« Changer de parc vers 13:40 »** : le meilleur moment pour passer d'un parc à l'autre, après quelle étape et pour quelle première étape. Le prévisionnel montre ce qui tient dans la journée et ce qui n'y tient pas, avec la raison. |
| Et si on partait de là, à cette heure ? | Plan → Jour → **« Simuler »** : la visite rejouée depuis l'entrée d'un parc ou depuis une attraction ou un spectacle, à l'heure choisie ; « Revenir à l'ouverture » efface la simulation. |
| Le jour J, à l'entrée | Maintenant → **« Visite programmée aujourd'hui »** : « On commence par … » lance le plan en direct, « Commencer plutôt par … » change de parc de départ. Si la position est activée, l'application reconnaît l'entrée (à 300 m) et demande « Vous êtes à l'entrée de … : on commence la visite ? » ; rien ne démarre sans confirmation, et la position reste sur le téléphone. |
| Manger au parc, au restaurant ou non | Groupe : déjeuner et dîner sur le pouce, à table (avec réservation), en pique-nique ou sans pause, repris dans le prévisionnel. |
| Choisir ce qui convient à chacun | Ma liste : **type** de chaque attraction (montagnes russes, parcours scénique, aquatique, manège, tour ou balancier, voitures, pour les petits, film ou simulateur, à pied, aire de jeux, train ou bateau), filtre par type, **tailles** (minimum, sans adulte, maximum) et **âge**, avec « À vérifier sur place » quand le chiffre vient d'un flux. **« Préciser »** : la famille note ce qu'indique le panneau à l'entrée ; gardé sur le téléphone, pris en compte par le plan et joint, si le testeur le veut, à son avis. |
| Plusieurs enfants | Groupe → **« Il y a des enfants dans le groupe »** : la taille de chacun (jusqu'à 8) et, si on veut, son prénom (gardé sur le téléphone ; il n'en sort que dans le carnet du jour, si vous le partagez). Ma liste dit **qui peut faire quoi** (« Pour Léa et Tom, pas pour Zoé », « Zoé : avec un adulte ») ; le plan du groupe suit le plus petit. |
| Les enfants d'abord | Ma liste : filtre **« Pour les enfants »** (attractions douces ou faites pour eux, accessibles à la taille du plus petit, spectacles), puis « Incontournable » pour leurs préférées. Une attraction dont on ne sait rien n'y figure pas tant qu'elle n'est pas précisée. |
| Je me renseigne avant d'y aller | Ma liste → **« Ce que disent les relevés »** : les attentes habituelles du type de jour (semaine, samedi, dimanche), les **creux qui reviennent** pour vos choix, les attractions souvent arrêtées. Sur chaque attraction : son attente habituelle et ses creux, **« Avis récents »** (recherche Google limitée au dernier mois, ouverte par vous) et **« Ma note »** (gardée sur le téléphone, rappelée sur le billet le jour J). Le plan place les longues files dans leurs creux habituels. |
| Le coupe-file, une stratégie | Plan → Jour : **« Bilan coupe-file »** (minutes gagnées avec un Premier Access sur les incontournables les plus longs). Le jour J, pendant l'attente d'un spectacle, ParcPilote conseille de préférence un créneau qui commence **juste après** : la place gardée se transforme en temps gagné. |
| Arrivé à l'entrée, par où commencer ? | Carte **« Par où commencer »** : l'heure à laquelle être à l'entrée (30 min avant l'ouverture, ou avant les Heures de Magie en Plus) et les trois premières étapes. Accessible depuis Maintenant quand le parc n'est pas encore ouvert. |
| Il va pleuvoir, il fait chaud | Maintenant → **« Météo du parc »** : une image du ciel (soleil, nuages, pluie, orage, neige, brouillard, nuit ; dessin original, avec son texte) et les trois prochaines heures en images ; « Pluie dans 30 min (vers 15:30), pendant environ 45 min », « Il pleut : fin prévue dans 10 min », ou la chaleur ressentie ; pendant une averse, les attractions couvertes les plus proches (« On y va »), par forte chaleur le point d'eau le plus proche. Alerte une heure avant la pluie. Données Open-Meteo (pluie au quart d'heure, modèle AROME de Météo-France sur la France). |
| Toilettes, eau, faim, s'asseoir, souvenirs | Maintenant → **« Un besoin ? »** : les trois lieux les plus proches en minutes de marche (toilettes, eau, restauration, bancs et abris, boutiques), et l'itinéraire tracé sur la carte. Avant l'heure de départ, la boutique la plus proche est proposée. |
| Toute la famille sur le même plan | **« Partager le plan avec le groupe »** (Plan) et **« Partager ma liste »** (Ma liste) : message avec les horaires et un lien qui ouvre la même liste sur un autre téléphone, envoyé par le partage du téléphone. Le téléphone qui reçoit le lien demande avant de changer quoi que ce soit (utiliser, ajouter à sa liste ou ignorer). |
| Le souvenir de la journée | Maintenant → **« Carnet du jour »** : un tampon par attraction ou spectacle, les exploits du jour, le total d'attente et de marche estimées, et **« Partager notre journée »**. |
| Les grands veulent une attraction interdite aux petits | Groupe → « Des plus grands (adultes ou enfants) peuvent faire certaines attractions sans les petits ». Ces attractions restent dans Ma liste (« en escapade ») sans entrer dans le plan du groupe. Maintenant → **« Escapade des grands »** : **qui part** (les enfants plus grands que le plus petit, avec un adulte, ou des adultes seuls), les attractions possibles pour eux avec le temps aller-retour (celles de la liste d'abord, le bon moment signalé quand la famille fait une attraction douce), puis l'heure de retour et le **lieu de rendez-vous** pris dans le plan du groupe ; « Ils sont revenus ! » ajoute un tampon au carnet, au nom de ceux qui sont partis. |
| La liste est faite et il reste du temps | Maintenant → **« Votre liste est faite : il reste 1 h 40 »** avant la fermeture ou avant le spectacle choisi pour la fin de journée (le retour à temps est compté). « Presque personne à… » pour les attractions à 5 min d'attente ou moins, choix du type à refaire (ou une déjà faite), et les attractions qui tiennent, les plus rapides d'abord ; « On y va » en fait la prochaine étape. |
| Le groupe se sépare | Maintenant → **« Groupes séparés »** : « Dire où on est » envoie par message le nom du groupe, le lieu (prochaine étape, dernière étape, lieu proche ou position GPS si on la choisit) et l'étape suivante ; le téléphone qui ouvre le lien affiche « les ados : Big Thunder Mountain, il y a 10 min », sur la carte aussi. Un téléphone qui n'a pas encore ParcPilote l'ouvre dans le navigateur : il passe sur le parc du message, montre les nouvelles et demande un nom de groupe pour pouvoir répondre. Pour une position en direct, la messagerie de la famille (partage de position) fait déjà très bien. |
| Se retrouver | **« Proposer un rendez-vous »** : lieu, heure, temps ensemble ; le rendez-vous entre dans le plan comme un spectacle (on y est à l'heure, la marche est comptée) et s'envoie à l'autre groupe, dont le téléphone demande avant de l'ajouter. |
| Finir la visite ensemble | L'autre groupe envoie sa liste ; en ouvrant le lien, **« Finir la visite ensemble »** montre ce qu'il faut arbitrer : ce que les deux veulent (la priorité la plus haute gagne), ce qui n'est que dans une liste, ce qui devient trop grand pour le plus petit (escapade des grands possible) et ce qui ne tiendrait plus avant la fermeture. Une seule liste, nombre de personnes et taille du plus petit mis à jour. |
| Faire découvrir l'application | Aide et avis → **« Envoyer le lien de ParcPilote »** : le lien et la façon de l'installer, par le partage du téléphone ; ni liste ni réglages. |
| Patienter dans la file | **« Jeux »** (en haut de l'écran, ou « Jouer en attendant » sur le billet quand l'attente dépasse 10 min) : quatre jeux, tous disponibles dans tous les parcs, celui du parc en tête. **La tour de blocs** (château, cristal, bois ou donjon selon le parc ; un seul bouton, trois vitesses), **Défends le village** (légions romaines contre village gaulois, tour par tour, en tête au Parc Astérix), **L'enquête du reporter** (indices et suspects, en tête au Parc Spirou), **Qui est-ce ? Histoire de France** (16 grandes figures, en tête au Puy du Fou). **À plusieurs, en famille** : **Qui suis-je ?** (téléphone sur le front ; animaux, métiers, fête foraine, histoire), **Cherche et trouve** (défis d'observation pour les petits), **Le petit bac du parc**, **Ni oui ni non**. Hors ligne, rien n'est envoyé, records gardés sur le téléphone, jouables au clavier et au lecteur d'écran. |
| L'heure de partir | Groupe → **Rappels** (au choix) : vibration et notification avant un spectacle, un créneau Premier Access, une table réservée ou le retour Carte Facilité, tant que l'application est ouverte ou en arrière-plan. |
| Un imprévu décale le programme | **« Pause » de 15, 30 ou 45 min** : le plan repart après. **Pause sans durée** (toilettes, repas qui s'éternise, enfant fatigué) : « On y va : mettre la visite en pause », puis **« On a fini ! »** : le plan est recalculé et l'application dit ce qui ne tient plus dans la journée (en alerte s'il s'agit d'un incontournable) ; une pause repas compte le repas comme pris. **« Plus tard »** : l'attraction revient dans le plan au bout d'une heure, sans être perdue comme avec « Passer ». |
| Je teste et je donne mon avis | **« Aide et avis »** (en haut de l'écran) : mode d'emploi en quatre étapes, essai sans visite (démo Disneyland Paris), message d'avis avec informations techniques facultatives et affichées, envoyé par le testeur lui-même (partage du téléphone ou copier-coller). |
| Pas de réseau dans le parc | **« Préparer le hors-ligne »** : liste du parc, allées et services gardés sur le téléphone. Hors réseau, la carte affiche le **plan des allées** du parc à la place du fond de carte, avec les attractions, les services et le trajet ; le fond revient avec le réseau. Les tuiles OpenStreetMap ne sont jamais téléchargées à l'avance (leur politique d'usage interdit l'usage hors ligne). |

### Toutes les fonctions

- **Maintenant** : la prochaine étape sur un seul écran (marche, attente, heure d'arrivée, file conseillée), avec « Fait », « Passer » et « Signaler ».
- **Plan** : l'itinéraire de la journée sous forme de tracé, recalculé à chaque mise à jour ; « Faire maintenant » et « Retirer » par étape.
- **Ma liste** : attractions en « Incontournable » ou « Si possible », nombre de fois souhaité dans la journée (jusqu'à 5), spectacles « au meilleur moment » ou à une séance imposée, journée de chaque choix quand plusieurs sont préparées, filtrage automatique selon la taille du plus petit.
- **Carte interactive** : fond OpenStreetMap, attractions colorées selon l'attente, spectacles, restauration, toilettes et points d'eau (couches à cocher), géolocalisation avec précision, « À proximité » trié par temps de marche réel.
- **Circuit tracé** : tout le plan du jour dessiné sur les allées, étapes numérotées, prochain tronçon mis en avant, et pour chaque tronçon la durée, la distance et les allées empruntées (« par Main Street U.S.A., … »). Itinéraire à la demande depuis votre position vers n'importe quel lieu.
- **Groupe** : taille du groupe, enfant, Single Rider, budget Premier Access, rythme, poussette, pause déjeuner, parc de départ, carte d'accès (Carte de Priorité ou Carte Facilité).
- **Carte de Priorité (handicap)** : le titulaire et 4 accompagnateurs au plus passent par l'accès dédié de l'attraction (la sortie, ou la file Premier Access pour certaines) ; accès prioritaire mais pas toujours immédiat, compté environ 5 min (10 min par la file Premier Access, attentes estimées). Les autres membres du groupe font l'attraction de leur côté et retrouvent le titulaire à la sortie. Le Premier Access payant n'est plus conseillé.
- **Carte Facilité (ALD)** : le titulaire s'inscrit à l'entrée Premier Access d'une attraction et reçoit une heure de retour égale à l'attente ; une seule inscription à la fois. Le plan place l'inscription, occupe le délai avec d'autres attractions en file normale, puis revient à l'heure de retour. L'heure donnée par le Cast Member est saisie dans l'application et remplace la prévision.
- **Groupe scindé** : le titulaire passe avec 4 accompagnateurs au plus, enfants compris ; au-delà, les autres personnes font chaque attraction de leur côté (Single Rider si accepté) et retrouvent le groupe à la sortie. Si aucune file ne leur permet de sortir à moins de 10 min du groupe, le plan le dit.
- **Heures de Magie en Plus** : lues dans les horaires officiels du jour ; si le groupe y a droit (hôtels Disney, certains pass), le plan commence par les attractions ouvertes avant l'ouverture officielle. Avant l'ouverture, les attractions fermées sont planifiées à partir de l'heure d'ouverture au lieu d'être écartées.
- **Repas** : déjeuner et dîner, chacun « sur le pouce » (comptoir, kiosque, food truck), « à table » (restaurant avec service, avec heure de réservation) ou en pique-nique. Le plan choisit le lieu le plus pratique sur le parcours, ou celui que vous indiquez dans Ma liste, compte la marche et la durée moyenne (30, 75 ou 40 min, modifiables) et se cale sur la réservation. À Disneyland Paris, l'aire de pique-nique est hors des parcs : la sortie et le nouveau contrôle de sécurité (15 min) sont comptés. Restaurants à table, comptoirs et aires de pique-nique sur la carte ; lien vers le menu (OpenStreetMap) ou vers la page officielle des restaurants.
- **Alertes** dans l'application : panne, réouverture, attente qui chute, départ pour un spectacle, données trop anciennes.
- **Premier Access** : conseil chiffré (minutes gagnées, prix), puis saisie du créneau acheté qui devient une étape du plan.
- **Plusieurs parcs** : choix du parc dans Groupe (dès le premier écran) ; changer de parc recommence la journée et garde la liste de chaque parc. Pour les parcs autres que Disneyland Paris, la structure (parcs, positions des entrées) est déduite du flux en direct et la dernière liste reçue est gardée 30 jours pour les journées sans réseau. Si le flux tombe : dernières données du jour, puis mode estimé.
- **Mode estimé** : « Ajouter une attraction ou un spectacle » (nom, type, durée), saisie des séances lues sur le programme, horaires du jour modifiables ; le plan les prend en compte comme des données en direct.
- **Importer le programme du jour** (mode estimé) : photographiez le programme ou un panneau, copiez le texte reconnu par le téléphone (Texte en direct sur iPhone, Google Lens sur Android) et collez-le. L'application reconnaît sur l'appareil les horaires du parc, les séances par spectacle, les attentes affichées et les attractions fermées, les rattache aux lieux connus, puis vous montre un aperçu à cocher avant de l'ajouter à la journée. Les spectacles inconnus ne sont ajoutés que si vous les cochez. Le texte n'est ni envoyé ni conservé.
- **Liens officiels** : site de chaque parc dans Ma liste et dans Groupe ; programme officiel (Puy du Fou) ou calendrier (Parc Spirou) dans le bloc d'import.
- **Mode démo** déterministe (Disneyland Paris) : journée simulée, horloge accélérée, pannes déclenchables. Il sert aussi à préparer sa visite la veille.

## Habillage et accessibilité

- **Plein écran (0.33.2)** : installée sur l'écran d'accueil, l'application s'ouvre en plein écran (sans la barre d'état du téléphone) sur Android ; l'iPhone ne le permet pas et garde sa barre. L'heure reste affichée dans le bandeau du parc ; rien ne passe sous l'encoche de la caméra.
- **Tout sur un écran (0.33.0)** :
  - **Maintenant** tient sur un téléphone (390 × 844) : bandeau du parc compact, jauge du jour, billet resserré, « Un besoin ? » sur une ligne, puis des tuiles « en un coup d'œil » (coupe-file conseillé, ensuite, météo, groupes, carnet) qui ouvrent leur panneau une à une. L'astuce du geste disparaît une fois le geste utilisé.
  - **Groupe** : chaque section est repliée sur une ligne qui dit ce qui est réglé (« 3 personnes, dont 1 enfant (110 cm) », « Marche : normal, déjeuner sur le pouce vers 12:30 »). Au premier lancement, seuls le parc et « Qui vient » sont ouverts. Un champ à corriger ouvre sa section. Réglages de l'application regroupés. Écran passé d'environ 7 hauteurs d'écran à moins de 1,5.
  - **Carte** : miniature en haut de l'écran, qui s'agrandit en plein écran d'un appui ; un appui à côté, « Réduire la carte » ou Échap la réduisent. Attente écrite sur la carte à côté des attractions de la liste ; fiche du lieu choisi en bas de la carte ; à proximité, circuit et attentes repliés avec leur essentiel.
  - **Urgence toilettes** : bouton « Toilettes » dans le bandeau du parc, sur tous les écrans : un appui ouvre la carte en plein écran sur les toilettes les plus proches, trajet tracé et minutes à pied.
- **Le jeu de plateau (0.32.0)** : la journée est un plateau. Dans Plan, chaque étape est une case (pictogramme, heure, nom, étoile pour un incontournable) sur un parcours qui serpente de « Départ » à « Arrivée » ; les cases faites sont tamponnées et le pion se tient sur la prochaine étape. Dans Maintenant, une jauge d'une ligne montre la case en cours, les incontournables faits et « Plateau » ; le plateau de Plan ne garde que les deux dernières cases faites (les autres sont comptées dans « Départ » et tamponnées dans le carnet). Le pion sautille quand il avance (coupé si l'appareil demande moins d'animations). Quand la liste est faite, « Laisser le dé choisir » tire au sort une attraction qui tient dans le temps restant. L'état de chaque case est aussi écrit pour les lecteurs d'écran.
- **Gestes rapides** : glisser le billet vers la droite quand c'est fait, vers la gauche pour plus tard ; un geste court ou vertical ne fait rien et les boutons restent (WCAG 2.5.1 et 2.5.7). Les liens soulignés sont devenus des pastilles avec pictogramme (Passer, Plus tard, Trajet, Signaler, Jouer ; Préciser, Avis récents, Ajouter une note), la priorité se choisit par jetons ✕ / ☆ / ★, et le bandeau du parc se réduit hors de Maintenant.
- **Le billet** : la prochaine étape se présente comme un billet d'attraction (bandeau à la couleur du parc, perforation, chiffres en grand). Le reste de l'interface reste sobre ; les couleurs des parcs ne servent qu'à structurer (bandeau, tracé du plan, repères de zone).
- **Le parc visité en tête d'écran** : une scène illustrée de ce que le lieu évoque (château de princesse sous un feu d'artifice, village gaulois traversé par un grand huit en bois, maisons à colombages au pied d'un hyper coaster, pavillons de cristal, tour de chute en forêt, looping de fête foraine, lac sous les Alpes, grande roue au couchant, village blanc et phare, château fort et arène, champs de lavande). Dessins originaux : aucun logo, mascotte, personnage ni attraction précise des parcs n'est reproduit. La scène s'anime à l'arrivée (moins de 5 secondes, sauf si l'appareil demande moins d'animations) et se rejoue à volonté avec le bouton ▶ (« Rejouer l'animation »).
- **La fête foraine** : un pictogramme par type d'étape (grande roue pour les attractions, étoile pour les spectacles, éclair pour Premier Access, billet pour la Carte Facilité, couverts pour les repas) sur le billet et le tracé du plan, l'intensité des attractions (douce, familiale, sensations) en couleur et en toutes lettres, « Incontournable » en jaune comme le bouton principal.
- **Le carnet du jour** : chaque attraction ou spectacle fait laisse un tampon daté (encre à la couleur du type d'étape, légère inclinaison fixe), des cases vides montrent ce qui reste au programme. Le tampon s'imprime avec une gerbe de confettis quand on touche « Attraction faite », et le billet suivant glisse en place (le focus clavier le suit).
- **Les exploits du jour** : premier tampon, lève-tôt, en rythme (5), infatigable (10), aux premières loges (2 spectacles), mission accomplie (tous les incontournables), deux parcs. Une médaille et des confettis saluent chaque exploit quelques secondes au-dessus des onglets (message annoncé aux lecteurs d'écran). Toutes les animations sont coupées si l'appareil le demande.
- **Typographies auto-hébergées** (licence OFL, aucune requête vers un tiers) : Bricolage Grotesque pour les titres et les chiffres, Atkinson Hyperlegible Next pour le texte, dessinée pour les personnes malvoyantes.
- **Adaptatif** : barre d'onglets en bas sur téléphone, navigation latérale et mises en page sur deux colonnes à partir de 1000 px ; thèmes clair et sombre ; mode contraste élevé de Windows.
- **RGAA 4.1** : liens d'évitement, titre de page par vue, hiérarchie de titres, focus visible, erreurs de saisie liées au champ avec focus, liens « nouvelle fenêtre » annoncés, texte à 200 % et espacement du texte augmenté sans perte, aucun défilement horizontal à 320 px, cibles tactiles de 44 px, animations coupées si l'appareil le demande. Contrastes vérifiés par calcul (texte ≥ 7:1, texte secondaire ≥ 4,5:1, commandes ≥ 3:1). Vérifié automatiquement à chaque version (axe-core WCAG 2.2 AA en clair et sombre, sur téléphone et grand écran, et 10 scénarios RGAA dédiés) ; conformité non auditée par un tiers.
- **Performance** : le plan est calculé dans un worker, l'interface ne se bloque jamais (pire interaction mesurée à 120 ms sur téléphone simulé, contre 400 ms auparavant, aucune tâche longue) ; rendu différé des zones hors écran dans Ma liste ; carte chargée à la demande.

## Démarrer

```bash
npm install
npm run dev            # développement
npm run check          # types stricts + lint + tests unitaires
npm run sim            # banc d'essai : journées simulées en accéléré, rapports dans sim/rapports/
npm run build          # PWA installable dans dist/
npm run build:single   # un seul fichier HTML autonome dans dist-single/
npm run test:e2e       # recette navigateur : pip install -r e2e/requirements.txt, après les deux builds
```

## Architecture

```
src/
  domain/   modèle, temps (Europe/Paris), marche, prévision d'attente, planificateur, conseil Premier Access
  data/     parcs proposés, référentiel indicatif (Disneyland Paris), adaptateur ThemeParks.wiki validé, mode estimé, simulation démo
  state/    persistance validée (localStorage), store applicatif, client du worker de planification
  workers/  calcul du plan hors du fil principal
  ui/       écrans Preact, styles, polices auto-hébergées
tests/      tests unitaires (Vitest)
sim/        banc d'essai : parc synthétique, personas, imprévus, rapports QA
e2e/        recette navigateur (Playwright)
```

- **100 % client** : aucun serveur, aucun compte.
- **Données officielles en direct** via [ThemeParks.wiki](https://themeparks.wiki/), qui relaie le flux de Disneyland Paris : temps d'attente standard et Single Rider, statuts (ouverte, fermée, en panne, en rénovation), créneaux et prix Premier Access, horaires du parc et Heures de Magie en Plus, séances de spectacles, restaurants. Si l'API est injoignable, l'app utilise les dernières données du jour (jusqu'à 90 min) puis la démo (Disneyland Paris) ou le mode estimé (autres parcs).
- **Pas d'appel direct aux points d'accès privés de l'application Disneyland Paris** : ils ne sont pas documentés, exigent des identifiants extraits de l'application et leur extraction automatisée est contraire aux conditions d'utilisation (et au droit des bases de données). Ils changent sans préavis, ce qui casserait l'app en plein parc. ThemeParks.wiki fournit les mêmes données par une API publique stable. DLPwait n'expose qu'un client Python sans API web documentée : non retenu.
- **OpenStreetMap** : allées piétonnes, toilettes, restauration et points d'eau, lus une fois par parc puis gardés sur l'appareil. Source : la **copie mensuelle servie par le site** (`static/osm/<parc>.json`, workflow « Données OpenStreetMap », licence ODbL rappelée dans chaque fichier et dans `static/osm/LISEZMOI.md`), à défaut Overpass (zone fixe autour du parc, jamais votre position). Une copie de moins de 30 jours sur l'appareil évite tout téléchargement ; une copie plus ancienne (jusqu'à 120 jours) reste préférée à Overpass si le site ne répond pas. Plus court chemin (Dijkstra) sur les allées ; les routes de service privées (coulisses) sont exclues. Sans ces données, repli sur l'estimation à vol d'oiseau, signalé à l'écran.
- **Planificateur** : problème de tournée avec fenêtres de temps et temps dépendants de l'heure. Construction gloutonne pondérée par la priorité (avec bonus d'urgence pour les files qui vont s'allonger), puis recherche locale (insertion, suppression, déplacement, échange), évaluée par simulation complète de la journée. Hystérésis : la prochaine étape ne change que si le gain dépasse 10 min.
- **Prévision v0.1** : temps affiché × courbe horaire générique, pondérée par l'horizon, corrigée par vos propres signalements.
- **Marche** : distance sur les allées OpenStreetMap (sinon vol d'oiseau × 1,35), vitesse selon le rythme, ×1,2 avec poussette, +10 min pour changer de parc.
- **Carte** : Leaflet 1.9.4 intégré au bundle (pas de CDN), chargé seulement à l'ouverture de l'onglet Carte. Tous les éléments dessinés sont stylés par classes CSS ; aucun HTML construit à partir des données.

## Sécurité et vie privée

- Deux dépendances d'exécution (Preact, Leaflet), versions figées. `npm audit` : 0 vulnérabilité.
- CSP stricte dans la PWA : `script-src 'self'`, `connect-src` limité à `api.themeparks.wiki`, `overpass-api.de` et `api.open-meteo.com` (météo, accord du propriétaire le 08/12), images limitées à `tile.openstreetmap.org`, pas de `unsafe-inline`.
- Aucun HTML injecté : rendu Preact échappé ; `innerHTML` et `dangerouslySetInnerHTML` interdits par le lint.
- Toutes les données externes (API) et stockées (localStorage) sont validées champ par champ ; identifiants restreints à un jeu de caractères sûr, tailles bornées.
- Texte de programme collé : 5 000 caractères au plus, caractères de contrôle et de direction retirés, libellés réduits à du texte simple (80 caractères), heures et attentes bornées, chaque valeur revérifiée par le store avant enregistrement.
- Requêtes anonymes : sans cookies, sans référent, sans cache HTTP.
- Géolocalisation optionnelle, traitée uniquement sur l'appareil ; signalements locaux. Le serveur de tuiles voit la zone de carte affichée (inhérent à toute carte en ligne), jamais la position GPS.
- Lien de liste partagée : tout est après « # » (jamais envoyé au site), seuls le parc et des identifiants d'attraction y figurent ; le téléphone qui le reçoit le valide entièrement (parc connu, identifiants sûrs, 150 au plus, priorités et répétitions bornées), le retire aussitôt de l'adresse et ne change rien sans l'accord du visiteur.
- Messages entre groupes (`#groupe=`, `#rdv=`) : rien d'automatique, chaque message est envoyé par une personne via les applications du téléphone. Le téléphone qui le reçoit le valide entièrement (parc connu, nom limité à des lettres et chiffres, 24 caractères, lieu de 60 caractères sans balisage, position à moins de 5 km du parc, message de moins de 12 h, identifiants sûrs), le retire aussitôt de l'adresse ; un rendez-vous n'entre dans le plan qu'après accord. Position GPS seulement sur choix explicite, arrondie à 10 m.
- Notifications : permission demandée seulement quand le visiteur active les rappels.
- Météo (Open-Meteo, gratuit pour un usage non commercial, sans clé, CC BY 4.0) : seules les coordonnées du parc, arrondies au kilomètre, sont envoyées, jamais la position du téléphone ; une requête toutes les 15 min au plus, seulement le jour de la visite, parc ouvert ; réponse validée valeur par valeur (heures, quantités de pluie et températures bornées). Source citée à côté de chaque affichage. Si ParcPilote devenait commercial, l'offre payante d'Open-Meteo serait nécessaire.
- Fiches d'attraction : précisions de la famille et tailles du flux gardées sur le téléphone (clés `parcpilote:fiches` et `parcpilote:fiches-flux`), validées à la relecture (types connus, tailles de 60 à 210 cm, âge de 0 à 18 ans, 400 attractions par parc au plus), effacées par « Effacer toutes mes données ». Requêtes du flux limitées à 3 à la fois et arrêtées après 10 échecs.
- Données OpenStreetMap validées comme le reste (bornes géographiques, tailles, index) avant d'être utilisées ou relues depuis le cache, y compris la copie servie par le site.
- Workflow « Données OpenStreetMap » (du 3 au 6 du mois vers 4 h, heure creuse d'Overpass ; chaque nuit ne retélécharge que les parcs dont la copie a plus de 20 jours, en repartant de la branche du mois si elle existe) : le job qui télécharge n'a aucun droit d'écriture ; celui qui écrit n'exécute aucun paquet npm, n'accepte que des fichiers `static/osm/<parc>.json` contrôlés et pousse une branche `donnees-osm-AAAA-MM`, jamais `main`. La PR passe les trois contrôles avant fusion.
- Workflow « Historique des attentes » (`attente.yml`, un relevé toutes les 15 min de 7 h à minuit environ, chaque lancement relevant en boucle pendant 5 h 30 car GitHub retarde et saute la plupart des tâches planifiées ; jamais plus d'une fois par 5 min comme le demandent les conditions de ThemeParks.wiki) : un relevé du flux public de chaque parc en direct, replié dans un modèle (moyenne par demi-heure et type de jour, oubli progressif : les 4 dernières semaines pèsent le plus). Le relevé brut n'est jamais conservé ni publié ; l'état d'apprentissage reste dans le cache des Actions. Chaque dimanche soir, le modèle arrondi (pas de 5 min, minimum de relevés) est proposé sur une branche `attente-AAAA-MM-JJ` (`static/attente/<parc>.json`, mention « Powered by ThemeParks.wiki ») : job de relevé en lecture seule, job d'écriture sans npm qui valide les fichiers. Aucune clé ni secret.
- Hébergement recommandé : HTTPS statique, avec en en-têtes HTTP la même CSP plus `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` et `Referrer-Policy: no-referrer`.

## Mise en ligne

### GitHub (recommandé)

Le workflow `.github/workflows/ci.yml` vérifie, construit, teste puis publie l'application sur GitHub Pages à chaque push sur `main` :

| Job | Contenu |
| --- | --- |
| `verify` | types, lint, 349 tests unitaires, banc d'essai, `npm audit` |
| `build` | PWA (`dist/`) et fichier unique (`dist-single/`) ; artefact Pages sur `main` |
| `e2e` | 83 scénarios Playwright (dont accessibilité RGAA), captures en artefact ; une suite en échec est rejouée une fois, les instabilités sont signalées en annotation |
| `deploy` | publication GitHub Pages (push ou lancement manuel sur `main`) |

Les pull requests passent les trois premiers jobs sans publier. Un passage hebdomadaire rejoue l'audit. Les actions sont épinglées par empreinte SHA, les permissions limitées par job ; le workflow est contrôlé par `actionlint` et `zizmor`. Dependabot (`.github/dependabot.yml`) propose chaque semaine les mises à jour npm, pip et GitHub Actions, avec un délai de 14 jours.

Dépôt : [Metazel/Parcpilote](https://github.com/Metazel/Parcpilote), avec **Settings > Pages > Source** réglé sur **GitHub Actions**. Toute modification passe par une pull request ; la fusion sur `main` publie le site à **https://metazel.github.io/Parcpilote/**. Variable de dépôt `SKIP_E2E=true` pour sauter la recette en cas de souci. Avec un compte GitHub Free, GitHub Pages exige un dépôt public ; un dépôt privé demande GitHub Pro.

### Autre hébergement

`npm run build` produit `dist/`, à déposer sur n'importe quel hébergement statique HTTPS (GitHub Pages, Netlify, Cloudflare Pages, serveur nginx). Le HTTPS est indispensable pour la géolocalisation et l'installation de la PWA. Les tuiles `tile.openstreetmap.org` conviennent à un usage personnel ; pour une diffusion large, prendre un fournisseur de tuiles avec clé (politique d'usage OSM).

## Fiabilité des données réelles (0.8.0)

Recette faite le 09/11/2026 sur les vrais flux ThemeParks.wiki et OpenStreetMap des 11 parcs en direct, depuis un navigateur. Constats et correctifs :

- **Nigloland** : le flux ne donne aucune position, et l'application écartait donc tout le parc (« données inaccessibles »). Désormais, le centre connu du parc sert d'entrée, puis les attractions prennent leur position OpenStreetMap quand le nom correspond. Les autres restent à l'entrée.
- **Parcs annexes** : Europa-Park mêlait Rulantica (parc aquatique) et Traumatica (événement), et PortAventura mêlait Ferrari Land et Caribe Aquatic Park, qui demandent un autre billet. Seul le parc principal est gardé.
- **Jour de fermeture** : un parc fermé ce jour-là (calendrier publié sans ouverture aujourd'hui) n'est plus présenté comme ouvert. Un bandeau donne la prochaine ouverture, et les statuts « en service » périmés du flux sont ignorés.
- **Horaires non publiés** (Parc Astérix, Mirabilandia, Walibi Holland au 09/11) : un bandeau indique que les horaires habituels sont supposés et renvoie au site officiel.
- **Overpass surchargé** (erreur 502 constatée) : un téléchargement OpenStreetMap échoué est retenté au rafraîchissement suivant au lieu d'être abandonné pour la session.

## Version de test (0.10.0)

- **Futuroscope** : l'Aquascope (parc aquatique, billet séparé) est écarté du flux ; les attractions prennent le nom français OpenStreetMap quand elles y sont cartographiées au même endroit (12 m au plus), sinon elles gardent le nom du flux, souvent en anglais.
- **Mode estimé** (Puy du Fou, Parc Spirou, flux en panne) : attentes selon une journée type (calmes à l'ouverture, au plus haut l'après-midi) au lieu de 15 min fixes.
- **Aide et avis** : mode d'emploi, avis des testeurs sans serveur ni formulaire tiers, et **« Effacer toutes mes données »** (droit à l'effacement) avec confirmation.
- **Confidentialité** : aucun compte ni collecte ; la page « Aide et avis » dit quels services le téléphone interroge et ce qu'ils voient.

## Plans servis par le site (0.11.0)

Le serveur public Overpass est souvent saturé (« at capacity », plus de 40 s constatés le 05/12/2026). Les données OpenStreetMap de chaque parc sont donc téléchargées une fois par mois par GitHub, contrôlées (structure, taille, attribution, réponse partielle refusée si elle perd plus de la moitié des allées) puis publiées avec le site. Le téléphone les lit sur le site lui-même : plus rapide, sans service tiers pendant la visite, et Overpass ne sert plus qu'en secours. Un parc dont le téléchargement échoue garde sa copie du mois précédent.

## Historique des attentes et coupe-file (0.29.0)

- **Relevés** : ParcPilote relève lui-même les attentes publiées (ThemeParks.wiki autorise d'enregistrer son propre historique depuis le flux en direct pour alimenter un produit, et d'en publier des statistiques dont on ne peut pas extraire le flux). Son API d'historique, qui demande une clé, n'est pas utilisée.
- **Limites** : il faut 4 à 6 semaines de relevés pour des creux fiables ; un parc fermé l'hiver n'a pas de relevés avant sa réouverture ; trois types de jour seulement (semaine, samedi, dimanche), sans distinguer vacances scolaires ni événements.
- **Avis récents** : un simple lien de recherche (Google, dernier mois) ouvert par le visiteur ; seul le texte de la recherche (nom de l'attraction et du parc) part vers Google à ce moment-là. Rien n'est copié des forums.
- **Crédit** : « Powered by ThemeParks.wiki » affiché avec un lien partout où des attentes en direct apparaissent (conditions d'utilisation).

## Retours du banc d'essai (0.22.0)

| Constat du banc d'essai | Réponse |
| --- | --- |
| La structure du parc retéléchargée toutes les 5 min | Destinations, liste des attractions et horaires gardés en mémoire pour la journée ; seules les attentes sont rafraîchies. |
| Puy du Fou : labyrinthe, carillon… classés spectacles, 5 h sans rien à faire | Ma liste → **« Visite libre, sans séance »** : le lieu se planifie comme une attraction (durée de visite, attente estimée et corrigeable). |
| L'appli ne connaît pas l'heure de départ du groupe | Groupe → **« Heure de départ du parc »** : le plan s'arrête avant. |
| Marge avant un spectacle imposée ; spectacle écarté dès la marge dépassée | Groupe → **« Avant un spectacle »** : « Bien placés » (conseil du parc) ou « Juste à l'heure » (10 min). Si la marge ne tient plus, le spectacle reste au plan tant qu'on y arrive avant le début (« places moins bonnes »). |
| Séances qui se chevauchent écartées sans explication | L'alerte dit avec quoi la séance entre en conflit, et propose **« Garder … à la place »**. |
| Escapade : point de rendez-vous périmé, une seule attraction | Le point de rendez-vous suit le plan (alerte « Prévenez-les ») ; **« Ils enchaînent »** jusqu'à 4 attractions ; un rendez-vous avant leur retour est refusé avec l'explication. |
| Temps mort avant un spectacle du soir | Le temps libre est proposé dès qu'un spectacle ou une table vient en premier, même s'il reste des attractions pour après. |
| Avant l'ouverture, 15 min annoncées partout | Attente estimée selon la journée type de l'attraction (Disneyland Paris) ou son intensité. |
| Pic d'attente inhabituel | Sur le billet : « Attente inhabituelle : 90 min au lieu d'environ 40 » à côté de « Plus tard » (Disneyland Paris). |
| Ni bancs, ni boutiques | Bancs, abris et boutiques de souvenirs lus dans OpenStreetMap (copie mensuelle du site à partir de janvier ; les anciennes versions de l'appli les ignorent). |

## Banc d'essai (0.21.0)

Tester l'application sans visiteurs ni parc ouvert : `npm run sim` joue des journées complètes en accéléré contre le **vrai code** (adaptateur de flux, catalogue, planificateur, store), et écrit un rapport QA par journée dans `sim/rapports/`.

- **Parc synthétique** (`sim/feed.ts`) : Disneyland Paris servi comme le flux ThemeParks.wiki (affluence réglable, courbe de la journée, Single Rider, Premier Access, séances), avec les plans OpenStreetMap du site ; pannes, pics d'attente et séances annulées injectés à l'heure voulue. Attente réelle = attente affichée ±20 %. Le Puy du Fou tourne en mode estimé avec un programme fictif importé.
- **Personas** (`sim/scenarios.ts`) : composition, rythme réel de marche (plus lent ou plus rapide que le rythme déclaré), durée réelle des repas, marge voulue avant un spectacle, envies, imprévus (besoin pressant, pause, escapade, rendez-vous, météo, boutique…).
- **Déroulé** (`sim/engine.ts`) : le groupe suit la prochaine étape de l'appli, marche, fait la vraie file (qui peut tomber en panne pendant qu'il y est), mange, regarde, coche « Fait » ; les imprévus surviennent à leur heure, y compris en pleine file.
- **Contrôles** : invariants qui font échouer la CI (marche plus rapide qu'un adulte pressé en ligne droite, attraction trop grande pour le plus petit, spectacle ou table manqués, rendez-vous raté, pique-nique sans trajet) ; frictions et angles morts relevés dans le rapport sans bloquer.
- Trois journées détaillées : famille de trois générations qui se scinde, ados accros aux sensations, gastronomes et seniors au Puy du Fou.
- **Panorama des parcs (0.24.0)** : la même journée de famille dans les 11 autres parcs (`sim/panorama.ts`). Chaque parc est servi comme par ThemeParks.wiki à partir de **sa propre copie OpenStreetMap** (`sim/parks.ts` : attractions et spectacles nommés à leur vraie place, restaurants ; attentes selon une journée type par genre d'attraction, rien de repris du site des parcs) ; Spirou en mode estimé (séances saisies, attente corrigée). Imprévus : panne d'un incontournable, attente doublée, averse, envie pressante en pleine file. Synthèse comparée dans `sim/rapports/0-panorama.md`.
- Invariants de frugalité : liste des attractions téléchargée une fois par jour, pas de requêtes inutiles répétées.
- **Profils de visite (0.28.0)** : une journée à Disneyland Paris par profil, liste construite par le profil seul (`sim/profiles.ts`) ; invariants : rien de « sensations » pour la tribu, ni montagnes russes ni tours pour la visite accessible.
- **Enfants et cartes d'accès (0.31.2)** (`sim/families.ts`) : trois enfants de 95, 118 et 142 cm et deux escapades (Léa et Tom, puis Tom seul) ; invariants : jamais d'attraction trop grande pour un enfant qui part, ni d'attraction que le plus petit peut faire. Carte de Priorité : la même journée jouée avec et sans la carte (attente réelle avec la carte tirée au hasard, inconnue de l'appli), comparaison dans `sim/rapports/0-cartes.md` ; invariants : pas de Premier Access payant conseillé avec la carte, entrée prioritaire seulement avec la carte, « On y va » ajoute toujours l'attraction proposée.
- 23 journées en environ 20 s, lancées à chaque PR dans le job « Vérifier ».

## Limites connues

- **Plans OpenStreetMap** : lus sur le site (copie mensuelle). Si la copie manque ou a plus de 120 jours, l'application revient à Overpass, souvent saturé : elle patiente 60 s et réessaie après 30 s, 2 min, puis toutes les 5 min. Sans plan, les marches sont estimées à vol d'oiseau, sans toilettes ni points d'eau. La version « fichier unique » n'a pas de copie du site.

- Type et tailles des attractions (0.18.0) : Disneyland Paris a son référentiel ; ailleurs, le type vient du référentiel ParcPilote (écrit par ParcPilote, jamais copié du site d'un parc, sans aucune taille), d'OpenStreetMap ou de la famille. Les tailles viennent du flux pour Parc Astérix, Europa-Park, Gardaland et Nigloland (lues une fois par mois, une requête par attraction) ; Futuroscope, Walibi et PortAventura n'en publient pas. Un chiffre du flux est toujours « à vérifier sur place » ; seul un minimum clairement indiqué écarte une attraction du plan ; un chiffre seul (Europa-Park, Astérix, même sur un carrousel) est montré, jamais appliqué. La durée d'une attraction hors Disneyland Paris reste estimée à 5 min. Les aires de pique-nique viennent d'OpenStreetMap ; celles à plus de 250 m des attractions sont supposées hors du parc (retour compté). Vérifiez le règlement du parc.
- Puy du Fou et Parc Spirou : aucune source publique de temps d'attente ni de programme, et pas d'autorisation de reprise du programme du Puy du Fou ; l'import repose sur le texte que le visiteur copie lui-même. Tout ce qui est estimé est indiqué comme tel.
- Import du programme : la reconnaissance du texte d'une photo dépend du téléphone ; l'analyse tolère une faute de lecture par mot mais peut se tromper sur un programme très mis en page, d'où l'aperçu à vérifier. Une fermeture importée compte 30 min, comme un signalement.
- Tailles minimales, durées, positions et options de file du référentiel sont **indicatives** ; l'API remplace positions, statuts et files en mode direct.
- Les prix Premier Access de l'API sont lus en centimes ; le créneau acheté est supposé durer 60 min.
- Les attractions ouvertes pendant les Heures de Magie en Plus sont celles que le flux officiel indique ouvertes ; la démo simule Fantasyland et Discoveryland.
- La qualité des trajets dépend de la cartographie OpenStreetMap des parcs ; une incohérence (trajet plus de 4 fois la ligne droite) est ignorée au profit de l'estimation.
- Carte Facilité : règles reprises du fonctionnement constaté (heure de retour = attente du moment, une inscription à la fois, 5 personnes au plus). L'inscription se fait à l'attraction ; l'attente résiduelle à l'entrée Premier Access est estimée à 5 min. Le créneau est supposé valable jusqu'à la fermeture.
- Groupe scindé : les enfants sont supposés accompagner le titulaire de la carte ; les tailles minimales s'appliquent à tout le groupe, sauf pour l'escapade des grands, décidée et suivie à la main (le plan du groupe ne s'arrête pas pour eux).
- Escapade des grands : l'âge minimum pour faire une attraction sans adulte dépend du parc ; l'application le rappelle sans le vérifier.
- Plan prévisionnel : attentes typiques selon l'heure (et l'intensité de l'attraction quand la liste la connaît, à Disneyland Paris), pas une prévision de fréquentation du jour ; séances de spectacles inconnues avant le jour même, sauf pour Disneyland Paris (journée type de la démo).
- Rappels seulement application ouverte ou en arrière-plan : une application fermée ne peut être prévenue que par un serveur d'envoi (push), écarté par choix de sécurité et de frugalité. Pas de partage communautaire des signalements : phase 2 avec la collecte d'historique.
- Groupes : pas de suivi en direct (il faudrait un serveur) ; un message « où on est » vieillit, son âge est affiché. Un seul rendez-vous à la fois.
- Lien de liste : il transmet le parc et les attractions choisies, pas les attractions ajoutées à la main, ni le groupe, ni les repas, ni la journée en cours.

Application indépendante, non affiliée aux parcs proposés.
