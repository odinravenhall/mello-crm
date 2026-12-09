# Moby → Mello : écarts relevés le 08/12/2026

Relevé fait en lecture seule sur mobycrm.io/app (compte de l'agence), écran par écran, comparé au code de Mello.
On garde la DA Moby (noir, indigo, Poppins) ; le nom et le logo restent ceux de Mello.

Volontairement laissés de côté :
- **Wallet** : paiements par carte via Moby et virements. Mello n'a pas de lien de paiement.
- **Affiliation** : programme de parrainage de Moby.
- **Bandeau « Solde bas / Recharger »** : solde Moby.

## Avancement (08/12/2026, en ligne)
- FAIT : Partout (barre des modèles, menu, Réglages perso, bulle équipe, écran Bonjour), Médias, Audio IA, Scripts (accueil vide, dossiers avec stats, cartes), Listes (encart, Nouvelle liste auto/à la main avec couleur, filtre modèle, paliers d'achat en lecture), Envoi groupé (étapes 1/2/3, cartes destinataires, modèle de la barre du haut).
- FAIT (Conversations) : modèle de la barre du haut + « Toutes », archives, épingler, marquer non lu, archiver, renommer le fan, « Vu le … », badge NOUVEAU (48 h), répondre / ❤️ / supprimer sur un message, emojis avec favoris, fiche du fan (score + palier suivant, onglets Fiche / Modèle / Stats, Infos Telegram, Argent, Sa vie, Notes, En bref).
- FAIT (Dashboard, Revenus) : filtres Moby (modèle, Aujourd'hui/Hier/7 j/30 j/Ce mois/Tout/Dates), encart total + 4 chiffres, Évolution des gains (Heure/Jour/Mois, barres ou courbe), Classement, Dernières ventes, Nouvelles conversations vs période d'avant ; Revenus : revenu consolidé + tendance, Comparer, bloc Mello (8 cases), bloc OnlyChat (vide tant qu'OnlyChat n'est pas relié), Audio IA, Évolution par modèle, Team Performance.
- FAIT (Comptes, Équipe) : Comptes = pastilles rondes des modèles + Fusionner, encart de la modèle (fans, non lus, envois en 1 h, en équipe, tableau du numéro), 12 cases illustrées (Vente, Bot PPV, OnlyChat, Équipe, Scripts OnlyChat, Fiche, Comptes Telegram, Cadeaux, Canal, Partage (bientôt), Ses revenus, Limites) ; Équipe = cartes par membre, filtres Tous/Actifs/Désactivés + rôle/créatrices/tags, désactiver/réactiver un membre (non essayé), « Accès de X ».
- FAIT (Messages envoyés, Ventes, Présence) : Messages envoyés = 4 chiffres en haut (messages, réponse moyenne, PPV envoyés, conversion), filtres en une ligne (recherche, chatteur, modèle, Aujourd'hui/7j/30j/Tout/dates, « Inclure les supprimés »), tableau Expéditeur / Créatrice / message du fan + réponse / Envoyé / Temps de réponse coloré / Prix / Acheté / Statut / Destinataire, pages de 50 (pas de bouton supprimer) ; Ventes = cadre de filtres Moby (chatteur, modèle, tags, Aujourd'hui/Hier/Cette semaine/Ce mois/Personnalisée, Réinitialiser), onglets Ventes (détail) / Résumé chatteur (présence actif/idle, réactivité, proposé, vendu, conversion), loupe « contexte » de la vente, export CSV ; Présence = chatteur obligatoire, encart premier/dernier message, 4 grands chiffres, Contenu proposé, Présence & rythme, Activité par minute avec pauses. Pourboires : pas relevés (« — »).
- FAIT (Agence, API, Mots-clés) : Agence = grand titre au nom de l'agence (crayon pour renommer, « Mon agence » par défaut), heure + fuseau en pastille, Rythme d'envoi avec gros chiffre et curseur à crans (5 à 60), « Au-delà » en deux cartes, Filigrane avec grand aperçu + fenêtre « Régler le filigrane » ; API = onglets Clés / Documentation, adresse + clé d'essai (jamais enregistrée), Nouvelle clé à gauche (modèles lisibles, « Autoriser les actions »), Tes clés, webhook des ventes en fenêtre, documentation avec « Bien démarrer » en 3 étapes, cartes par route, fiche détaillée (paramètres, réponse, curl / JavaScript / Python, Essayer pour les lectures), guides ; nouvelles routes /api/v1/ping, /daily, /chatters, /shifts ; Mots-clés = deux grandes cartes Interdits (rouge) / Alertes (orange), Discord et alertes reçues dans l'onglet Alertes.
- FAIT (08/12) : Appels auto façon Moby — séquences par modèle de la barre du haut, onglets Toutes/Actives/En pause, 6 déclencheurs (le fan écrit, mot précis, vu sans réponse, pas lu, PPV pas payé, a rejoint la chaîne), délai d'appel, sonnerie 5–40 s, un message par résultat (manqué, refusé, décroché, impossible) avec délai d'envoi, aperçu « En vrai », colonne Aujourd'hui + Activité. Aucun vrai appel testé ; « refusé / décroché » se lisent sur ce que Telegram renvoie, pas vérifié sur un vrai téléphone.
- FAIT (08/12, Conversations) : traduction comme Moby (par message, tout le fil depuis l'en-tête, et « écris en français, ça part dans la langue du fan » avec aperçu, Alt+T) via le service gratuit de Google, sans clé ; GIF (tendances du bot @gif de Telegram + GIF enregistrés du compte, un clic envoie ; envoi pas encore essayé) ; Multi Chat (onglets gardés en haut du fil, conversation ouverte à droite, « La ramener ici »).
- FAIT (08/12, suite) : pourboires en étoiles (dans la conversation, bouton « Pourboire » : 50/100/250/500/1000 ⭐ ou montant libre → lien de paiement Telegram créé par le bot PPV de la modèle et envoyé par son compte ; les liens payés et les cadeaux Telegram reçus comptent dans « CA pourboires » de Ventes et dans la dépense du fan ; aucun vrai paiement essayé) ; éditeur de script plein écran avec étapes Message / Média / PPV et aperçu « ce que le fan verra » ; Fusionner des créatrices (une créatrice = plusieurs comptes Telegram : un onglet en haut avec ses comptes à côté, une inbox commune, séparables) ; Tracking → Réglages (compte de suivi, alertes Telegram par bot : vente via un lien, canal en panne, bouton Tester ; CRM automatique/coupé) ; paliers d'achat modifiables dans Listes (nom, emoji, seuil), repris par l'inbox, la fiche du fan et l'envoi groupé.
- RESTE : dans Conversations, « Résumer » et remplissage de la fiche par l'IA (il faut une clé d'IA) ; Partage (pas voulu pour l'instant) ; Planification (plus tard).

## Partout
1. **Barre du haut** : un onglet par modèle (photo, pastille « en ligne »), la modèle choisie sert aux écrans Scripts, Médias, Audio IA, Envoi groupé, Appels auto. Elle comprend aussi un bouton « Choisir les modèles affichées », un bouton plein écran et l'icône Discord.
2. **Menu** : logo + nom et « réduire le menu » ; groupes à case dégradée avec « − » pour replier ; en bas, « Réglages » et la déconnexion.
3. **Réglages perso (fenêtre)** :
   - Toi (nom, e-mail).
   - Comptes.
   - Apparence : Clair / Graphite / Nuit, plus 9 teintes avec un aperçu.
   - Notifications : sur cet appareil, son, et alertes affichées (Ventes, Cadeaux, Pourboires, PPV non ouverts, Fans en ligne, Messages de l'admin, Posts du canal, Mots-clés des fans) avec « Tout réactiver ».
4. **Bulle « Messagerie de l'équipe »** en bas à droite.
5. **Écran de chargement** « Bonjour, Prénom. Ton inbox se prépare » avec Conversations / Équipe / Ventes cochés.

## Conversations
- L'écran est en plein écran, sans menu, avec un bouton « Menu » en haut à gauche et les onglets des modèles.
- **Liste**
  - Boutons : trier et filtrer, voir les archives, paiements.
  - Choix « Toutes ».
  - Recherche « Rechercher un fan… » et tri.
  - Onglets : Tous / Non lus N / À répondre N / Assignés.
  - Ligne d'un fan : badge « NOUVEAU » + montant dépensé, compteur de non lus.
- **En-tête du fil**
  - Renommer le fan.
  - Épingler en haut.
  - Garder l'onglet dans le Multi Chat.
  - Marquer comme non lu.
  - Archiver.
  - Traduire les messages du fan.
  - Ouvrir à droite en Multi Chat.
  - Afficher ou masquer la fiche.
  - Sous le nom : « Vu le … à … ».
- **Message** : traduire, répondre, réagir ❤️, supprimer.
- **Barre de saisie**
  - Emojis, emojis favoris.
  - Bouton Scripts à droite.
  - Joindre depuis le Vault, joindre un fichier, GIF.
  - Vocal IA, média payant ⭐.
  - Traduction (Alt+T), Envoyer.
- **Fiche du fan**
  - Haut : avatar avec « M'assigner ce fan », nom modifiable, Ventes chatting / Ventes OnlyChat.
  - Carte « score » (palier + top %, dernier achat).
  - Onglets Fiche / Modèle / Stats.
  - Fiche :
    - Ajouter à une liste.
    - OnlyChat (IA on/off, ventes, scripts envoyés).
    - Source (Tracking).
    - Infos Telegram (listes, pays, inscription, premium, bio).
    - Argent (total dépensé, jour de paie, salaire, métier).
    - Sa vie (prénom, âge, ville, loisirs, sport).
    - Notes + « Résumer ».
    - « L'IA lit toute la conversation et remplit la fiche du fan ».
  - Stats : médias payants (en attente / payés), « Copier en brouillon », « En bref » (fan depuis, messages…).

## Scripts
- **Page d'accueil vide** : « Bienvenue dans Scripts » en 3 étapes, avec « Créer un Script » et « Importer depuis OnlyChat ».
- **Liste**
  - En-tête : « N scripts · … », « Importer OnlyChat », « Nouveau Script ».
  - Colonne DOSSIERS avec recherche ; chaque dossier montre le nombre de scripts, envois, % conversion, $ et ⭐.
  - Cartes en grille : nom, dossier, interrupteur « Séquence », 3 premières étapes, « +N étapes », N étapes, badge PPV, « Utilisé Nx ».
- **Éditeur plein écran**
  - En haut : nom, catégorie, interrupteur Séquence, « Créer le script ».
  - Étapes « + Message / + Média / + PPV ⭐ ».
  - Colonne « Aperçu — ce que le fan verra ».

## Médias
- Colonne Catégories (« N dossiers », +), « All media » et dossiers avec leur nombre.
- En-tête « N médias · … », bouton « Upload media ».
- Filtres All / Photo / Video / Audio, « Select all », recherche par titre.
- Grille : prix ⭐ en haut à gauche, titre « DOSSIER — n » en bas.

## Audio IA
- « Cloner une voix ».
- Grand bloc VOIX :
  - choix de la voix ;
  - texte (0 / 2000) ;
  - Qualité haute, Réglages, Presets, Ton ;
  - « Générer le vocal » ;
  - à droite, « Ton vocal apparaîtra ici ».
- Voix clonées (nom, CHATTING, Prête · date, écouter).
- Vocaux générés (10 derniers).

## Listes
- Filtre par modèle en haut à droite : Toutes / chaque modèle.
- Grand encart « Range tes fans sans y penser » :
  - modèles Payeurs (dès 5 $), Gros payeurs (dès 100 $), Favoris (à la main) ;
  - « Créer une liste vide » ;
  - cartes des listes en pile à droite.
- **Fenêtre Nouvelle liste**
  - Nom et couleur (8 couleurs), modèle.
  - Automatique / À la main.
  - Source : Ventes CRM / OnlyChat / Les deux.
  - Montant « À partir de / Jusqu'à » et phrase de résumé.
- **Paliers d'achat** : 4 paliers (Acheteur 10 $, VIP 100 $, Baleine 250 $, Légende 650 $).
  - Chaque palier a une icône, un montant de départ, une couleur et « Remplace la photo ».
  - Aperçu dans l'inbox.
  - Seul un admin peut les modifier.

## Envoi groupé
- Étapes 1 Destinataires / 2 Message / 3 Envoi.
- Cartes : Listes, Acheteurs, En ligne, Nouveaux abonnés.
- Liste des listes avec AUTO.
- Quand : Immédiatement ou date ; options avancées.
- Récap à droite ; Campagnes en temps réel.

## Appels auto
- Onglets Toutes / Actives / En pause, « Nouvelle séquence ».
- Déclencheurs : le fan écrit, un mot précis, vu sans réponse, remis pas lu, rejoint le canal, PPV pas payé.
- Bloc « Aujourd'hui » (manqué, refusé, décroché, impossible) et Activité.

## Messages envoyés
- KPI en haut à droite : Messages, Réponse moy., PPV affichés, Conversion page.
- Filtres : recherche, expéditeurs, modèles, Aujourd'hui / 7j / 30j / Tout / dates, « Inclure les supprimés ».
- Tableau :
  - colonnes Expéditeur, Message (avec le message du fan au-dessus), Envoyé, Temps de réponse (coloré), Prix, Acheté, Statut, Destinataire, Actions ;
  - pagination.

## Dashboard
- Total des gains avec la part OnlyChat (interrupteur OnlyChat).
- Médias achetés / envoyés, panier moyen, taux de conversion, golden ratio.
- Évolution des gains (heure / jour / mois, barres ou courbe).
- Classement.
- Dernières ventes en direct.
- Nouvelles conversations par modèle.

## Revenus
- Revenu consolidé (Moby + OnlyChat) et tendance, « Comparer ».
- Bloc principal : conversion, golden ratio, médias vendus, nouvelles convos, messages envoyés dont vocaux IA, médias envoyés, panier moyen, meilleur chatteur.
- Bloc OnlyChat IA : solde, déblocage, CA, CA IA, nouvelles / payantes, panier, ventes IA, meilleur script.
- Audio IA : générations et vocaux envoyés.
- **Étoiles ou lien** : seulement les étoiles pour Mello.
- Évolution des revenus par modèle, nouvelles conversations, Team Performance (messages, PPV envoyés, vendus, conversion, golden ratio, audio, revenu).

## Présence / Ventes Chatting
- Présence : tags, chatteur obligatoire, période.
- Ventes : chatteur, modèle, tags, période, « Ventes (détail) / Résumé chatteur », export CSV, KPI ventes / CA médias privés / CA pourboires / CA total, tableau avec contexte.

## Comptes
- Pastilles des modèles en haut, « Fusionner ».
- Fiche de la modèle : chiffres (fans, non lus, envois en 1 h, en équipe), tableau Numéro / Téléphone / Premium / Envois en 1 h.
- Cartes :
  - Vente des médias payants, Bot PPV, OnlyChat, Équipe, Scripts OnlyChat, Fiche modèle ;
  - Comptes Telegram, Cadeaux Telegram ;
  - **Canal Telegram** (montrer ses posts aux chatteurs) ;
  - **Partage** (ouvrir à une agence partenaire) ;
  - **Ses revenus** (lui montrer avec mot de passe) ;
  - **Limites Telegram**.

## Équipe / Agence / API / Mots-clés
- **Équipe** :
  - recherche ; Tous / Actifs / Désactivés ; filtres rôles, créatrices, tags ;
  - cartes membre (rôle, accès, tag, modèles, « Gérer les accès ») ;
  - « Ajouter un membre ».
- **Agence** :
  - grand titre au nom de l'agence (modifiable), heure et fuseau ;
  - Rythme d'envoi avec curseur 10 à 60 fans par minute ;
  - Filigrane avec aperçu.
- **API** :
  - onglets Clés / Documentation, adresse de l'API, clé d'essai ;
  - Nouvelle clé (nom, modèles, actions) ;
  - liste des clés avec webhook des ventes.
- **Mots-clés** : deux grandes cartes, Interdits (rouge) et Alertes (orange).

## Tracking
- Réglages : ils manquent dans le menu de Mello.
