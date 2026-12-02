# Taleway — Instructions agents IA

## Contexte projet

Plateforme de **romans interactifs** (histoires à choix multiples, graphe de nœuds). Stack : **Next.js 16 (App Router) + Drizzle ORM v1.0-rc + Supabase (auth + local dev) + PostgreSQL + Tailwind v4 + vitest**. Style visuel : **défini dans `docs/DESIGN.md`** (tokens dans `src/app/globals.css`, référence visuelle `/lab/taleway`) — utiliser les tokens Tailwind (`bg-surface`, `text-muted`, `rounded-md`, `h-control`…), jamais de couleurs en dur. Design-first : `DB.dbml` (schéma BDD), `docs/API.yml` (contrat OpenAPI). Workflow : **TDD** — écrire les tests vitest AVANT le handler, puis `pnpm test` doit être vert.

**LIRE `AGENTS.md` (racine)** : régénéré par `next dev`, prévient que Next 16 a des breaking changes. **Toujours consulter `node_modules/next/dist/docs/`** avant d'écrire du code Next — APIs/déprecations divergent des habitudes.

## Règles de travail

- **Ne JAMAIS modifier `TODO.md`** — il appartient au développeur.
- **Ne jamais faire les commits** : l'agent propose un message de commit, le développeur commit lui-même.
- **Après TOUT changement d'API/route** : `pnpm test` (les tests tapent le dev server sur :3000 + Supabase local). Prérequis : `next dev` lancé, `pnpm db:start` fait.
- **Synchro docs/tests/ci = responsabilité de l'agent** : après tout changement de route/handler/schéma, l'agent DOIT vérifier et mettre à jour `docs/API.yml` (contrat OpenAPI : paths, statuts, schemas) et `DB.dbml` (si le schéma BDD bouge). Idem pour la ci.yml et les tests : un nouveau comportement = un test qui le couvre ; un comportement changé = le test ajusté. Ne jamais laisser code, docs et tests diverger — c'est l'agent qui vérifie cette synchronisation à chaque changement, pas le développeur.
- **Après tout changement de `src/db/schema.ts`** : `pnpm db:gen` (historique versionné dans `drizzle/`) — le schéma est appliqué par `drizzle-kit push` (`pnpm db:push` ou `pnpm db:reset`), PAS par des SQL copiés dans supabase (dossier migrations supprimé, workflow à une seule source de vérité).
- Tests **idempotents** : identifiants uniques par run (`Date.now()`), car la base est réelle et partagée entre les runs. Jamais d'email/username fixes dans les tests d'écriture.
- REST : méthodes HTTP = verbes. Un fichier `route.tsx` par ressource, exports GET/POST/PUT/DELETE dedans. Pas d'URL `/create|/delete|/edit`. Logique métier extraite dans `services/` si le handler grossit.
- Tests : couvrir les **comportements** (statuts 201/400/401/403/404/409, cas limites métier), pas chaque champ manquant (un seul cas de validation suffit — même chemin zod).

## Conventions code

- Handler = valider (zod `safeParse`) → auth (`getUser()`) → service → réponse. Erreurs en **problem+json** : `{ title, status, detail }` (singulier `detail`).
- **zod v4** : `safeParse`/`parse` — PAS `validate`/`validateAsync` (ça, c'est Yup).
- **Auth** : session via cookies `@supabase/ssr` (`src/lib/supabase.ts`). Écritures → `supabase.auth.getUser()` (revalide côté serveur), jamais `getSession()`. Relayage erreurs GoTrue : `isAuthApiError(error) && error.status < 500` → relayer le statut (400/401/403/429) ; sinon 500 générique (jamais `error.message` brut au client, `console.error` côté serveur).
- **Drizzle v1.0-rc** (≠ 0.x !) : pas d'export `drizzle` racine — driver explicite (`drizzle-orm/postgres-js`). `timestamp()` modes : `'date'` (défaut, JS Date) | `'string'` — `timestamp_ms` n'existe plus. Colonnes snake_case explicites (`uuid('profile_id')`) ou `snakeCase.table()`. `extraConfig` de `pgTable` = **tableau**, pas objet : `(t) => [uniqueIndex().on(...)]`. Select : `db.select({ col: table.col })` — JAMAIS une string/variable brute à la place de l'objet colonne (erreur 500 silencieuse).
- Auth passwordless : **OTP par email** (code 6 chiffres), pas de mot de passe, pas de magic link. `signInWithOtp({ email, options: { shouldCreateUser: true } })` → `verifyOtp({ email, token, type: "email" })`. `profiles.id` = `auth.users.id` (l'id vient de la session, pas de `defaultRandom`).
- Validation : règles dans `src/validations/rules/` (atomiques, réutilisées), schemas composites dans `src/validations/schemas/`. Mono-champ → cast étroit inline + règle atomique (`(body as { x?: string }).x`) ; multi-champs → schema composite dans `schemas/`.
- **Composants UI** : `src/components/ui/` (exports nommés, vitrine `/lab/ui`). Classes via `cn()` (`src/lib/cn.ts`), teintes sémantiques via `toneStyle(tone)` + `var(--tone)`. Icônes : `<Icon name>` typé (SVG embarqués, pas d'`@iconify/react` → pas d'appel réseau) ; nouvelle icône = `scripts/gen-icons.ts` + `pnpm icons:gen`. Contrôles de formulaire dans `<Field label hint error>` (id/aria reliés par contexte). `'use client'` uniquement si hook/contexte (Field, Input, OtpInput, Modal, Toast) ; `useToast()` dispo partout (`ToastProvider` dans le layout racine).
- **Appels API côté front** : `api(path, { method, body })` (`src/lib/api-client.ts`) — ne lève jamais, renvoie `{ ok, status, data, detail, retryAfter }`. Messages utilisateur en français choisis selon `status` (le `detail` de l'API est en anglais, pour le debug) ; validation client = mêmes règles zod (`src/validations/rules/`). Navigation vers une route handler qui redirige (OAuth) = `window.location.assign(new URL(...))`, pas le routeur client.
- **Session côté affichage** : `getCurrentUser()` (`src/lib/session.ts`) → `{ id, username | null }` ou null, à appeler dans un Server Component sous `<Suspense>` (cacheComponents). Après login/logout côté client : `router.refresh()` pour re-rendre le header.
- **`graphRule` = `z.json()` volontairement permissif** : le format du graphe sera défini par **xyflow (ReactFlow)** dans les pages "studio" — pas avant. Ne pas durcir la validation tant que le studio n'est pas créé.

## Erreurs rencontrées & fixes (ne pas reproduire)

1. **500 sans body** = exception avant les branches d'erreur. Causes vues : variable d'env `undefined` (mismatch nom : `.env` = `PUBLISHABLE_KEY`, code = `...`), table absente (reset sans migration), `db.select(username)` (string au lieu de colonne Drizzle).
2. **`db:reset` vide la base** si aucune migration dans `supabase/migrations/` — le push ne suffit pas, il faut les migrations SQL.
3. **drizzle-kit en shell non-TTY** (agent/CI) : prompts interactifs échouent. `push` demande "create or rename table" pour TOUTES les tables Supabase (`auth.*`, `realtime.*`) → configurer `schemaFilter: ['public']` dans `drizzle.config.ts`.
4. **Magic link persistant** : templates par défaut Supabase → surcharger `[auth.email.template.confirmation]` **ET** `[auth.email.template.magic_link]` dans `supabase/config.toml` avec `{{ .Token }}` (pas `.Code` ni `.ConfirmationURL`), redémarrage complet (`stop`+`start`), pas `restart`.
5. **Port 8000 = gateway Kong Supabase**. L'app Next = :3000. Mailpit = :54324 (`http://127.0.0.1:54324`, API REST `/api/v1/`).
6. **REST Client cookie jar** : l'extension rejoue automatiquement les cookies reçus vers le même host — une requête "sans cookie" peut être authentifiée. Test no-cookie → host différent (`127.0.0.1` vs `localhost`) ou `rest-client.rememberCookiesForSubsequentRequests: false`.
7. **JSON trailing comma** interdit (les `.http` d'avec des `,` orphelines → 500).
8. **Vite warning** ESM/CJS dans vitest.config.ts : bénin, ou `"type": "module"` dans package.json.
9. **Zod `validateAsync` n'existe pas** : confusion Yup/zod (voir conventions).
10. **Username "" valide** si `usernameRule` sans `.min()` → insérer un NOT NULL bizarre. Règles : ajouter longueur min.
11. **FK `stories.profile_id` → 500 nu** : un utilisateur auth sans fiche `profiles` (OTP vérifié mais `POST /auth/profile` jamais fait) fait planter tout insert lié. Flux complet requis : auth → verify → **profile** → stories. Considérer un trigger `on_auth_user_created`.
12. **Route Handler : le contexte ne peut PAS être en 1er argument**. Next passe TOUJOURS le request en position 0 ; `DELETE({ params })` seul → `{ params }` déstructure le request → `params` undefined → 500 "Cannot destructure property". Le request inutilisé doit rester déclaré (`_request`) ou être omis avec le contexte aussi. Vérifié par tests (26/26).
13. **`request.json()` non attrapé = 500 nu** sur body non-JSON → helper `parseJsonBody` (`src/lib/parse-json-body.ts`) dans tous les handlers à body.
14. **Rate limit (Redis + `rate-limiter-flexible`)** : `src/lib/rate-limit.ts` (limiters par endpoint, `RATE_LIMIT_*` en env). 429 + header `Retry-After` (vrai délai via `msBeforeNext`). Local : Redis via `docker compose up -d redis` (`REDIS_URL`). Prod : Upstash (même client). **Compteurs persistés entre les runs de tests** — users uniques par run obligatoires pour les tests à limite basse ; `redis-cli flushall` pour repartir à zéro en cas de pollution.
15. **update() Drizzle SANS where = catastrophe** (toutes les rows touchées) — vu 3 fois (PUT story, POST bookmark, PUT settings). Toujours `.where(and(...))` contraint sur l'id propriétaire, même après un select de contrôle.
16. **Renommage de fichier de route (`.tsx`→`.ts`)** : le cache `.next` garde l'ancien module → 500 "Could not parse module, file not found" fantôme. Fix : `rm -rf .next` + redémarrer `pnpm dev`. Symptôme piège : des 500 en cascade sur des handlers sains, et des échecs OTP en série (les users ne se créent plus).
17. **`clearMailpit()` dans un test + fichiers parallèles = race** : vitest exécute les 5 fichiers ensemble ; un `clearMailpit()` de `beforeAll` (auth.test.ts) efface les OTP en vol des autres suites → échec flaky "Aucun code OTP reçu". Fix : jamais de clearMailpit par-fichier ; emails uniques par run suffisent (avant-clearMailpit dans auth.test.ts supprimé le 2026-10-26).
18. **`z.string().max(1)` ≠ `.min(1)`** : commit "custom zod error message" avait écrit `max(1)` pour interdire le vide → tout blurb non vide rejeté 400. Relire les rules après un changement de messages (tests intégration passés à travers : le 400 du PUT était caché par un skip en amont).
19. **Delete profile = user GoTrue d'abord, profil ensuite** : `admin.deleteUser` (SECRET_KEY) puis delete Drizzle. GoTrue `deleteUser` d'un user inexistant → `{ data: { user: null }, error: 404 "user_not_found" }` — relayer le statut réel, pas un 401 générique. Rate limit TOUJOURS sur `user.id` après auth (jamais sur l'id d'URL : sinon DoS du quota d'autrui). `signOut()` sur le client admin = no-op (session null, pas de cookies).
20. **CI + clés Supabase** : `supabase status -o env` expose `SECRET_KEY` (et `SERVICE_ROLE_KEY`) — à exporter pour tout endpoint admin (`SUPABASE_SECRET_KEY`). Les noms `RATE_LIMIT_*` de ci.yml doivent matcher `rate-limit.ts` exactement (`RATE_LIMIT_STORY` mort → `RATE_LIMIT_STORY_CREATION`, `RATE_LIMIT_DELETE` etc.).
21. **Env Supabase SANS `NEXT_PUBLIC_`** : les clients sont tous server-only (`cookies()`, admin) → variables `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_SECRET_KEY` (renommées le 2026-10-26, `.env` + `.env.example` + ci.yml). Repréfixer en `NEXT_PUBLIC_` UNIQUEMENT si un `createBrowserClient` apparaît (valeur alors inlinée dans le bundle navigateur — jamais pour la `SECRET_KEY`).
22. **OAuth server-side (discord/google) = PKCE via cookies du client SSR** : `@supabase/ssr` force `flowType: "pkce"` avec storage = cookies. `signInWithOAuth({ skipBrowserRedirect: true })` → le verifier est posé par `cookies().set` (joint automatiquement à la `NextResponse.redirect` sortante) ; au retour, `exchangeCodeForSession(code)` relit le verifier du cookie. GoTrue ne valide PAS les clés au départ (307 + `code_challenge` même sans clés) — seulement à l'échange : le relay d'erreur 4xx n'est donc pas couvrable par tests CI, le contrat testé = 307 + cookies verifier. Callback en erreur → redirection `/auth?error=...` (le navigateur ne lit pas un problem+json sur une 307).

23. **Tailwind : deux utilitaires concurrents dans un même `className` (pas de tailwind-merge)** → l'ordre de la feuille générée gagne, pas l'ordre des classes (`border-transparent` écrasait `border-border-strong`, `w-full` écrasait `w-11.5`). Fix : jamais deux classes du même rôle dans un composant — chaque variante/taille fournit la sienne (`controlClasses(invalid, null)` quand l'appelant fixe les dimensions).

24. **Effet de montage qui consomme l'URL (`?error=` + `history.replaceState`) rejoué par StrictMode (dev)** → 2ᵉ passage sans le paramètre, l'état est écrasé (alerte OAuth disparue). Fix : lire la valeur une seule fois dans un `useRef`, l'effet devient idempotent.

25. **supabase-js en prérendu → "unstable value `Date.now()`"** (header, route `/`) : même sous `<Suspense>`, le prefetch runtime (`partialPrefetching`) fournit les cookies mais interdit l'heure. Fix : `await connection()` avant toute lecture de session (`getCurrentUser`). Idem `new Date()` dans un composant prérendu → `'use cache'` + `cacheLife` (année du footer).

## Entretien de ce fichier (rôle de l'agent)

- **Mise à jour immédiate** : dès qu'une erreur nouvelle est rencontrée et résolue (cause racine + fix en une ligne), l'agent l'ajoute à "Erreurs rencontrées & fixes" — pas le développeur.
- **Après tout changement de convention** (handler, validation, test), refléter la convention dans "Conventions code".
- **Format** : une ligne = un fait vérifié. Pas de prose, pas de "peut-être". Si une info devient fausse (version changée, API retirée), la corriger ou la supprimer — jamais laisser traîner du périmé.
- **Style des réponses** : concis et clair en permanence (minimiser les tokens). Revues de code sous forme de tableau avec code couleur : 🟡 jaune (cosmétique), 🟠 orange (à corriger), 🔴 rouge (bug/bloquant).

## Commandes

```
pnpm dev          # next dev :3000 (prérequis tests)
pnpm db:start     # supabase local (db :54322, API :54321, studio :54323, mailpit :54324)
pnpm db:reset     # recrée tout (supabase stop/start) + drizzle-kit push (schéma depuis schema.ts) + purge auth.users (sessions invalidées)
pnpm db:gen       # drizzle-kit generate → copier migration.sql dans supabase/migrations/
pnpm test         # vitest run (intégration : tests/integration/)
pnpm test:watch
pnpm icons:gen    # régénère src/components/ui/icons.generated.ts depuis scripts/gen-icons.ts
```

## Tests d'intégration (patterns)

- Helpers : `tests/helpers/mailpit.ts` — `clearMailpit()`, `getOtpCode(email)` (poll `/api/v1/search` + regex `\d{6}`).
- Gabarit `tests/integration/auth.test.ts` : POST JSON util, extraction cookie `set-cookie` (nom `sb-...`), circuit complet (signup → code Mailpit → verify → session → profil → conflit).
- Chaque ressource = un fichier test, cycle de vie enchaîné (create → read → update → delete → 404).
- `.http` = brouillon manuel exploratoire (cookie jar !) ; vitest = contrat automatisé, déterministe.