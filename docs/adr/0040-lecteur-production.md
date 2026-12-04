# 0040 — Lecteur de production : moteur côté serveur, lecture sans compte, reprise directe

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Construire le lecteur `/read/{slug}` à partir du prototype du lab (ADR 0023), avec le marque-page en base au lieu du
localStorage du lab. Le lecteur ne doit pas recevoir tout le graphe d'une histoire.

## Décision

- **Moteur côté serveur** : le navigateur ne reçoit que la page courante (texte déjà calculé, `{{si}}` résolus,
  choix avec leur état) et envoie le choix cliqué à `POST /api/read/{slug}`, qui écrit le marque-page à chaque page.
- **Fuites fermées** : `POST /api/bookmark` supprimé (seul le serveur écrit le marque-page, en lisant) ;
  `GET /api/story/{slug}?withGraph=true` réservé à l'auteur. `GET` / `DELETE` des marque-pages restent (bibliothèque).
- **Lecture sans compte** permise : état de lecture chiffré et authentifié par le serveur, gardé dans le navigateur ; invitation
  « Progression gardée sur cet appareil · Se connecter » dans la barre et sur l'écran de titre. À la connexion, cette
  progression devient le marque-page du compte, sauf s'il en a déjà un sur l'histoire (celui du compte gagne).
- **Reprise directe** : avec un marque-page, la page s'ouvre directement ; écran de titre seulement pour une première
  lecture.
- **Hors ligne** : pas de lecture ni de marque-page local maintenant ; ce sera la lecture des romans téléchargés
  (premium, plus tard : marque-page local puis synchronisé). Un choix qui ne passe pas → toast « Connexion perdue,
  réessaie. ».
- **Sons** dans cette étape (règles de DESIGN « Médias »), avec un bouton « Couper le son » / « Activer le son »
  mémorisé sur l'appareil.
- Histoire non publiée (même pour son auteur) ou inconnue → introuvable (404) ; l'auteur testera depuis le studio.
- Hors de cette étape : compagnon, mode debug, « Fins découvertes ». Le lecteur du lab reste en place pour l'instant.

## Conséquences

Nouveau module `src/story/engine.ts` et `renderText` (`src/story/text.ts`) ; route `/api/read/{slug}` ; colonne
`bookmarks.taken` ; secret `READER_STATE_SECRET` (chiffrement des états sans compte) à poser en production. Suites
prévues : fins découvertes, mode debug et « Tester » du studio, compagnon, lecture hors ligne (premium).

## Règles à respecter

- Jamais de graphe, de condition brute, de branche non choisie d'un `{{si}}` ni de variable cachée dans une réponse
  au lecteur.
- Un état de lecture venu du navigateur n'est accepté que s'il vient du serveur (jeton chiffré et authentifié) ; sinon lecture au début.

## Références

docs/DESIGN.md « Lecteur », docs/API.yml `/api/read/{slug}`, docs/STORY-GRAPH.md « Lecture », ADR 0023, 0039
