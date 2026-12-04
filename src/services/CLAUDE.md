# Services métier (`src/services/`)

Logique extraite des handlers, partagée par la route d'API et la page serveur. Toute écriture : `.where(and(...))` sur l'id propriétaire (erreur n°15, `src/db/CLAUDE.md`).

## Par fonctionnalité
- **Catalogue (accueil)** : recherche `?q=` parsée par `parseSearchQuery` / réécrite par `withCategory` / `searchHref` (`src/lib/search-query.ts`, module neutre) ; requête dans `services/story-catalog.ts` (`listPublishedStories`, partagé par `GET /api/story` et la page) ; libellés FR des catégories dans `src/lib/story-categories.ts`. Listes paginées : `s200(data, meta)` → `{ data, meta }`, lues côté client via `api()` (`result.meta`).
- **Compte (`/settings`)** : lecture des paramètres = `getAccountSettings(user)` (`services/account-settings.ts`, partagé par `GET /api/profile/settings` et la page) ; changement d'email = `updateUser({ email })` puis `verifyOtp({ type: 'email_change' })` par adresse (`services/email-change.ts`, `user.new_email` = adresse en attente). Suppression du compte : toutes ses histoires supprimées + `clearSessionCookies()` (`src/lib/supabase.ts`).
- **Bibliothèque (`/library`)** : `listLibrary(profileId)` (`services/library.ts`, partagé par `GET /api/bookmark` et la page) = marque-pages sur histoires publiées, tri `bookmarks.updatedAt` desc ; l'upsert de `POST /api/bookmark` pose `updatedAt = now()` (date de dernière lecture). Dates formatées côté serveur (fuseau fixe), passées en chaîne au composant client.
- **Graphe d'histoire** : spec `docs/STORY-GRAPH.md`, code `src/story/` (pur : ni React ni base). `graphRule` = `storyGraphSchema` (forme + intégrité → 400 ; clés inconnues retirées). Nouvelle histoire = `createStoryGraph()` (Début seul). Publication : `diagnose()` vide obligatoire, contrôlée dans `editOwnStory` (`services/story-edition.ts`, transaction + `FOR UPDATE`, état résultant) → 409. Tests : fixtures `tests/helpers/story-graph.ts` (publier = envoyer `publishableGraph()` avec `status`).
- Studio : `listOwnStories` / `getStudioStory` (`own-stories.ts`, voir `src/components/studio/CLAUDE.md`).

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

11. **FK `stories.profile_id` → 500 nu** : un utilisateur auth sans fiche `profiles` (OTP vérifié mais `POST /auth/profile` jamais fait) fait planter tout insert lié. Flux complet requis : auth → verify → **profile** → stories. Considérer un trigger `on_auth_user_created`.
33. **Faille double confirmation d'email** : GoTrue compte DEUX validations du MÊME code comme la double confirmation (verify(nouvelle) ×2 → adresse changée sans le code de l'adresse actuelle). Fix : `profiles.email_change_confirmed` + réservation atomique (`claimSide`, services/email-change.ts) → 409 si l'adresse est déjà confirmée ; remis à null à chaque nouvelle demande et à l'aboutissement.
