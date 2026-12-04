# Décisions d'architecture et de produit (ADR)

Une décision = un fichier `NNNN-titre-court.md` (modèle : [`template.md`](template.md)). On ne réécrit pas une
décision passée : une nouvelle décision qui la change crée un nouvel ADR et fait passer l'ancien au statut
« Remplacée par NNNN ». Les détails d'écran restent dans `docs/DESIGN.md`, le format du graphe dans
`docs/STORY-GRAPH.md` ; l'ADR garde le *pourquoi* et la date.

Statuts : **Proposée** (à discuter) · **Acceptée** · **Remplacée** · **Abandonnée**.

Les ADR 0001 à 0006 (octobre 2026) ont été reconstitués a posteriori depuis l'historique git et `CLAUDE.md`.

| N° | Décision | Date | Statut |
|---|---|---|---|
| [0001](0001-stack-technique.md) | Stack technique : Next.js, Drizzle, Supabase, PostgreSQL, Tailwind | 2026-10-19 | Acceptée |
| [0002](0002-auth-otp-email-et-oauth.md) | Connexion sans mot de passe : code OTP par e-mail, plus OAuth Google et Discord | 2026-10-20 | Acceptée |
| [0003](0003-api-rest-problem-json-zod.md) | API REST, erreurs problem+json, validation zod | 2026-10-21 | Acceptée |
| [0004](0004-schema-bdd-source-unique.md) | Schéma de base : `schema.ts` comme source unique, appliqué par drizzle-kit push | 2026-10-21 | Acceptée |
| [0005](0005-rate-limit-redis.md) | Limitation de débit par Redis | 2026-10-23 | Acceptée |
| [0006](0006-supabase-serveur-uniquement.md) | Clients Supabase uniquement côté serveur | 2026-10-26 | Acceptée |
| [0007](0007-style-visuel.md) | Style visuel Taleway : DESIGN.md, tokens et lab de référence | 2026-11-26 | Acceptée |
| [0008](0008-organisation-tdd.md) | Organisation de l'équipe en TDD avec reviews | 2026-12-02 | Acceptée |
| [0009](0009-catalogue-accueil.md) | Accueil : catalogue avec recherche @auteur et :catégorie | 2026-12-02 | Acceptée |
| [0010](0010-changement-email-double-confirmation.md) | Changement d'e-mail avec double confirmation | 2026-12-02 | Acceptée |
| [0011](0011-suppression-compte.md) | Suppression du compte et sort des histoires | 2026-12-02 | Acceptée |
| [0012](0012-page-auteur.md) | Page auteur publique à /@pseudo | 2026-12-02 | Acceptée |
| [0013](0013-tests-build-prod-et-nettoyage.md) | Tests sur build de production et nettoyage de la base locale | 2026-12-03 | Acceptée |
| [0014](0014-bibliotheque.md) | Bibliothèque : histoires en cours uniquement | 2026-12-03 | Acceptée |
| [0015](0015-pages-legales.md) | Pages légales : éditeur particulier anonyme, inscription dès 15 ans | 2026-12-03 | Acceptée |
| [0016](0016-pages-bientot.md) | Pages pas encore construites : « Bientôt » | 2026-12-03 | Acceptée |
| [0017](0017-feuille-de-route-studio-lecteur.md) | Ordre de construction : studio, lecteur, personnalisations, compagnon | 2026-12-04 | Acceptée |
| [0018](0018-format-graphe-v1.md) | Format du graphe d'histoire v1 | 2026-12-03 | Acceptée |
| [0019](0019-types-noeuds-et-liens.md) | Types de nœuds et de liens | 2026-12-03 | Acceptée |
| [0020](0020-nouvelle-histoire-debut-seul.md) | Une nouvelle histoire ne contient que le Début | 2026-12-04 | Acceptée |
| [0021](0021-alertes-bloquent-publication.md) | Les alertes du graphe bloquent la publication | 2026-12-04 | Acceptée |
| [0022](0022-texte-variables-et-conditions.md) | Texte : variables {{nom}} et texte conditionnel {{si}} | 2026-12-03 | Acceptée |
| [0023](0023-lecteur.md) | Lecteur : page par page, sauvegarde automatique, sans barre de progression | 2026-12-03 | Acceptée |
| [0024](0024-compagnon.md) | Compagnon : panneau entièrement personnalisable, construit en dernier | 2026-12-03 | Acceptée |
| [0025](0025-import-twine.md) | Import Twine : sous-ensemble convertible, le reste signalé | 2026-12-04 | Proposée |
| [0026](0026-studio-placement-des-noeuds.md) | Studio : l'auteur place les nouveaux nœuds | 2026-12-03 | Acceptée |
| [0027](0027-studio-souris-un-seul-outil.md) | Studio : un seul outil (glisser = déplacer, Maj = sélection) | 2026-12-03 | Remplacée par [0028](0028-studio-souris-et-menu-contextuel.md) |
| [0028](0028-studio-souris-et-menu-contextuel.md) | Studio : souris (clic molette, sélection par zone, double-clic) et menu contextuel | 2026-12-04 | Acceptée |
| [0029](0029-studio-mes-histoires-sauvegarde-ecran.md) | Studio : « Mes histoires », sauvegarde automatique, écran large | 2026-12-04 | Acceptée |
| [0030](0030-studio-panneau-lateral.md) | Studio : panneau latéral, médias téléversés, déclencheurs globaux | 2026-12-04 | Acceptée |
| [0031](0031-couverture-obligatoire.md) | Couverture obligatoire pour publier | 2026-12-02 | Acceptée |
| [0032](0032-tests-rapides.md) | Tests plus rapides sans perte d'efficacité | 2026-12-04 | Acceptée |
| [0033](0033-registre-des-decisions.md) | Registre des décisions (ADR) | 2026-12-04 | Acceptée |
| [0034](0034-instructions-agents-divulgation-progressive.md) | Instructions des agents en divulgation progressive | 2026-12-04 | Acceptée |
| [0035](0035-reviewers-acces-terminal.md) | Accès des reviewers au terminal (test-reviewer sans Bash, code-reviewer bridé) | 2026-12-04 | Acceptée |
| [0036](0036-petits-changements-sans-tests.md) | Petits changements sans nouveaux tests | 2026-12-04 | Acceptée |
| [0037](0037-bilan-de-fin-de-tache.md) | Une session par tâche, bilan de fin de tâche | 2026-12-04 | Acceptée |
| [0038](0038-studio-texte-conditionnel.md) | Studio : écrire le texte conditionnel {{si}} (accolades auto, autocomplétion, coloration) | 2026-12-04 | Acceptée |
| [0039](0039-studio-medias.md) | Studio : médias (images et sons téléversés, médiathèque, ambiance) | 2026-12-04 | Acceptée |
| [0040](0040-lecteur-production.md) | Lecteur de production : moteur côté serveur, lecture sans compte, reprise directe | 2026-12-04 | Acceptée |
| [0041](0041-retour-apres-connexion-et-erreurs-du-lecteur.md) | Retour après connexion (?next=) et messages d'erreur du lecteur | 2026-12-04 | Acceptée |
| [0042](0042-studio-tester-et-mode-debug.md) | Studio : « Tester » et mode debug, moteur côté auteur | 2026-12-04 | Acceptée |
