# Audit Moby → Mello (08/12/2026), page par page, survols et animations

Relevé en lecture seule sur mobycrm.io (rien envoyé, rien créé, aucun retrait sur Wallet).

## À faire, par ordre d'effet
1. ✅ (08/12, ui/motion.css) **Mouvement partout** : faisceau du menu qui glisse, cartes qui arrivent en cascade, panneaux qui glissent de la droite, fenêtres qui apparaissent, notifications qui glissent, points « en direct » qui pulsent, survols qui soulèvent les cartes et allument la flèche.
2. ✅ (08/12) **Menu** : rubriques ouvertes avec « − », trait lumineux sur la page active.
3. ✅ **Conversations** (08/12, en ligne) : onglet Non lus, Trier et filtrer (ordre, payants, en ligne), filtre modèle, journal des Paiements, colonnes à largeur réglable, 3 colonnes même sans conversation ouverte.
4. ✅ **Listes** (08/12, en ligne) : tuiles par modèle (actions au survol), paliers modifiables en ligne avec couleurs et « Remplace la photo ».
5. ✅ **Scripts** (08/12, en ligne ; pas de « Importer depuis OnlyChat » ni 10 médias par étape) : éditeur dans la zone de contenu (menu visible), Catégorie, Séquence, note interne par étape, glisser pour réordonner, fenêtre maison « Fermer sans enregistrer ? », accueil en une carte.
6. ✅ **Stats** (08/12, en ligne ; filtre modèle déjà là, visible dès 2 modèles) : filtre modèle + périodes Moby (Dashboard, Revenus), date dans l'infobulle et bande au survol, Recent Sales « Live », bloc « PPV ou pourboires » ; Ventes : « Changer le chatteur de cette vente ».
7. ✅ **Wallet en étoiles** : fait le 08/12 (Statistiques → Wallet) — carte holographique qui s’incline, solde / en attente 21 j / retiré / remboursé par bot PPV, mouvements filtrables avec date « retirable le … » et chatteur ; lecture seule, aucun bouton de retrait (retrait sur Fragment depuis Telegram).
8. ✅ **Tracking** (fait le 08/12 : cases avec courbe qui se dessine + « vs hier », barre via un lien / sans lien, « + Nouveau lien », Toutes les étoiles des bots, iPhone sur Liens, Aujourd’hui, Filtres, anneau de conversion, icône de plateforme, bulle du message, panneau latéral des modèles, badge Excellent / Correct / À travailler, tableau dépliable par canal ; pas testé avec un vrai canal suivi ni de vrais liens) : courbes + « vs hier » dans les cases, « Toutes les étoiles des bots », iPhone dessiné sur Liens, Filtres, lignes dépliables, panneau latéral des modèles, badge « Excellent » et dépliage dans Valeur abonné.
9. ✅ **Planification** (fait le 08/12 : titres avec (?) et une ligne, états vides icône + bouton, onglets à icônes, 7 grandes cases de jours, bandeau 1/5 avec anneau, pastille orange publication auto, Réglages en onglets Comptes / Rythme / Avancé avec la frise des moments) : icône (i), états vides avec icône + bouton, onglets à icônes, grandes cases de jours, Réglages en onglets Comptes / Rythme / Avancé.
10. ✅ Petits (fait le 08/12 : mosaïque en diagonale par défaut du filigrane, filtres d’Équipe sur une ligne, menu « … » avec icônes, Masquer la modèle, Resynchroniser, Retirer du CRM) : filigrane répété en diagonale, filtre tags sur une ligne dans Équipe, menu « … » de la modèle (Masquer, Resynchroniser, Changer d'IP).

## Partout (habillage)
- Menu : « faisceau » = trait lumineux bleu de 3 px à gauche de l'entrée active, avec lueur radiale ; il **glisse** d'une entrée à l'autre (top .34s cubic-bezier(.2,.8,.2,1)). Fil vertical fin (border/.16) sur toute la hauteur, ligne « horizon » dégradée sous le logo. Mello : rien de tout ça.
- Menu : rubriques ouvertes par défaut avec « − » et sous-pages visibles ; survol = texte qui s'éclaire. Mello : rubriques fermées « + ».
- Barre du haut : bouton Discord bleu (survol : monte d'1 px + ombre bleue), bulle « Messagerie de l'équipe » (survol scale 1.05), « Vue globale » en bas à droite.
- Animations Moby absentes de Mello (0 sur 30) : tuile-in (cartes qui montent en cascade, .5s), feuille-in (panneau qui glisse de la droite), sheet-in (fenêtres), animate-pop-in / fade-in (menus), mots-pop, toast-in / toast-out (notifications qui glissent de la droite et se replient), typing-dot / typing-bulle (« écrit… » avec 3 points), presence-glow (halo qui respire autour d'un chatteur en ligne), respire / admin-pulse (point vert qui pulse), appel-sonne (anneau vert qui sonne), mass-takeoff / mass-pulse (avion qui décolle pendant un envoi groupé), hub-* (graphes qui se dessinent, barres qui poussent), welcome-in / welcome-bar, moby-eclat (reflet qui passe sur une carte), wallet-holo (carte bancaire holographique qui tourne), animate-ping (point « en direct »).
- Survols génériques Moby : cartes qui montent (-translate-y-0.5 à -1) + ombre + anneau couleur marque ; boutons principaux qui foncent ; petites icônes scale 1.1 ; lignes de tableau fond bleu très léger ; liens « → » soulignés.

## Dashboard
- Moby : filtre « Toutes les modèles » à côté des périodes ; périodes Aujourd'hui / Hier / Cette semaine / Ce mois / Tout / Dates. Mello : pas de filtre modèle ici, périodes 7 jours / 30 jours.
- Graphique : au survol Moby met une **bande claire derrière la colonne** et l'infobulle donne la date complète « MAR. 8 DÉC. · 10 H – 11 H ». Mello : infobulle sans date, pas de bande.
- Axe X Moby « 0 h, 3 h … » lisible ; Mello petits libellés.
- Dernières ventes : icône du mode (lien / étoile) devant le montant vert. Mello : pareil en étoiles, ok.

## Conversations
- Inbox, en-tête : 3 icônes Réglages (mes réglages perso) · Voir les archives · **Paiements** (fenêtre « Journal des paiements » : recherche d'un fan, tri « Plus récent d'abord », achats + cadeaux + pourboires). Mello : seulement archives.
- Filtre modèle « Toutes ▾ » dans l'en-tête de l'inbox. Mello : non (barre du haut seulement).
- Onglets **Tous / Non lus N / À répondre N / Assignés**. Mello : pas « Non lus ».
- Bouton **Trier et filtrer** (à droite de la recherche) : Ordre Récents / Anciens / Par rang ; interrupteurs « Payants uniquement » (ont déjà acheté) et « En ligne uniquement ». Mello : absent.
- Ligne de fan : photo, point vert en ligne, pastille violette du nombre de non lus, « NOUVEAU » + « $0 » dépensé. Survol : fond plus clair.
- Colonnes redimensionnables (poignée « Glisser pour élargir », survol bleu). Mello : non.
- Sans conversation ouverte : 3 colonnes gardées, au centre « Sélectionnez une conversation » + point vert « Vos conversations restent synchronisées », à droite « Aucun profil ouvert ». Mello : 2 colonnes, « Choisis une conversation / Voir qui attend ».
- Fil : survol d'un message → Répondre / ❤️ / Supprimer à côté de la bulle (Mello ok). Barre de raccourcis au-dessus de la saisie : emojis, favoris, 👀, ❌ (réactions rapides). Icônes de saisie : Vault, fichier, GIF, Vocal IA, PPV, Traduction ; survol = fond bleu.
- Fiche du fan : photo avec « + » vert, « $0.00 Ventes chatting », carte palier « Unranked · Jamais payé » en pointillés avec chevron, onglets Fiche / Modèle / Stats, « Ajouter à une liste », Source (tracking), Infos Telegram, Argent, Sa vie, Notes + Résumer. Mello : déjà fait.

## Scripts
- Accueil vide : **une seule carte centrée** (icône, titre, 3 mini-étapes avec icônes, boutons « Créer un Script » + « Importer depuis OnlyChat »). Mello : 3 grandes cartes numérotées.
- Éditeur : **reste dans la zone de contenu, le menu de gauche reste visible** (pas plein écran par-dessus). En-tête : nom, « N étapes · PPV ⭐ », **Catégorie** (champ texte), interrupteur orange **« Séquence »** (les étapes s'enchaînent et le CRM propose la suivante), « ● Modifications non enregistrées », Créer le script, X.
- Fermer avec des modifs → fenêtre maison « Fermer sans enregistrer ? » (Annuler / bouton rouge), pas le confirm du navigateur. Mello : confirm du navigateur.
- Carte d'étape : numéro + type, poignée pour glisser, copier / supprimer au survol, « Ajouter une note interne » sous chaque étape. Carte PPV bordée orange : légende, Importer / Vault, « jusqu'à 10 médias », prix 100/250/500/1000 ⭐ + Autre, « Conseillé / min ». Boutons « + Message / + Média / + PPV ⭐ » sous la dernière étape. Encart « Variables disponibles : {{first_name}}, {{username}} ».
- Aperçu à droite « Étape 1, Étape 2 ⭐ » avec « Étape vide — ajoute du contenu ».

## Médias
- Colonne Catégories à gauche (+ dossier, « All media »), filtres All / Photo / Vidéo / Audio, « Select all », recherche « par titre ou par note », bouton « Upload media », vide : icône + « Uploader des médias ».

## Listes
- Filtre modèles en pilules (Toutes / Kélia / Lilou / Maddy) + bouton « + Nouvelle liste ». Mello : non.
- Listes rangées **par modèle** (petit avatar + nom), tuiles en 3 colonnes : liseré de couleur en haut, point + nom, règle (« À partir de 5 $ au total » / « Ajout à la main »), gros nombre « 126 fans », chevron. **Survol : icônes actualiser / modifier / supprimer** en haut à droite. Modèle sans liste : cadre pointillé « + Première liste pour Maddy ». Mello : colonne de listes + tableau à droite (autre mise en page).
- Encart d'accueil avec illustration : 3 cartes de liste empilées et inclinées (Gros payeurs 12, Payeurs 48, Favoris 7, avatars).
- Paliers d'achat **modifiables en ligne** (pas de fenêtre) : icône, nom coloré, « Dès [10] à 100 $ », **8 pastilles de couleur**, interrupteur **« Remplace la photo »** (l'emoji du palier remplace la photo du fan dans l'inbox). Aperçu : photo remplacée par l'emoji, palier en MAJUSCULES colorées + montant. Mello : fenêtre, pas de couleur ni « Remplace la photo ».

## Messages envoyés
- Très proche. Moby : tableau pleine largeur, filtres avec petites icônes dans les menus (expéditeurs, modèles), colonne Actions avec **Ouvrir la conversation + Supprimer** (survol rouge), « Page 1 sur 1122 · 56 058 messages ». Mello : ok sauf supprimer (volontaire) et largeur.

## Revenus
- En haut à droite : menu « Toutes les modèles ▾ » au-dessus des périodes (Tout / Aujourd'hui / Hier / Cette semaine / Ce mois-ci / Personnalisé). Mello : pas de filtre modèle, périodes 7 j / 30 j.
- Cases de chiffres : chacune a **sa teinte en dégradé** (vert, bleu, orange, violet, rose) — Mello pareil, ok.
- Bloc « Étoiles ou lien de paiement » : barre de répartition 20 % / 80 % + 2 cartes (montant, ventes, panier, conversion « 1 achat sur 13 envois »). Mello : absent → équivalent possible « PPV ou pourboires ».
- Évolution des revenus : pastilles de légende colorées par modèle (cliquer pour masquer). Mello : une seule pastille.
- Team Performance : e-mail sous le nom, revenu avec petite barre, badge « 15 members ». Mello : pas d'e-mail (on n'en a pas), ok.
- **Recent Sales** en bas : badge « ● Live », ligne = icône du mode, fan, « Lien de paiement · 8 € » / « PPV Unlock 500 ⭐ », pastille modèle avec photo, « by Chatteur », montant vert, date. Survol : bordure claire. Mello : absent.

## Wallet (regardé sans rien cliquer)
- Carte bancaire **holographique** (reflet qui tourne en boucle, puce dorée, halo bleu dessous) : « MOBY WALLET · nom agence », Disponible 314,50 €, En attente (orange), Déjà retiré, •••• 3415.
- Panneau « Retirer ton argent » (icône portefeuille qui respire, bouton blanc).
- Dernières ventes : icône flèche verte, modèle, date · chatteur, pastille orange « 13 déc. » (date où l'argent sera dispo), montant, chevron pour déplier ; « Afficher tout (60) ». Remboursements, Retraits (Virement envoyé).
- Mello : pas de Wallet. Équivalent en étoiles possible : solde d'étoiles de chaque bot PPV (Bot API getMyStarBalance / getStarTransactions), en attente 21 jours avant retrait Fragment, liste des paiements et remboursements.

## Présence
- Après choix du chatteur, un 2e filtre « Créatrice » apparaît. Graphique « Activité par minute » : infobulle (heure, par minute, tendance), pauses en bandes orange, **barre du bas pour zoomer**, « Pic 5 msg/minute », « 18 pauses », « Plus longue 13 h 34 », « Masquer les pauses ». Mello : déjà fait.

## Ventes Chatting
- Pastille du chatteur avec icône ⇆ : **« Changer le chatteur de cette vente »** (survol bordure bleue). Mello : absent.
- Contexte de la vente : fenêtre avec bulles « Fan / Chatteur + heure », « Charger précédents / suivants », « Ouvrir la conversation ». Mello : ok.
- Type en pastilles colorées (Lien gris, Média privé violet, Cadeau rouge), montant + étoiles en orange. Mello : vérifier les couleurs.

## Comptes
- Pastilles des modèles : anneau bleu sur celle choisie, point vert, sous-titre (« 2 779 fans », « Partagée » en bleu). Mello : ok.
- Menu « … » de la modèle : Renommer, Masquer la modèle, Resynchroniser, Changer d'IP, Retirer du CRM (rouge). Mello : à vérifier.
- Cases : au survol la case monte légèrement + ombre + anneau bleu, et **la flèche ronde en bas à droite devient bleue pleine**. Les cases arrivent en cascade (tuile-in). Cadeaux = paquet cadeau 3D avec étincelles ; OnlyChat = bulle « tu fais quoi ce soir ? » + 3 points qui tapent. Mello : mêmes cases, pas d'arrivée en cascade ni de flèche qui s'allume.

## Équipe
- Carte membre : au survol, crayon « Renommer » + menu « … » apparaissent ; pastilles des créatrices avec photos ; « Gérer les accès ». Fenêtre « Modifier X » : Identité & rôle, Créatrices cochées, Permissions détaillées avec **niveaux prédéfinis (Chatteur / Chatteur confirmé / Superviseur / + Nouveau rôle)**. Mello : droits par rôle (son choix), ok.
- Mello : filtre tags passe à la ligne (Moby : tout sur une ligne).

## Agence
- Filigrane : aperçu = **texte « @pseudo · ID » répété en diagonale** sur tout le média. Mello : une seule étiquette en bas à droite.
- Curseur du rythme : piste remplie en bleu avec lueur. Mello : ok quand activé.

## Tracking — Vue d'ensemble
- En-tête : périodes Aujourd'hui / Hier / 7 j / 14 j / 30 j / 90 j + « Choisir une période » + bouton **« + Nouveau lien »**. Mello : pas de bouton Nouveau lien ici.
- 4 cases avec **petite courbe (sparkline)** et **évolution « ↗ +471,2 % vs hier »** (vert/rouge) ; case Revenu avec barre de répartition Étoiles / Carte. Mello : pas de courbe ni de « vs hier ».
- Graphique Revenu par heure avec légende par source. Dernières ventes avec icône du mode, « Carte · nom du lien · modèle ».
- « Tes liens » : tableau (lien, nouveaux abonnés, acheteurs, conversion, revenu, par abonné).
- **« Tes canaux »** : une carte par canal : photo, nom ↗, id + membres, « Aujourd'hui 2 −4 arrivées · départs », pastilles Arrivées 31 / Départs 72 (rouge) / Solde −41 / 13 en attente (orange) / Record 9 ; **courbes arrivées (violet) et départs (rouge) sur 7 jours avec infobulle au survol** ; « Liens qui amènent le plus » en barres avec % et nombre, « Voir 16 de plus », « Gérer ↗ ». Mello : vide tant qu'aucun canal n'est suivi, à vérifier une fois un canal suivi.
- **« Toutes les étoiles des bots »** (IA et téléphone compris) : graphique « Revenus Stars » par jour (net, remboursements déduits, survol = détail), menu « Jour par jour », et « Dernières ventes » (fan, modèle, « Sans lien », +4,55 $ / 350 ⭐). Mello : absent.

## Tracking — Modèles
- Liste « Tes modèles » (icône bot, « 134 ventes · 1 canal », pastille verte « ✓ Prête », chevron) + bouton « + Ajouter ». Clic → **panneau qui glisse de la droite** : bot de paiement (@bot, 134 ventes), Dernières ventes ›, Canaux comptés 1 ›, « Relire les ventes maintenant », « Retirer ce bot » (rouge). Mello : liste + « Suivre un canal » + encart « Comment ça marche », pas de panneau latéral.

## Tracking — Liens
- Grand encart : 3 chiffres à gauche (1 165 arrivées · 81 en attente en orange, 253 DM reçus · 15 % des visiteurs écrivent, 91 ventes · 56 % de toutes les ventes) et à droite **un iPhone dessiné avec écran verrouillé** « 1 332 $ rapporté par les liens · 30 j » + notification « Ventes · +$10,38 surtout Welcome Bot – Lilou ». Mello : 4 cases simples.
- Périodes : icône horloge, Aujourd'hui / 7 j / 30 j / 90 j / Dates. Mello : 7 / 30 / 90.
- Onglets Tous 40 / Canal 32 / DM 8, recherche, tri, **bouton « Filtres »** qui ouvre une rangée de 5 menus (Compte, Canal, Plateforme, Compte TikTok, Statut). Mello : pas de Filtres.
- Ligne : icône de la plateforme (X, …), nom + badge DM vert, adresse · modèle · @compte, Clics, Arrivées, **Conv. en petit anneau**, Revenu 30 j, « … », chevron. **Dépliée** : « Ce que voit le fan » (message déjà écrit dans une bulle), Copier le lien, Mettre en pause ; Ventes : Étoiles, Carte, Clics, DM reçus, Ouvertures, Créé le.
- « Créer un lien ▾ » : Vers un canal / Vers le DM (avec explication).

## Tracking — Canaux
- 3 cases (Abonnés, Arrivées sur 7 jours en vert, Demandes en attente en orange) + bouton actualiser + « + Ajouter un canal ». Tableau : photo du canal, nom + crayon (double-clic pour renommer), modèle, Abonnés, 7 jours (+20 vert), En attente (pastille orange), Liens, **Acceptation auto (interrupteur + « Tout de suite ▾ »)**, chevron. Mello : même structure, vide (aucun canal suivi). Acceptation auto restée coupée chez nous (règle).

## Tracking — Valeur abonné
- Périodes « 7 derniers jours / Ce mois-ci / Le mois dernier » + Choisir une période + icône (i). Case « Par nouvel abonné » avec badge **« Excellent · au-dessus de 1,50 $ »**. Case Revenu avec barre Étoiles / Carte. Tableau par modèle **dépliable** : modèle → bot (@, « 21 549 étoiles · 24 ventes par carte ») → canaux, « Non rattaché à un canal ». Mello : pas de badge, pas de dépliage.

## Tracking — Réglages
- Bot de suivi, Alertes Telegram (activer, solde faible, jeton, identifiant, Tester / Enregistrer), CRM « Relier les fans au CRM · Automatique ›», Clés d'API. Mello : fait aujourd'hui, même découpage.

## Planification (toutes les pages)
- Moby : titre + **icône (i) d'aide** à côté, sous-titre d'une ligne. Mello : surtitre « PLANIFICATION » + longs paragraphes d'explication.
- États vides Moby : carte centrée avec **icône ronde, titre, phrase courte et bouton bleu** (« Ajouter une modèle → », « Créer un modèle », « Nouveau message », « Aller aux modèles », « Ajouter un compte »). Mello : texte + lien, pas d'icône ni de bouton plein.
- Onglets avec **icônes** (Messages simples 💬 / Messages promo / Sondages / Séquences ; Message privé / Demandes d'adhésion / Dans le canal). Mello : sans icônes.
- Planning : pastille orange « ● Publication auto coupée » + interrupteur ; bandeau « 0/5 Ajoute ta première modèle » avec anneau de progression + « Ouvrir Modèles → » ; **7 grandes cases de jours** (MAR 8 / À créer en orange, jour choisi plein bleu) ; « Mardi 8 Décembre · Pas encore créé ». Mello : petites pilules de jours.
- Bienvenue : section « Comptes de bienvenue » + « Activité ↗ », ligne « Bot qui repère les arrivées · Pas connecté › ».
- Échanges de pub : onglets Messages / Lancer / Suivi / Liens, sous-onglets Messages / Stories, « + Nouveau message », bouton « Lancer un échange ».
- Réglages : **onglets Comptes / Rythme / Avancé** ; Comptes = 3 lignes avec icône colorée (Compte de publication · Pas connecté, Bot des boutons, Comptes de bienvenue) « Touche un compte pour le régler ». Mello : un seul grand formulaire.

## Non regardé exprès
- Médias de Lisa côté Mello (règle Lisa) et bibliothèque « Lilou » côté Moby.
- Affiliation : propre au commerce de Moby (parrainage d'agences), rien à copier.
