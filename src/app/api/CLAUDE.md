# Routes d'API (`src/app/api/`)

Contrat : `docs/API.yml` (OpenAPI) — à mettre à jour dans la même étape que tout changement de route, statut ou schéma. Pourquoi : ADR 0003 (REST, problem+json, zod), 0005 (rate limit), 0006 (Supabase serveur).

## Conventions
- Handler = valider (zod `safeParse`) → auth (`getUser()`) → service → réponse. Erreurs en **problem+json** : `{ title, status, detail }` (singulier `detail`).
- REST : méthodes HTTP = verbes. Un fichier `route.tsx` par ressource, exports GET/POST/PUT/DELETE dedans. Pas d'URL `/create|/delete|/edit`. Logique métier extraite dans `services/` si le handler grossit.
- **Auth** : session via cookies `@supabase/ssr` (`src/lib/supabase.ts`). Écritures → `supabase.auth.getUser()` (revalide côté serveur), jamais `getSession()`. Relayage erreurs GoTrue : `isAuthApiError(error) && error.status < 500` → relayer le statut (400/401/403/429) ; sinon 500 générique (jamais `error.message` brut au client, `console.error` côté serveur).
- Auth passwordless : **OTP par email** (code 6 chiffres), pas de mot de passe, pas de magic link. `signInWithOtp({ email, options: { shouldCreateUser: true } })` → `verifyOtp({ email, token, type: "email" })`. `profiles.id` = `auth.users.id` (l'id vient de la session, pas de `defaultRandom`).
- Rate limit : `src/lib/rate-limit.ts` (un limiteur par action, `RATE_LIMIT_*` en env, noms identiques dans `ci.yml`) ; 429 + `Retry-After` ; clé = `user.id` APRÈS auth, jamais un id d'URL.
- Listes paginées : `s200(data, meta)` → `{ data, meta }`. Body JSON : toujours `parseJsonBody` (`src/lib/parse-json-body.ts`).
- Médias : `story/[slug]/media` (GET liste + quota, POST réserve l'envoi) et `story/[slug]/media/[id]` (PUT `{status:'ready'}` valide, DELETE supprime partout) — logique dans `services/story-media.ts`, rate limit `mediaUploadLimiter` (`RATE_LIMIT_MEDIA_UPLOAD`).
- Lecture : `read/[slug]` (POST, session facultative ; rate limit `readingLimiter` par `user.id`, sinon par IP `x-real-ip` / `x-forwarded-for`) — logique dans `services/reading.ts`. `bookmark` n'a plus de POST (405) ; `story/[slug]?withGraph=true` réservé à l'auteur (ADR 0040).
- Retour après connexion (ADR 0041) : `oauth/[provider]?next=` → cookie httpOnly `taleway-auth-next` (`AUTH_NEXT_COOKIE`, 10 min) relu, revalidé (`safeNext`, `src/lib/auth-next.ts`) et effacé par `callback`, qui le passe à `/auth?next=` ; jamais dans `redirectTo` (liste blanche d'URL de Supabase). 409 du lecteur : `detail` partagés avec le client (`READ_CONFLICT`, `src/lib/reading-errors.ts`).
- Après tout changement de route : `pnpm test` (intégration) — voir `tests/CLAUDE.md`.

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

1. **500 sans body** = exception avant les branches d'erreur. Causes vues : variable d'env `undefined` (mismatch nom : `.env` = `PUBLISHABLE_KEY`, code = `...`), table absente (reset sans migration), `db.select(username)` (string au lieu de colonne Drizzle).
7. **JSON trailing comma** interdit dans un body : `parseJsonBody` renvoie 400 (avant le helper : 500 nu, cf. n°13).
12. **Route Handler : le contexte ne peut PAS être en 1er argument**. Next passe TOUJOURS le request en position 0 ; `DELETE({ params })` seul → `{ params }` déstructure le request → `params` undefined → 500 "Cannot destructure property". Le request inutilisé doit rester déclaré (`_request`) ou être omis avec le contexte aussi. Vérifié par tests (26/26).
13. **`request.json()` non attrapé = 500 nu** sur body non-JSON → helper `parseJsonBody` (`src/lib/parse-json-body.ts`) dans tous les handlers à body.
19. **Delete profile = user GoTrue d'abord, profil ensuite** : `admin.deleteUser` (SECRET_KEY) puis delete Drizzle. GoTrue `deleteUser` d'un user inexistant → `{ data: { user: null }, error: 404 "user_not_found" }` — relayer le statut réel, pas un 401 générique. Rate limit TOUJOURS sur `user.id` après auth (jamais sur l'id d'URL : sinon DoS du quota d'autrui). `signOut()` sur le client admin = no-op (session null, pas de cookies).
22. **OAuth server-side (discord/google) = PKCE via cookies du client SSR** : `@supabase/ssr` force `flowType: "pkce"` avec storage = cookies. `signInWithOAuth({ skipBrowserRedirect: true })` → le verifier est posé par `cookies().set` (joint automatiquement à la `NextResponse.redirect` sortante) ; au retour, `exchangeCodeForSession(code)` relit le verifier du cookie. GoTrue ne valide PAS les clés au départ (307 + `code_challenge` même sans clés) — seulement à l'échange : le relay d'erreur 4xx n'est donc pas couvrable par tests CI, le contrat testé = 307 + cookies verifier. Callback en erreur → redirection `/auth?error=...` (le navigateur ne lit pas un problem+json sur une 307).
