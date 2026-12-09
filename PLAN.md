# Mello CRM — plan

**But** : un CRM Telegram interne qui a les fonctions de Moby, avec la DA et la façon de travailler de Bloom.
Il tourne sur notre VPS (Lyon, 45.145.166.253) à l'adresse **https://mellocrm.fun**.
Il est privé : on se connecte avec Discord, et seuls les membres du serveur Discord Mello, avec un rôle, peuvent entrer.

Les ventes se font **uniquement en étoiles Telegram**. Il n'y a ni lien de paiement (KunfuPay), ni wallet, ni solde agence, ni recharge, ni affiliation.

Moby a été relevé le 07/12/2026 dans ton Chrome, en lecture seule : 20 écrans, les 12 réglages d'un compte (Lilou réglée, Lisa presque vierge), la messagerie, les 40 droits de l'équipe et l'ajout d'un compte (sans aller au bout).

---

## 1. Comment ça marche techniquement

| Morceau | Choix | Pourquoi |
|---|---|---|
| Comptes Telegram des modèles | **TDLib** (la bibliothèque officielle de Telegram, celle que Moby utilise : « TDLib 1.8.45 » dans les appareils actifs) | Connexion par **QR code** ou par **numéro + code + 2FA**. Synchronisation fiable des messages. Un **proxy différent par compte**. |
| Ventes en étoiles | **Un bot par modèle** (créé avec @BotFather), relié au compte de la modèle par **Telegram Business** (le compte doit avoir Premium) | C'est exactement ce que fait le « Bot PPV » de Moby (« Relié en Telegram Business »). Le bot envoie le média **flouté et bloqué**, le fan paie en ⭐ pour le débloquer, et Telegram nous prévient de chaque achat. |
| Site | Next.js, comme Bloom | On reprend tel quel le thème de Bloom v2 (`v2.css`, `violet.css`, `kit.tsx`, le menu, les ambiances Nuit / Aurore / Clair). |
| Base de données | PostgreSQL | Les messages, les fans, les ventes et les statistiques. |
| Connexion | Discord : connexion + bot qui vérifie le serveur et les rôles | Les droits passent par les **rôles**, comme dans Bloom (pas de cases cochées personne par personne). Le bot relit les rôles régulièrement. |
| OnlyChat | Leur **API officielle** (clé API), déjà utilisée par le site de suivi | Plus propre que l'e-mail et le mot de passe que demande Moby. |
| Hébergement | Docker sur le VPS de Lyon, derrière Caddy (déjà installé) | Le code sera sur GitHub, avec une mise en ligne en une commande. |

---

## 2. Ce que fait Moby, et ce qu'on reprend

### Gestion (en premier)
- **Comptes** : liste des modèles (fans, non lus, envois sur la dernière heure, membres de l'équipe), « Fusionner » (réunir plusieurs comptes d'une même personne).
  - **Connecter un compte** en 4 étapes : pays du proxy → méthode (QR code recommandé, ou numéro de téléphone) → connexion (code, puis 2FA) → terminé. Chaque compte a son proxy, avec une IP qui n'est jamais partagée.
  - Fiche d'un compte : @pseudo, numéro, Premium ✓, n° et pays de l'IP, puis 12 réglages :
    1. **Vente des médias payants** : étoiles seulement (on enlève « Lien de paiement »), avec un aperçu « 1 photo · 1000 ⭐ · Débloquer ».
    2. **Bot PPV** : on colle le jeton donné par BotFather, puis on relie le bot en Telegram Business. Le CRM affiche « Le bot PPV est prêt ».
    3. **OnlyChat** : relier, puis voir l'état de la synchro, la modèle reliée, « Resynchroniser » et « Déconnecter ». Les ventes, le script du bot et l'IA remontent dans le CRM.
    4. **Équipe** : qui travaille sur cette modèle.
    5. **Scripts OnlyChat** : importer les scripts d'OnlyChat et leurs médias (aperçu, rangement, copie).
    6. **Fiche modèle** : prénom, âge, ville, histoire, ce qu'elle aime, ce qu'elle ne fait jamais, ton à prendre. Les chatteurs la lisent dans la conversation, sans pouvoir la modifier.
    7. **Comptes Telegram** : les numéros rattachés à la modèle.
    8. **Cadeaux Telegram** : solde d'étoiles du compte, cadeaux reçus, revente automatique contre des étoiles (au bout de X jours).
    9. **Canal Telegram** : montrer les derniers posts du canal aux chatteurs (bouton « Canal ») et les prévenir à chaque nouveau post.
    10. **Partage avec d'autres agences** : *à confirmer*. C'est utile seulement si une autre agence doit chatter sur nos modèles.
    11. **Ses revenus** : un lien privé avec mot de passe pour que la modèle suive ses gains (tout ou un pourcentage, ce qu'elle voit, objectif du mois, dates de validité).
    12. **Limites Telegram** : les envois refusés par Telegram sur les 30 derniers jours, et un rappel sur le risque de restriction spam.
- **Équipe** : la liste des membres (rôle, accès, tag, modèles), « Gérer les accès ». Moby a **40 droits** répartis en 8 familles : Conversations, Fiches fans, Contenu, Analyse & supervision, Administration, Réglages de la créatrice, Tracking, Planification. On y ajoute « Limiter à des listes de fans ». Ces droits seront portés **par les rôles Discord** (Chatteur, Chatteur confirmé, Superviseur, Admin…).
- **Agence** : fuseau horaire (« aujourd'hui » commence à minuit, heure de l'agence) ; **rythme d'envoi** (nombre de fans différents par minute et par chatteur, avec pause 5 → 15 → 60 min s'il dépasse, ou seulement une alerte) ; **filigrane** (le pseudo et l'ID du fan incrustés dans chaque média envoyé).
- **Mots-clés** : mots **interdits** aux chatteurs, et **alertes** quand un fan suivi par l'IA écrit un mot donné (appel, cam, visio, vocal…). L'alerte arrive dans le CRM, sur le téléphone, par un bot Telegram ou par un webhook (Discord).
- **API** : clés en lecture, ou en lecture + actions, limitées à certaines modèles, avec un webhook des ventes. C'est ce que lisent déjà ton site de suivi et ton bot.

### Conversations / Chatting
- Inbox avec les filtres Toutes / Non lus / **À répondre** / Assignés, une recherche, et des **étiquettes de dépense** (Payeur, Gros payeur, Baleine, Grosse baleine, VIP).
- Un **verrou de présence** : « Anthias est déjà sur cette conversation ».
- Le fil : texte, médias, GIF, emojis, réactions, suppression, traduction. Un PPV s'affiche avec son statut (**vu · non payé / payé**) et le nom du chatteur qui l'a envoyé.
- Les **scripts pas à pas** dans le chat : l'étape en cours (« 14 / 17 »), le message prérempli, les médias gratuits ou payants (« uniquement si le fan paie »), les boutons **Envoyer** et **Passer**.
- La **fiche fan** à droite : total dépensé (chatting + OnlyChat), Moby Score, dernier achat, listes, IA OnlyChat activée ou coupée, scripts envoyés (en cours, en pause), source (lien de tracking), infos Telegram (pays, inscription, Premium), argent (jour de paie, salaire, métier), sa vie (prénom, âge, ville, loisirs), contenus payants achetés, notes, bouton « Résumer ».
- La **messagerie d'équipe** (en haut à droite).

### Contenu
- **Scripts** : dossiers, séquences d'étapes, statistiques (utilisations, conversion, chiffre d'affaires), import depuis OnlyChat.
- **Médias** (vault) : catégories, photos / vidéos / audio, envoi groupé de fichiers.
- **Audio IA** : clonage de voix et vocaux générés. Bloom le fait déjà avec ElevenLabs.
- **Listes** : listes automatiques (Payeurs dès 5 $, Gros payeurs dès 100 $, Favoris) et paliers d'achat.
- **Envoi groupé** : destinataires (listes, acheteurs, fans en ligne), message, envoi (tout de suite ou à une date), options (présence, fans silencieux, exclusions, suppression automatique), suivi des campagnes en direct.
- **Appels auto** : le téléphone du fan sonne quand il fait quelque chose (écrit un mot, voit sans répondre, rejoint le canal, ne paie pas un PPV), puis un message part.

### Statistiques / Dashboard
- **Dashboard** : gains du jour, médias achetés sur médias envoyés, panier moyen, taux de conversion, **golden ratio** (1 PPV vendu tous les N messages), courbe heure / jour / mois, classement des chatteurs, 10 dernières ventes en direct, nouvelles conversations par modèle.
- **Revenus**, **Ventes Chatting** (vente par vente, résumé par chatteur, export CSV), **Présence** (shifts et activité par chatteur), **Messages envoyés**.

### Plus tard (comme tu l'as demandé)
- Tracking (vue d'ensemble, liens, canaux, valeur d'un abonné) et Planification (planning, stories, message de bienvenue, échanges de pub).

### On ne fait pas
Wallet, lien de paiement / KunfuPay, solde Moby et « Recharger », affiliation.

---

## 3. Ordre de construction

1. **Socle** : code sur GitHub, Docker sur le VPS, base de données, thème Bloom, menu, connexion Discord avec le bot qui vérifie le serveur et les rôles.
2. **Gestion > Comptes** : connecter un compte (QR / numéro / 2FA, un proxy par compte), Bot PPV en Telegram Business, fiche modèle, limites, cadeaux.
3. **Conversations** : inbox, fil, envoi de texte et de médias, **PPV en étoiles**, fiche fan, notes, verrou de présence.
4. **Gestion (suite)** : équipe et rôles, agence (rythme, filigrane), mots-clés.
5. **Dashboard + Statistiques**.
6. Scripts, Médias, Listes, Envoi groupé, OnlyChat, API, Audio IA, Appels auto (faits le 08/12/2026).
7. Tracking (fait le 08/12/2026 : suivi par le compte de la modèle, liens canal et DM, canaux, valeur abonné), Planification (faite le 08/12/2026 : tirage quotidien, Modèles, Messages simples/promo/sondages/séquences, Stories, Bienvenue en privé, Échanges de pub, Réglages ; tout part du compte de la modèle ; publication auto, bienvenue et acceptation coupées par défaut ; « Dans le canal » et « Bot des boutons » pas faits, ils demandent un bot).

**Première étape utilisable** (fin de l'étape 3) : un compte de test branché, on lit et on répond aux fans dans Mello, et on envoie un média flouté à 50 ⭐ qui se débloque quand le fan paie.

---

## 4. Ce qu'il faut de ton côté

- **Discord** : le nouveau serveur, et une application bot sur le portail Discord (je ne peux pas les créer à ta place). Il faudra me donner l'ID du serveur, l'ID et le secret de l'application, et le jeton du bot.
- **Un compte Telegram de test** avec Premium. Tu scanneras le QR code toi-même.
- **Un bot de test** créé avec @BotFather. C'est toi qui colleras son jeton dans Mello.
- **Les proxys** : un par compte, en SOCKS5 de préférence.
- **OnlyChat** : le compte que tu crées, et sa clé API.

## 5. Point à garder en tête
Lisa : je ne traite pas ses médias, ses scripts ni son IA tant que son âge au moment des tournages n'est pas établi (décision du 04/12/2026, toujours en cours).
