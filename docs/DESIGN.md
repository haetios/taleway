# Taleway — Guide de design (Front-end)

Style : clair, net, ergonomique — moderne sans excès.
Ce document est la source de vérité du design. Les tokens sont implémentés dans `src/app/globals.css`, les polices dans `src/app/layout.tsx`.
Référence visuelle vivante : **`/lab/taleway`** (header, accueil, studio interactif, lecteur, pages standard, composants, tokens).

Décidé le 2026-11-26 à partir du lab de styles, en combinant :

| Élément | Source |
| --- | --- |
| Couleurs | « Atelier » |
| Polices | « Atelier » |
| Éditeur de graphe (studio) | « Atelier » |
| Style et formes des composants | « Encre & Papier » |
| Header | « Sauge » (flottant) |

---

## 1. Brief

- **Ambiance** : outil clair et précis (studio), lecture confortable (romans).
- **Signature visuelle** : indigo sur gris très clair, header flottant arrondi, serif réservée au texte des romans.
- **Tonalité** : sobre, efficace, accueillante. Pas d'effets gratuits (pas de dégradés d'interface, pas de texture).
- **Références mentales** : Linear / Notion pour le studio, édition papier pour la lecture.

## 2. Palette de couleurs

Thème clair uniquement pour l'instant (voir §8). Classes Tailwind : `bg-<token>`, `text-<token>`, `border-<token>`.

| Rôle | Token | Hex | Usage |
| --- | --- | --- | --- |
| Fond principal | `background` | `#F7F8FA` | Fond des pages |
| Surface | `surface` | `#FFFFFF` | Cartes, header, panneaux, modales |
| Surface alternative | `surface-2` | `#F1F3F6` | Pieds de carte, rail du studio, contrôles segmentés |
| Champ | `input` | `#FFFFFF` | Fond des inputs/selects |
| Survol | `hover` | `#EEF0F4` | Survol des boutons fantômes, items de menu |
| Texte | `foreground` | `#0F1729` | Texte principal |
| Texte secondaire | `muted` | `#5E6778` | Légendes, métadonnées, placeholders |
| Bordure | `border` | `#E4E7EC` | Séparateurs, cartes |
| Bordure forte | `border-strong` | `#D0D5DD` | Champs, boutons secondaires, nœuds |
| Primaire | `primary` / `primary-hover` | `#4F46E5` / `#4338CA` | Action principale, sélection |
| Texte sur primaire | `on-primary` | `#FFFFFF` | |
| Primaire (texte) | `primary-text` | `#4338CA` | Liens, onglet actif, élément sélectionné |
| Primaire doux | `primary-soft` | primaire à 14 % | Fond de nav active, chips actives, boutons « doux » |
| Accent | `accent` / `on-accent` | `#0EA5E9` / `#FFFFFF` | Avatars, variables, effets (éclair) |
| Focus | `focus` / `ring` | `#6366F1` / focus à 28 % | Bordure + halo 3 px des champs |
| Succès | `success` | `#16A34A` | Publié, nœud début |
| Alerte | `warning` | `#D97706` | Brouillon, conditions (cadenas), pages sans issue |
| Danger | `danger` | `#DC2626` | Suppression, erreurs |
| Info | `info` | `#0284C7` | Astuces |
| Canvas | `canvas` / `canvas-pattern` | `#F7F8FA` / `#CDD3DC` | Fond et points du graphe |
| Arêtes | `edge` | `#98A2B3` | Liens entre nœuds |
| Nœud début / page / fin | `node-start` / `node-page` / `node-end` | `#16A34A` / `#4F46E5` / `#E11D48` | Couleur par type de nœud |

Teintes dérivées (badges, alertes) : `color-mix(in oklab, <ton> X%, transparent)`. Badge : fond 14 %, texte = ton mélangé à 78 % avec `foreground`. Alerte : fond 9 % sur `surface`, bordure 38 %.

## 3. Typographie

| Usage | Police | Détails |
| --- | --- | --- |
| Interface + titres | **Inter** (`font-sans`) | Titres en 600, interlettrage `-0.02em`, interligne 1.15 |
| Texte des romans | **Source Serif 4** (`font-serif`) | `text-reading` : 18,5 px, interligne 1.75, colonne max. 660 px |
| Variables, ids, raccourcis | **JetBrains Mono** (`font-mono`) | 11–13 px |

Échelle : H1 `clamp(2rem, 4vw, 3.1rem)` · H2 28 px · H3 19 px · **texte d'interface 15 px** (`text-ui`, défaut du `body`) · contrôles 14 px (`text-sm`) · petit 13 px (`text-small`) · légende 12 px (`text-xs`) · sur-titre 11,5 px en capitales, interlettrage `.09em`, couleur `muted`.

## 4. Formes, ombres & détails

- **Arrondis** (formes « Encre & Papier ») : `rounded-sm` 4 px (badges, tags, cases à cocher) · `rounded-md` 6 px (boutons, champs, menus, blocs) · `rounded-lg` 10 px (cartes, modales, panneaux, header) · `rounded-node` 10 px (nœuds du graphe) · `rounded-full` (avatars, interrupteurs, barres de progression).
- **Bordures** : 1 px partout. `border` pour les conteneurs, `border-strong` pour les contrôles.
- **Ombres** (teinte neutre) : `shadow-sm` cartes au repos · `shadow-md` header flottant, toolbars, survol de carte · `shadow-lg` modales, menus, toasts.
- **Hauteur des contrôles** : `h-control` 40 px · `h-control-sm` 32 px · `h-control-lg` 48 px.
- **Focus** : bordure `focus` + halo `0 0 0 3px var(--ring)` ; `outline` 2 px pour les éléments focusables au clavier.
- **Boutons** : graisse 600, pas d'ombre, `translateY(1px)` à l'appui.
- **Icônes** : Lucide (Iconify), trait 2, 16 px dans l'interface, 12–14 px dans les métadonnées. Composant `<Icon name="…" />` : SVG embarqués (`src/components/ui/icons.generated.ts`), nouvelle icône = l'ajouter dans `scripts/gen-icons.ts` puis `pnpm icons:gen`.
- **Transitions** : 150 ms sur couleurs/bordures/ombres.
- **Textures** : aucune (le grain papier est écarté).

## 5. Composants

### Header (style « Sauge »)
Sticky, détaché du bord (marge 12 px / 16 px), fond `surface` à 82 % + `backdrop-blur` 12 px, bordure, `rounded-lg`, `shadow-md`, hauteur 60 px, largeur max. 1240 px.
Gauche : logo + nav (Explorer, Bibliothèque, Studio) — liens 34 px, `rounded-md`, actif = `primary-soft` + `primary-text`.
Droite : recherche (`Titre, @auteur, :catégorie…` + `Ctrl K`), notifications, « Se connecter » (secondaire), « Créer une histoire » (primaire).
**Menu mobile** (décidé par le PO le 2026-12-02) : bouton ☰ (fantôme, `sm`) en fin de barre sous 1024 px ; ouvre un panneau sous le header (carte `surface` `rounded-lg` `shadow-lg`, même largeur que la barre).
| Largeur | Barre | Panneau |
| --- | --- | --- |
| ≥ 1024 px | logo, nav, recherche, compte, « Créer une histoire » | — (pas de ☰) |
| 768–1023 px | logo, nav, compte, « Créer une histoire », ☰ | recherche |
| < 768 px | logo, « + » (icône seule), ☰ | recherche, nav (verticale, lien actif), compte (« Se connecter » / « Choisir mon pseudo » / @pseudo + liens + « Se déconnecter ») |
Fermeture : ☰, Échap (focus rendu au bouton), clic hors du header, lien suivi, recherche lancée, retour/avance navigateur, passage ≥ 1024 px.

### Boutons
Variantes : **primaire**, **secondaire** (fond `surface`, bordure `border-strong`), **doux** (`primary-soft`), **fantôme**, **danger**, **danger fantôme**. Tailles sm / md / lg ; bouton icône carré ; groupe de boutons accolés. Désactivé : opacité 45 %. Chargement : icône qui tourne + libellé.

### Champs
- Label 13 px 600, aide 12 px `muted`, erreur 12 px `danger` (+ bordure `danger`).
- Input avec icône à gauche, suffixe (ex. `Ctrl K`, bouton effacer), préfixe accolé (`@`).
- Select natif stylé (chevron à droite) ; menu déroulant custom avec filtre, coche sur l'élément sélectionné, séparateur, action « Créer… ».
- Textarea avec compteur dans le label (`86 / 280`).
- **OTP** : 6 cases de 46×52 px, police mono 20 px, séparateur après la 3ᵉ case.
- Case à cocher et radio 18 px, interrupteur 36×20 px, contrôle segmenté, slider (`accent-color` primaire).
- Chips de filtre (`rounded-sm`, active = `primary-soft` + bordure primaire ; bouton `aria-pressed`, ou lien `aria-current` quand le filtre est porté par l'URL), badges (ton à 14 %).

### Feedback & navigation
Alertes (succès / alerte / danger / info), toast (`shadow-lg`, 360 px), tooltip (fond `foreground`, texte `background`, raccourci en `kbd`), barre de progression 6 px, skeleton animé, onglets (soulignement 2 px `primary-text` + compteur), fil d'Ariane, pagination, modale de confirmation (icône danger, actions à droite).

### Carte d'histoire
Carte `surface` `rounded-lg` padding 10 px, couverture 3:4 `rounded-md` (titre en surimpression), badges (genre, Nouveau, Premium), titre 16 px 600, auteur `@pseudo` en lien, méta (lectures, likes, nombre de fins, durée). Survol : `shadow-md` + `-2px`. Grille de 4 colonnes.

### Accueil — catalogue (décidé par le PO le 2026-12-02)
Pas de hero : `/` affiche directement le catalogue des histoires publiées.
- **En-tête** : H1 « Explorer », compteur « N histoires » (total des résultats filtrés ; singulier « 1 histoire » ; masqué à 0, l'état vide prend le relais). Recherche active : « Résultats pour « … » » + bouton « Effacer la recherche » (→ `/`).
- **Recherche** = paramètre d'URL `?q=` (champ du header). Syntaxe, insensible à la casse : `@pseudo` → auteur (sous-chaîne du pseudo) ; `:catégorie` → catégorie (libellé français, avec ou sans accent, ou clé : `:horreur`, `:science-fiction`, `:enquete`/`:enquête`, `:sci_fi`) ; le reste → sous-chaîne du titre. Un `:mot` qui n'est pas une catégorie reste du texte de titre. Pas de `#tag` (pas de tags en base) — placeholder « Titre, @auteur, :catégorie… ».
- **Chips de catégorie** : « Toutes » + Romance, Horreur, Aventure, Science-fiction, Historique, Enquête, Fantasy. Une seule active (dérivée de `?q=`). Cliquer une chip remplace le jeton `:catégorie` de `?q=` (le reste de la recherche est conservé) ; « Toutes » le retire.
- **Grille** : 2 colonnes < 768 px, 3 à partir de 768 px, 4 à partir de 1024 px.
- **Carte** : les cartes forment une liste sémantique (`ul` > `li`, chaque carte = `article`). Toute la carte mène au lecteur `/read/{slug}`. Couverture 3:4 (`coverUrl`, sinon visuel de secours neutre : fond `surface-2`, icône livre, titre), badge de catégorie (libellé français, absent si pas de catégorie), titre, « par @pseudo » (lien vers la page auteur `/@pseudo` — décision PO 2026-12-03 ; ligne absente si l'histoire n'a plus d'auteur).
- **Scroll infini** : 24 histoires par page ; la page suivante se charge automatiquement à l'approche du bas de la grille. Le bouton « Charger plus » (même action) reste disponible pour le clavier ; squelettes pendant le chargement (liste marquée `aria-busy="true"` le temps du chargement) ; plus de bouton en fin de liste. Échec : message + « Réessayer ».
- **États vides** : avec recherche → « Aucune histoire ne correspond à ta recherche. » + « Effacer la recherche » (il remplace celui de l'en-tête, masqué à 0) ; sans recherche → « Aucune histoire publiée pour le moment. »

### Page standard (profil & paramètres)
Fil d'Ariane, sous-navigation à gauche (220 px, élément actif en `surface-2`), cartes de formulaire avec en-tête (titre + description), corps, pied `surface-2` (Annuler / Enregistrer). Zone de danger séparée : bordure `danger` à 45 %.

### Paramètres — `/settings` (décidé par le PO le 2026-12-02)
Gabarit « Page standard » ci-dessus. Tutoiement, comme la connexion.
- **Accès** : réservé aux connectés avec pseudo. Déconnecté ou session sans pseudo → redirection `/auth`.
- **En-tête** : fil d'Ariane « Accueil › Paramètres », H1 « Paramètres ».
- **Sous-navigation** (≥ 768 px : colonne gauche 220 px, collante ; < 768 px : ligne de liens au-dessus des cartes) : « Profil » (`#profil`), « Adresse e-mail » (`#email`), « Zone de danger » (`#suppression`). Liens d'ancre sur une seule page ; lien actif (`surface-2`, `aria-current`) = ancre de l'URL, « Profil » par défaut.
- **Carte « Profil »** (« Visible sur ta page auteur. ») : « Pseudo » (préfixe `@`, aide « 3 caractères minimum : lettres, chiffres et _ ») et « Bio » (facultative, compteur « n / 255 » dans le label). Pied : « Annuler » (rétablit les valeurs enregistrées) et « Enregistrer », désactivés tant que rien n'a changé. Succès → toast « Profil enregistré. » et header à jour. Erreurs sous le champ : règles du pseudo (validation client, mêmes règles que l'API), pseudo pris → « Ce pseudo est déjà pris. ». Trop de tentatives (429) → « Trop de tentatives. Réessaie dans N s. ».
- **Carte « Adresse e-mail »** (« Tu te connectes avec un code envoyé à cette adresse. ») : adresse actuelle + « Modifier ».
  - Étape 1 : « Nouvelle adresse » + « Envoyer les codes » / « Annuler ». Erreurs sous le champ : adresse invalide, même adresse → « C'est déjà ton adresse. », adresse prise → « Cette adresse est déjà utilisée par un autre compte. ».
  - Étape 2 (double confirmation) : « Un code a été envoyé à chacune des deux adresses. » Deux champs code : « Code reçu sur {adresse actuelle} » et « Code reçu sur {nouvelle adresse} », bouton « Confirmer ». Un code accepté est marqué validé et n'est plus redemandé ; code faux ou expiré → « Code invalide ou expiré. » sous le champ concerné. « Renvoyer les codes » (même adresse) : compte à rebours de 30 s comme la connexion (« Renvoyer les codes (dans N s) »), actif à la fin du décompte (décision PO). « Annuler » masque seulement l'étape (retour à l'adresse actuelle + « Modifier ») : rien n'est annulé côté serveur, le changement en attente expire seul au bout d'1 h (décision PO).
  - Succès → toast « Adresse e-mail modifiée. », la carte affiche la nouvelle adresse. Changement en attente au chargement → étape 2 directement, avec le code déjà accepté (le cas échéant) marqué validé.
- **Zone de danger** (bordure `danger` à 45 %) : « Supprimer mon compte » — « Ton compte, ton profil et toutes tes histoires (publiées et brouillons) sont supprimés définitivement. » Bouton danger → modale « Supprimer ton compte ? », champ « Tape ton pseudo pour confirmer » ; « Supprimer définitivement » actif seulement si le pseudo saisi est exact. Succès → session fermée, retour à `/`, toast « Ton compte a été supprimé. ». Erreur → la modale reste ouverte avec un message d'erreur.

### Page auteur — `/@pseudo` (décidé par le PO le 2026-12-02/03)
Page publique d'un auteur, accessible à tous. Pseudo exact (sensible à la casse, comme l'unicité en base).
- **En-tête** : avatar (initiale), H1 « @pseudo », bio (absente si vide), ligne d'infos : « N histoires publiées » (« 1 histoire publiée », « Aucune histoire publiée ») · « Membre depuis {mois année} » (ex. « Membre depuis décembre 2026 »).
- **Sa propre page** (connecté, même compte) : bouton « Modifier mon profil » → `/settings`. Absent pour les autres visiteurs.
- **Histoires** : ses histoires publiées, même grille et même scroll infini que l'accueil (24 par page, « Charger plus », `aria-busy`, « Réessayer ») ; les cartes n'affichent pas « par @pseudo » (décision PO). Aucune → « @pseudo n'a encore publié aucune histoire. »
- **`/author/{pseudo}`** (adresse technique) : redirection permanente vers `/@pseudo`.
- **Pseudo inconnu** : réponse 404, H1 « Auteur introuvable », « Ce pseudo n'existe pas ou a changé. », bouton « Explorer les histoires » → `/`.
- **Accès** : liens « par @pseudo » des cartes du catalogue ; « Mon profil » en tête des liens du compte (menu avatar et menu mobile) → sa page.

### Bibliothèque — `/library` (décidé par le PO le 2026-12-03)
Les histoires que le lecteur a commencées (« En cours » seulement : un marque-page par histoire, aucune autre liste). Pas de pagination.
- **Accès** : page ouverte à tous (pas de redirection). Déconnecté, ou session sans pseudo : H1 « Bibliothèque », « Connecte-toi pour retrouver tes lectures sur tous tes appareils. », bouton « Se connecter » → `/auth`.
- **En-tête** : H1 « Bibliothèque », compteur « N histoires en cours » (« 1 histoire en cours », masqué à 0).
- **Liste** : histoires publiées ayant un marque-page du lecteur, de la plus récemment lue à la plus ancienne (dernière sauvegarde du marque-page) ; une histoire repassée en brouillon disparaît. Même grille et même carte que l'accueil (`ul` > `li` > `article`), avec en pied : « Lu le 3 déc. 2026 » (fuseau Europe/Paris), « Reprendre » (doux, → `/read/{slug}`) et « Retirer » (fantôme).
- **Retirer** : modale « Retirer cette histoire ? » — « « {titre} » quittera ta bibliothèque et ta progression sera perdue. » — « Annuler » / « Retirer » (danger). Succès → la carte disparaît, compteur à jour, toast « Histoire retirée de ta bibliothèque. ». Échec → la modale reste ouverte avec un message d'erreur.
- **État vide** : « Tu n'as encore commencé aucune histoire. » + « Explorer les histoires » → `/`.

### Pages légales — `/legal`, `/privacy`, `/terms` (décidé par le PO le 2026-12-03)
Gabarit commun (`src/components/legal/LegalPage.tsx`) : fil d'Ariane, H1 (« Mentions légales », « Politique de confidentialité », « Conditions générales d'utilisation »), « Dernière mise à jour : {date} », colonne de 800 px, sections H2. Liens depuis le footer (« Mentions légales », « Confidentialité », « CGU »).
- **Éditeur** : particulier non professionnel, anonyme (LCEN, éditeur non professionnel) ; contact unique `contact@taleway.co` ; hébergeur Vercel. À revoir à la création de la micro-entreprise.
- **Âge minimum** : 15 ans ; en dessous, accord d'un parent.
- **CGV** : plus tard, avec les histoires payantes.
- Texte à revoir à chaque nouveau traitement de données ou prestataire (paiement, statistiques, newsletter…).

### Page introuvable (404)
URL inconnue : statut 404, header et footer du site, H1 « Page introuvable », « Cette page n'existe pas ou a été déplacée. », bouton « Explorer les histoires » → `/` (`src/app/not-found.tsx`).

### Pages à venir — « Bientôt » (décidé par le PO le 2026-12-03)
Plus aucune : le studio (2026-12-04) puis le lecteur (2026-12-04, voir « Lecteur ») les ont quittées. Modèle à
reprendre pour une future section : H1, « Bientôt disponible. » + une phrase, bouton « Explorer les histoires » → `/`.

### Connexion / inscription
Carte 440 px : OAuth (Google, Discord) en boutons secondaires pleine largeur, séparateur « ou par e-mail », champ e-mail + « Recevoir mon code ». Sous le formulaire : « En continuant, tu acceptes les CGU et la politique de confidentialité. » (liens `/terms` et `/privacy`). Étape 2 : « Changer d'e-mail », OTP 6 cases, délai d'expiration, renvoi du code avec compte à rebours.
**Retour après connexion** (décision PO 2026-12-04, ADR 0041) : tous les liens « Se connecter » / « Choisir mon pseudo »
mènent à `/auth?next={page courante}` (sauf depuis `/` et `/auth`) ; après connexion, création du pseudo ou OAuth, on
revient à cette page (sinon l'accueil). `next` hors du site, `/auth` ou `/api/…` : ignoré.

### Studio (éditeur de graphe « Atelier », xyflow v13)
- **Barre supérieure** (52 px) : retour « Mes histoires », titre + état de sauvegarde (« Enregistré il y a 12 s · Brouillon »), annuler / rétablir, « Tester » (secondaire), « Publier » (primaire).
- **Canvas** : fond `canvas` avec points (espacement 20, taille 1,5), graphe **de gauche à droite**, arêtes **orthogonales** (smoothstep, rayon 12), flèche fermée.
- **Nœuds** (carte 224 px, début/fin 190 px) : en-tête teinté de la couleur du type (10 %) avec type + numéro, titre 14 px 600, extrait sur 2 lignes, pied (nombre de blocs, de choix ou type de fin). Sélection : bordure `primary-text` + halo 3 px. Poignées 10 px à gauche (entrée) et à droite (sortie) ; pas d'entrée sur « début », pas de sortie sur « fin ».
- **Choix (arêtes)** : libellé en pastille HTML cliquable au milieu de l'arête. Choix conditionnel = trait en pointillés (6 5) + cadenas `warning` ; choix avec effet = éclair `accent`.
- **Barre d'outils** verticale en haut à gauche avec info-bulles et raccourcis : Page `P`, Fin `F`, Aiguillage `A`, Note `N` | Rechercher `Ctrl K`.
- **Souris** (décision PO 2026-12-04, remplace celle du 2026-12-03) : clic gauche = sélection (`Maj` + clic = sélection multiple) ; clic gauche glissé dans le vide = sélection par zone ; clic molette glissé **ou** `Espace` + glisser = déplacer le canevas (trackpad) ; molette = zoom ; double-clic sur un nœud ou un lien = ouvre le panneau s'il est réduit et met le focus sur son premier champ (pas de zoom au double-clic). Pas d'outils « Sélection » / « Déplacer » séparés.
- **Clic droit = menu contextuel** (`menu`, décision PO 2026-12-04) : sur le canevas « Nouvelle page ici », « Nouvelle fin ici », « Nouvel aiguillage ici », « Nouvelle note ici » (posé à l'endroit du clic) ; sur un nœud ou un lien « Ouvrir dans le panneau », « Supprimer » (rien à supprimer pour le Début). `Échap` ou clic ailleurs ferme le menu. Dupliquer / copier-coller : plus tard.
- **Placement des nouveaux nœuds** (décision PO 2026-12-03) : l'auteur choisit l'emplacement. Bouton ou raccourci → aperçu en pointillés qui suit le curseur, clic sur le canevas pour poser, `Échap` pour annuler. « Nouvelle page » depuis le panneau d'une page : même placement, puis relié par un nouveau choix. Un lien lâché dans le vide crée la page à cet endroit.
- Zoom en bas à gauche, minimap en bas à droite (170×110, nœuds colorés par type), badge de stats en haut à droite (pages, choix, alertes « page sans issue »).
- **Panneau latéral droit** (400 px) avec **rail d'icônes** (48 px, info-bulles, indicateur actif de 3 px) : Réduire le panneau (en haut) | Page, Choix, Variables, Déclencheurs | Sons, Apparence | Réglages de l'histoire.
  - *Page* : type + numéro, titre éditable, blocs de contenu réordonnables (paragraphe avec variables `{{nom}}` surlignées — accolades doublées (décision PO 2026-12-03) : une accolade simple reste du texte, image avec texte alternatif, son avec « Type » Effet / Ambiance et interrupteur « Boucle », « Arrêter l'ambiance » — étape « médias »), boutons d'ajout (Texte / Image / Son / Arrêter l'ambiance), liste des choix sortants (cible, badges condition/effet). Pied : Supprimer (danger fantôme), Tester d'ici.
  - *Choix* : texte du choix, cible, conditions d'affichage (groupe « Toutes ces conditions » ; groupes séparés par « OU »), effets quand le lecteur choisit (`=`, `+=`, `-=`).
  - *Variables* : nom (mono), type (nombre / booléen / texte), valeur initiale, visible par le lecteur, erreur de doublon.
  - *Déclencheurs* : cartes « QUAND … ALORS … » avec interrupteur d'activation.
- Mapping des variables CSS xyflow → tokens : `.react-flow` dans `globals.css`.

#### Étape « canevas » (décisions PO 2026-12-04)
Construite avant le panneau latéral : on crée, place, relie, déplace et supprime ; le contenu (textes, libellés,
conditions) s'éditera dans le panneau à l'étape suivante.
- **`/studio` — Mes histoires** (liste minimale) : H1 « Mes histoires », bouton « Nouvelle histoire » → modale (champ
  « Titre », « Créer ») → crée l'histoire (Début seul) et ouvre son canevas. Liste de mes histoires non archivées, plus
  récemment modifiée d'abord : titre (lien vers `/studio/{slug}`), statut (« Brouillon » / « Publiée »), « Modifiée le
  3 déc. 2026 ». Vide : « Tu n'as pas encore d'histoire. » Déconnecté ou sans pseudo : invitation « Connecte-toi pour
  écrire tes histoires. » + « Se connecter ». Erreurs de création sous le champ : titre déjà pris (409), trop de
  créations (429). Couverture, résumé, suppression : plus tard.
- **`/studio/{slug}` — canevas** (pleine fenêtre, sans header ni footer du site) : histoire de l'utilisateur
  connecté uniquement ; inconnue, archivée ou d'un autre auteur → « Histoire introuvable » + lien « Mes histoires »
  (déconnecté : invitation à se connecter). Graphe stocké illisible (ancien `{}`) → ouvert comme une histoire neuve.
- Barre supérieure : « Mes histoires », titre, état de sauvegarde, « Tester » (ADR 0042, voir « Lecteur »), Annuler /
  Rétablir. « Publier » arrive avec les réglages de l'histoire.
- **Sauvegarde automatique** ~1 s après la dernière modification (déplacement compris) : « Enregistrement… » →
  « Enregistré » (puis « il y a N min ») ; échec → « Non enregistré » + « Réessayer ». Histoire publiée rendue non
  publiable (409) → « Non enregistré : une histoire publiée doit rester complète ». Quitter la page avec une
  modification non enregistrée → confirmation du navigateur.
- Création : barre d'outils (Page `P`, Fin `F`, Aiguillage `A`, Note `N`) → placement au clic (voir plus haut), outil à usage unique (désactivé après la pose), `Échap` annule. Valeurs
  par défaut : page « Nouvelle page » (un paragraphe vide), fin « Nouvelle fin » (neutre), aiguillage « Aiguillage »,
  note vide.
- Liens : glisser d'une poignée de sortie vers un nœud. Le type découle de la source (Début → `next`, page → choix
  « Nouveau choix », aiguillage → sortie, qui devient le « sinon » si l'aiguillage n'en a pas encore). Liens interdits
  refusés (règles de `docs/STORY-GRAPH.md`) ; un nouveau lien du Début remplace l'ancien. Lâché dans le vide depuis
  une page, le Début ou un aiguillage → nouvelle page à cet endroit, reliée.
- Suppression : `Suppr` / `Retour arrière` sur la sélection (nœuds et liens) ; supprimer un nœud supprime ses liens ;
  le Début ne se supprime pas. Annuler / Rétablir : boutons et `Ctrl Z` / `Ctrl Maj Z` / `Ctrl Y`.
- Alertes : les diagnostics du moteur (icône sur le nœud concerné + compteur dans le badge de stats).
- Écran de moins de 1024 px : « Le studio s'utilise sur un écran plus large. » + lien « Mes histoires ».

#### Étape « panneau latéral » (décisions PO 2026-12-04)
Périmètre : panneau « Élément » + onglet « Variables » + `{{nom}}` vérifié. Plus tard, dans l'ordre : `{{si}}`,
médias (images et sons **téléversés**, Supabase Storage), déclencheurs (**règles globales** « QUAND une condition
devient vraie, ALORS aller à un nœud / modifier une variable »), réglages de l'histoire, « Tester d'ici ».
- Panneau à droite du canevas (400 px de contenu, `complementary` « Panneau ») + rail à sa gauche (`navigation` « Panneaux ») : « Réduire le panneau » / « Ouvrir le panneau » **en haut** (décision PO 2026-12-04), puis « Élément »,
  « Variables » (`aria-pressed` sur l'onglet actif).
- Élément = la sélection du canevas (un nœud ou un lien ; sinon aide « Sélectionne un élément »). Titre du panneau
  (H2) = titre de l'élément ; pied : « Supprimer la page / la fin / l'aiguillage / la note / le choix / la sortie »
  (rien pour le Début).
  - *Début* : « Première page » (liste des pages, fins, aiguillages).
  - *Page* : « Titre », interrupteur « Afficher le titre au lecteur », « Contenu » (paragraphes « Paragraphe 1 »,
    « Paragraphe 2 »… avec Monter / Descendre / « Supprimer le paragraphe » ; « Ajouter un paragraphe » ; Image, Son et
    Arrêter l'ambiance : étape « médias »), liste « Choix (N) » (libellé, cible, badges ; clic = sélectionne le choix ; Monter /
    Descendre = ordre d'affichage) + « Ajouter un choix » → « Le choix mène à » (nœuds existants ou « Nouvelle page »
    à placer sur le canevas, reliée ensuite).
  - *Fin* : « Titre », « Type de fin » (Victoire / Défaite / Neutre / Secrète), « Contenu ».
  - *Aiguillage* : « Titre », liste « Sorties (N) » (ordre d'évaluation, « sinon » toujours en dernier) + « Ajouter une
    sortie ».
  - *Note* : « Texte ».
  - *Choix* : retour vers sa page, « Texte du choix » (focus à la création depuis le panneau), « Mène à »,
    « Conditions d'affichage » (« Ajouter une condition », groupes « Toutes ces conditions » reliés par « Ou… »,
    « Et… », champs « Variable » / « Opérateur » / « Valeur », « Retirer la condition ») + « Si la condition n'est pas
    remplie » (Verrouillé / Masqué), « Quand le lecteur choisit » (« Ajouter un effet », « Retirer l'effet »),
    interrupteur « Choix unique ».
  - *Sortie d'aiguillage* : retour, « Mène à », interrupteur « Sortie « sinon » » (un seul par aiguillage ; l'activer
    le retire des autres et efface les conditions), « Prise si » (conditions).
- *Variables* : « Variables (N) », « Ajouter une variable » (`variable1`, nombre, 0, cachée) ; par variable : « Nom »,
  « Type » (Nombre / Oui-non / Texte), « Valeur initiale », « Visible par le lecteur », « Supprimer la variable ».
  Erreurs sous le nom : « Nom déjà utilisé », « Lettres, chiffres et _ (commence par une lettre) », « Mot réservé ».
  Variable utilisée (condition, effet ou texte) : suppression et changement de type désactivés. Renommer réécrit les
  `{{ancien}}` des textes.
- `{{nom}}` d'une variable inexistante : alerte « Variable inconnue dans le texte » sur le nœud (diagnostic
  `unknown-variable`).
- Saisie invalide (nom de variable, longueur) : pas d'envoi au serveur, état « Non enregistré : corrige les erreurs du
  panneau » ; la sauvegarde reprend dès que c'est corrigé.
- Annuler / Rétablir couvre le panneau : une frappe continue dans un même champ = une seule étape.
- Retours du PO (2026-12-04) : rien n'est coupé dans le panneau (boutons à la ligne si besoin) ; toute action de
  suppression ou de retrait est **rouge** (poubelles, « Retirer la condition / l'effet », pieds « Supprimer … ») ;
  pas de sous-texte sous « Afficher le titre au lecteur » ; sous-textes sans parenthèses (« Choix unique » :
  « Disparaît une fois pris. ») ; pastille d'un choix : toutes les icônes (condition, effet, unique) **à gauche** du libellé.

#### Étape « texte conditionnel » (décisions PO 2026-12-04, ADR 0038)
Écrire `{{si}}` dans les paragraphes (syntaxe : `docs/STORY-GRAPH.md` « Texte »).
- **Accolades automatiques** : taper `{{` donne `{{|}}`, curseur au milieu (pas après `\`) ; taper `}}` juste devant
  un `}}` passe par-dessus ; Retour arrière dans un `{{|}}` vide efface les quatre accolades. Texte sélectionné puis
  `{{` : le texte est gardé après `{{|}}`.
- **Autocomplétion** dès une lettre tapée entre `{{` et `}}` : liste sous le curseur (`listbox` « Suggestions » ;
  le paragraphe garde son nom, avec `aria-autocomplete="list"`, `aria-controls` et `aria-activedescendant`), variables (« Variable · nombre / oui-non /
  texte ») puis mots-clés (« Mot-clé ») : `si`, `sinon si`, `sinon`, `fin`, `et`, `ou`, `non`, `vrai`, `faux`.
  Filtre par début de mot, sans tenir compte de la casse ni des accents. Alias anglais (`if`, `else if`, `else`,
  `end`, `and`, `or`, `not`, `true`, `false`) → propose et insère le mot français. Flèches = naviguer, Entrée / Tab =
  insérer, Échap = fermer, aucune suggestion = pas de liste. Choisir `si` insère `{{si |}}{{fin}}` (curseur après
  « si ») ; si le `{{` avait été tapé sur une sélection, `{{fin}}` va après ce texte.
- **Coloration** (calque `aria-hidden` posé sur le champ, dont le texte est transparent) : accolades, mots-clés et
  opérateurs en indigo gras (contour du trait, pas de `font-weight` : les largeurs doivent rester celles du champ) ;
  variables et valeurs en bleu ; texte normal inchangé. Rouge = erreurs seulement : morceau souligné en rouge ondulé et message court sous le
  paragraphe (« {{si}} sans {{fin}} »…), relié au champ (`aria-describedby`). Alerte du nœud « Erreur de syntaxe dans
  le texte » (`text-syntax-error`).
- Aide sous les paragraphes : « Variable : `{{nom}}` · Condition : `{{si …}} … {{fin}}` ».

#### Étape « médias » (décisions PO 2026-12-04, ADR 0039)
Images et sons **téléversés** (Supabase Storage, espace public à noms aléatoires), jamais d'URL externe.
- **Formats** : images JPEG, PNG, WebP, GIF ≤ 5 Mo ; sons MP3, OGG, M4A ≤ 10 Mo (type vérifié sur le contenu
  réel). **Quota** : 100 Mo par histoire. Erreurs : « Format non accepté (JPEG, PNG, WebP ou GIF) » / « (MP3, OGG ou
  M4A) », « Fichier trop lourd (5 Mo max) » / « (10 Mo max) », « Quota de l'histoire atteint (100 Mo) ».
- **Onglet « Médias »** du rail (après « Variables », icône image) : « Médias (N) », jauge « 12,3 Mo / 100 Mo »,
  bouton « Téléverser » (images et sons ; progression « Envoi… » sur la ligne), rappel « N'envoie que des fichiers
  dont tu as les droits et conformes aux [conditions d'utilisation]. ». Liste (plus récents d'abord) : miniature
  (image) ou icône (son), nom du fichier, poids, « Utilisé dans N blocs » / « Non utilisé », « Supprimer le média »
  (rouge) → confirmation « Supprimer « nom » ? » + « Utilisé dans N blocs : ils seront retirés. Action
  définitive. » (boutons « Annuler » / « Supprimer » rouge). Suppression = fichier effacé et blocs retirés de toutes
  les pages et fins ; les autres étapes d'annulation restent (les blocs du média ne reviennent pas).
- **Contenu d'une page ou d'une fin** : boutons d'ajout « Ajouter un paragraphe », « Image », « Son », « Arrêter l'ambiance ».
  « Image » / « Son » ouvrent la fenêtre « Choisir une image / un son » (médias de ce type + « Téléverser ») ; un
  choix ajoute le bloc en fin de contenu. Chaque bloc garde Monter / Descendre / supprimer (rouge).
  - *Image* : miniature, nom, « Texte alternatif » (≤ 500, focus à l'ajout), « Changer l'image ».
  - *Son* : nom, lecteur (`<audio controls>`), « Type » (Effet / Ambiance ; sous-texte « Joue sur cette page. » /
    « Continue sur les pages suivantes. »), interrupteur « Boucle », « Changer le son ». Défaut : Effet, sans boucle.
  - *Arrêter l'ambiance* : « Coupe l'ambiance en arrivant sur cette page. ».
- Alerte du nœud « Image sans texte alternatif » (`image-without-alt`, bloque la publication).
- Lecteur (construit, ADR 0040 ; bouton « Couper le son » dans sa barre) : Effet = joue sur la page, coupé en la quittant ; Ambiance = continue sur les pages
  suivantes, une seule à la fois, remplacée en fondu par la suivante ; « Arrêter l'ambiance » = fondu vers le
  silence ; une fin coupe l'ambiance à la sortie de l'histoire.

### Lecteur
**Construit** (`/read/{slug}`, décisions PO 2026-12-04, ADR 0040) — sans compagnon, debug ni « Fins découvertes » :
- Pleine fenêtre (sans header ni footer du site), onglet « {titre} — Taleway ». Histoire inconnue ou non publiée
  (brouillon compris, même pour son auteur) → 404 « Page introuvable ».
- **Moteur côté serveur** (`POST /api/read/{slug}`) : la page ne reçoit que la page courante, jamais le graphe.
- **Lecture sans compte** permise : progression gardée dans le navigateur (état chiffré) ; à la place de l'état de
  sauvegarde, la barre affiche « Progression gardée sur cet appareil · Se connecter » (→ `/auth`), même phrase sous
  « Commencer ». À la connexion, cette progression devient le marque-page du compte s'il n'en a pas sur l'histoire.
  Connecté : « Sauvegardé » dans la barre.
- **Reprise directe** : avec un marque-page (ou une progression dans ce navigateur), la page s'ouvre directement ;
  sinon écran de titre (couverture ou visuel de secours, H1 titre, résumé, « Commencer »).
- Barre : « Retour » → `/`, titre de l'histoire + sous-titre (titre de la page si l'auteur l'affiche, titre de la
  fin), variables visibles en badges (« courage 2 », « clé oui »), « Taille du texte » (3 boutons A, moyenne par
  défaut, mémorisée sur l'appareil), « Couper le son » / « Activer le son » (`aria-pressed` = son coupé, mémorisé).
- Page : H2 seulement si l'auteur affiche le titre ; texte calculé ; images ; liste « Choix » numérotée 1–9 (touches
  1–9 ; un choix verrouillé garde son numéro, désactivé, cadenas, « Nécessite courage ≥ 5 »). Choisir → page suivante,
  vue remontée en haut, marque-page sauvegardé.
- Fin : badge « Fin · Victoire / Défaite / Neutre / Secrète », H2 titre de la fin, blocs, « Recommencer » (retour au
  début, marque-page remis au début) et « Autres histoires » → `/`.
- Choix qui ne passe pas (connexion perdue) : toast « Connexion perdue, réessaie. », la page reste affichée. Pas de
  lecture hors ligne (plus tard : romans téléchargés, premium).
- Refus du serveur (ADR 0041) : passage bloqué (aiguillage sans issue) → toast « Ce passage est bloqué : l'auteur doit
  corriger son histoire. », la page reste ; choix devenu indisponible (lecture avancée ailleurs) → page remise à jour +
  toast « Ce choix n'est plus disponible. ».
- « Se connecter » de l'invitation ramène à l'histoire après connexion (`?next=`).

Spec d'origine (lab) :
- Barre : retour, titre + page courante, variables visibles en badges, taille du texte, marque-page (sauvegarde automatique), bouton du compagnon, interrupteur « Debug ». **Pas de barre de progression** (décision PO 2026-12-03).
- **Lecture page par page** ; sauvegarde automatique à chaque page (marque-page : nœud, variables, choix uniques pris).
- Colonne de 660 px, texte `font-serif` `text-reading`, lettrine en option. **Titre de page** (H2, et sous-titre de la barre) seulement si l'auteur l'active pour cette page (« Afficher le titre au lecteur », désactivé par défaut — décision PO 2026-12-03) : sinon le titre n'est qu'un repère dans le studio. Pas de numéro de page.
- **Choix** : boutons pleine largeur, touche numérique (1–9) à gauche, flèche au survol ; choix verrouillé = bordure en pointillés, opacité 55 %, condition affichée (« nécessite 2 huile »).
- **Mode debug** (panneau de 320 px, sticky) : variables éditables, « Aller à la page », historique du parcours, Recommencer / Éditer.

#### Test du studio et mode debug (construit, décisions PO 2026-12-04, ADR 0042)
- **« Tester »** (barre du canevas, secondaire) et **« Tester d'ici »** (pied du panneau d'une page ou du Début) ouvrent
  une fenêtre modale plein écran « Tester l'histoire » **par-dessus le canevas** (l'historique Annuler est gardé).
  Brouillon compris. Le moteur tourne dans le navigateur de l'auteur, sur le graphe du canevas au moment du clic
  (modifications non enregistrées comprises) ; rien n'est écrit en base, progression non gardée (début, ou le nœud
  choisi avec les valeurs initiales).
- Même rendu que le lecteur public (barre, page, fin, touches 1–9). Barre : « Retour au studio », titre, sous-titre,
  badges, taille du texte, son, interrupteur « Debug » (activé à l'ouverture). Fin : « Recommencer », « Retour au
  studio ». Lecture impossible : « Ce passage mène nulle part : vérifie les liens du Début et des aiguillages. » +
  « Recommencer ».
- Panneau « Mode debug » (320 px à gauche, masqué avec « Debug ») : « Mode debug · auteur », « Nœud courant »
  (« Page · titre »), toutes les variables éditables (cachées marquées « (cachée) » ; oui-non = case) — la page se
  recalcule sans changer de page —, « Aller à la page » (pages, fins, aiguillages) + « Y aller », « Parcours (N) »
  cliquable (retour à une page, valeurs gardées), « Recommencer », « Éditer ». En debug, un choix masqué apparaît
  désactivé, sans numéro, « Masqué au lecteur : condition ».
- « Éditer » ou `Échap` ferme le test et sélectionne le nœud courant dans le canevas (panneau « Élément » ouvert).
- Pas de debug dans `/read` (lecteur public).
- **Compagnon** (décision PO 2026-12-03, construit en dernier) : panneau qui s'ouvre et affiche ce que l'auteur y a mis (variables, images comme une carte, sac…). Entièrement (ou presque) personnalisable par l'auteur : widgets, agencement, et le bouton d'ouverture du lecteur (libellé, icône).

### Footer
Fond `surface`, 4 colonnes (logo + accroche + réseaux · Lire · Créer · Taleway/légal), ligne de bas de page (© + langue).

## 6. Composants à implémenter

Composants de base dans `src/components/ui/` (exports nommés), vitrine vivante : **`/lab/ui`**.

- [x] Aligner `Button`, `Input`, `Divider` existants sur cette spec (variantes, tailles, `h-control`, `rounded-md`, `text-on-primary`)
- [x] Select, Textarea, OTP, Checkbox/Radio/Switch, Chips, Badges (+ `Field`, `Segmented`, `ButtonGroup`)
- [x] Alert, Toast, Tooltip, Modal, Tabs, Breadcrumbs, Pagination (+ `Card`, `Menu`, `Progress`, `Skeleton`, `Avatar`, `Kbd`, `Spinner`)
- [x] Menu déroulant interactif `Dropdown` (clic extérieur, Échap/Tab, flèches) — reste : filtre + action « Créer… » pour le studio
- [x] Header flottant + Footer (`src/components/layout/`) + menu mobile — reste : notifications (pas d'API)
- [ ] Carte d'histoire
- [x] Studio : nœuds, liens, barre d'outils, canevas (`src/components/studio/canvas/`), panneau + rail (`src/components/studio/panel/`)
- [x] Lecteur (`src/components/reader/`) + test du studio et panneau debug (`src/components/studio/test/`)

## 7. Pages prioritaires (ordre du TODO)

1. ~~Connexion/inscription~~ — fait (`/auth`, `src/components/auth/AuthFlow.tsx` : e-mail → code → pseudo, OAuth, erreurs `?error=`)
2. ~~Accueil — catalogue~~ — fait (`/`, sans hero)
3. ~~Profil & paramètres~~ — fait (`/settings`, page auteur `/@pseudo`)
   - ~~Bibliothèque~~ — fait (`/library`) ; pages légales (`/legal`, `/privacy`, `/terms`)
4. Studio (xyflow + panneau)
5. ~~Lecteur de romans + mode debug~~ — fait (`/read/{slug}` ; « Tester » du studio)

## 8. À trancher

- **Suppression de compte et histoires payantes** (décidé par le PO le 2026-12-02, à appliquer avec la monétisation) : les histoires payantes publiées sont anonymisées puis archivées, seuls leurs acheteurs y gardent accès ; les gratuites sont entièrement supprimées (marque-pages compris). Tant que le payant n'existe pas, toutes les histoires de l'utilisateur sont supprimées avec son compte.

- **Mode sombre** : non défini (studio et/ou lecture de nuit).
- **Logo** : la plume du lab est provisoire.
- **Tutoiement / vouvoiement** : la page de connexion tutoie (y compris messages d'erreur et toasts), le lab vouvoie.
- ~~**Couvertures par défaut**~~ — tranché : couverture obligatoire pour publier (règle à appliquer avec le studio) ; visuel de secours neutre pour les histoires publiées sans image.
- **Zoom initial du graphe** : en gauche → droite, le cadrage initial est assez dézoomé (~0,7) ; à régler dans le vrai studio.
- **Thèmes de lecture par histoire** (roadmap « personnalisation ») : quels tokens l'auteur pourra surcharger.
