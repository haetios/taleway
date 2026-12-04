# Taleway — Instructions agents IA

## Contexte projet

Plateforme de **romans interactifs** (histoires à choix multiples, graphe de nœuds). Stack : **Next.js 16 (App Router) + Drizzle ORM v1.0-rc + Supabase (auth + local dev) + PostgreSQL + Tailwind v4 + vitest**. Style visuel : **défini dans `docs/DESIGN.md`** (tokens dans `src/app/globals.css`, référence visuelle `/lab/taleway`) — utiliser les tokens Tailwind (`bg-surface`, `text-muted`, `rounded-md`, `h-control`…), jamais de couleurs en dur. Design-first : `docs/DB.dbml` (schéma BDD), `docs/API.yml` (contrat OpenAPI). Workflow : **TDD** — tests écrits AVANT le code par le subagent `test-writer` (vitest pour l'API, Playwright pour le front), puis `pnpm test` / `pnpm test:e2e` doivent être verts (voir « Organisation de l'équipe »).

**LIRE `AGENTS.md` (racine)** : régénéré par `next dev`, prévient que Next 16 a des breaking changes. **Toujours consulter `node_modules/next/dist/docs/`** avant d'écrire du code Next — APIs/déprecations divergent des habitudes.

## Arborescence (où chercher)

```
.claude/agents/        test-writer.md, test-reviewer.md, code-reviewer.md (rôles TDD)
.github/workflows/     ci.yml (vitest + Playwright, variables RATE_LIMIT_*)
docs/                  DESIGN.md (style + spec des pages), API.yml (contrat OpenAPI), DB.dbml (schéma BDD),
                       STORY-GRAPH.md (format du graphe v1, intégrité, diagnostics, import Twine prévu)
drizzle/               historique généré par `pnpm db:gen`
scripts/               gen-icons.ts (registre d'icônes), db-clean.ts (`pnpm db:clean`), test-prod.ts (`pnpm test:prod`)
supabase/              config.toml (auth OTP, gabarits, double confirmation email), templates/*.html
src/
  app/
    layout.tsx         layout racine (polices, ToastProvider) ; not-found.tsx = 404 générique (remet Header/Footer)
    (client)/          pages du site, layout.tsx (Header, <main>, Footer) : page.tsx (accueil/catalogue), auth/, settings/,
                       author/[username]/ (servie à /@pseudo), library/, legal/ privacy/ terms/, studio/ (Mes histoires),
                       read/[slug]/ (« Bientôt »)
    (studio)/          pleine fenêtre, sans header/footer : studio/[slug]/ (canevas)
    api/               route.ts REST : auth/ (OTP, verify, profile, logout, oauth, callback), story/, story/[slug]/,
                       profile/ ([id], settings, email, email/verify, stories), bookmark/, bookmark/[slug]/
    lab/               vitrines : /lab/ui (composants), /lab/taleway (référence visuelle), /lab/story (prototype studio/lecteur)
  components/
    ui/                composants génériques (Button, Field, Input, OtpInput, Card, Modal, Toast, Icon…)
    layout/            Header (+ HeaderFrame, menu mobile, recherche, compte), Footer, Logo, ComingSoon
    auth/              AuthFlow (e-mail → code → pseudo, OAuth)
    catalog/           accueil : Catalog (serveur), StoryGrid (scroll infini), StoryCard
    settings/          /settings : SettingsNav, ProfileCard, EmailCard, DangerZone
    library/           /library : LibraryList (cartes, « Retirer » + modale)
    studio/            NewStoryButton (/studio) ; canvas/ : StudioEditor (xyflow), nodes, edges, flow (graphe ↔ xyflow),
                       useAutosave, useHistory, SaveStatus
    legal/             LegalPage (gabarit des pages légales, adresse de contact, date de mise à jour)
  proxy.ts             /@pseudo → /author/[username] (pseudo vérifié ici : vrai 404 si inconnu)
  db/                  index.ts (client Drizzle), schema.ts (tables, enums)
  lib/                 api-client (front), supabase (clients serveur/admin, cookies), session (getCurrentUser),
                       responses (problem+json), rate-limit, search-query (?q=), story-categories, author-href,
                       user-messages (erreurs UI communes), cn…
  services/            logique métier : story-catalog, story-edition, own-stories, account-settings, email-change, author-profile, library
  story/               moteur du graphe (pur, serveur + client) : format, schema (zod), create, diagnostics, edit, describe
  validations/         rules/ (règles zod atomiques), schemas/ (composites)
  types/               types partagés (story-without-graph)
tests/
  unit/  integration/  e2e/ (+ e2e/helpers)  helpers/ (auth, http, mailpit, db)
TODO.md                roadmap du PO — ne jamais modifier
```

## Organisation de l'équipe (rôles) — TDD

- **PO / CEO (humain)** : décide du produit, valide, **seul à commiter**. Donne le feu vert étape par étape : une étape = une demande → tests → code → review → commit du PO → étape suivante.
- **Lead dev (session principale, Opus, effort high)** : React/Next expérimenté. Code propre, maintenable, documenté (un autre dev doit pouvoir reprendre). **Doit demander au PO** (AskUserQuestion) dès qu'un point produit/UX est flou, contradictoire ou absent de `docs/DESIGN.md` — ne pas trancher seul une question produit. Peut et doit contester une demande qui semble incohérente. Ne modifie pas les tests du test-writer pour les faire passer (sauf erreur de test avérée, signalée au code-reviewer).
- **Test-writer (subagent `test-writer`, Sonnet, effort high)** : `.claude/agents/test-writer.md`. Écrit les tests **avant** l'implémentation, d'après la demande du PO (sans lire le code en cours). N'écrit que dans `tests/`.
- **Test-reviewer (subagent `test-reviewer`, Sonnet, effort medium)** : `.claude/agents/test-reviewer.md`. Relit les tests seuls **avant tout code** : couverture de la demande et de la spec, faux positifs, déterminisme, rouges pour la bonne raison. Lecture seule.
- **Code-reviewer (subagent `code-reviewer`, Opus, effort medium)** : `.claude/agents/code-reviewer.md`. Review finale : conformité à la demande, bugs, concurrence, conventions, **passage des tests** (non affaiblis). Lecture seule.

### Boucle de travail (obligatoire pour toute modification de code)

1. **Clarifier** : reformuler la demande ; questions au PO si besoin, avant tout test/code.
2. **Tests d'abord** : lancer `test-writer` (`model: sonnet`, `effort: high`) avec la **demande du PO citée mot pour mot** + les décisions de clarification. Front → Playwright (`tests/e2e/`), API → vitest (`tests/integration/`), fonctions pures → vitest (`tests/unit/`). Vérifier que les tests sont **rouges** pour la bonne raison.
2bis. **Review des tests seuls** (décision PO 2026-12-02) : lancer `test-reviewer` (`model: sonnet`, `effort: medium`) sur les tests uniquement, **avant de coder** (couverture de la demande, pertinence, déterminisme, rouges pour la bonne raison). REFUSÉ → le test-writer corrige (SendMessage), puis nouvelle review des tests (SendMessage au même test-reviewer). On ne code que sur des tests APPROUVÉS. **Maximum 3 refus** (voir 6).
3. **Implémenter** jusqu'au vert + synchro docs (`docs/API.yml`, `DB.dbml`, `DESIGN.md`, `CLAUDE.md`, `ci.yml`).
4. **Auto-vérifier** : `npx tsc --noEmit -p .`, `pnpm -s lint <chemins>`, `pnpm test`, `pnpm test:e2e` (ou `pnpm test:prod` : mêmes suites sur build de prod, référence en cas de doute sur `next dev`). **Après chaque passage de tests : `pnpm db:clean`** (décision PO 2026-12-03).
5. **Review finale** (code + tests) : lancer `code-reviewer` (`model: opus`, `effort: medium`) avec la demande du PO citée, le résumé du changement, les fichiers (code + tests) et les résultats des tests.
6. **Itérer** : tant que le verdict est **REFUSÉ** (au moins un critère ❌ de la checklist), corriger puis relancer la review (SendMessage au même code-reviewer pour garder le contexte). Point d'un reviewer jugé erroné → justification preuves à l'appui au tour suivant ; désaccord persistant, test contestable ou contradiction avec la demande → **arbitrage du PO**. **Plafond (décision PO 2026-12-02) : 3 cycles refus/correction maximum par review** (tests seuls et review finale, comptés séparément) : au 3ᵉ REFUSÉ, on s'arrête et on demande l'arbitrage du PO (points restants, avis du lead dev) au lieu de relancer. Les 🟡 (hors checklist) ne déclenchent jamais de nouveau cycle.
7. **Présenter au PO** : uniquement après **APPROUVÉ** — résumé, tests ajoutés, points de review traités/écartés, limites, message de commit proposé. Puis attendre le feu vert.

Agent créé en cours de session (type pas encore chargé) → lancer un agent `general-purpose` avec `model`/`effort` ci-dessus en lui demandant d'appliquer le fichier `.claude/agents/<nom>.md`.

## Règles de travail

- **Ne JAMAIS modifier `TODO.md`** — il appartient au PO.
- **Ne jamais faire les commits** (ni `git add`/`stash`/`reset`) : l'agent propose un message de commit, le PO commit lui-même.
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
- **Catalogue (accueil)** : recherche `?q=` parsée par `parseSearchQuery` / réécrite par `withCategory` / `searchHref` (`src/lib/search-query.ts`, module neutre) ; requête dans `services/story-catalog.ts` (`listPublishedStories`, partagé par `GET /api/story` et la page) ; libellés FR des catégories dans `src/lib/story-categories.ts`. Listes paginées : `s200(data, meta)` → `{ data, meta }`, lues côté client via `api()` (`result.meta`).
- **Compte (`/settings`)** : lecture des paramètres = `getAccountSettings(user)` (`services/account-settings.ts`, partagé par `GET /api/profile/settings` et la page) ; changement d'email = `updateUser({ email })` puis `verifyOtp({ type: 'email_change' })` par adresse (`services/email-change.ts`, `user.new_email` = adresse en attente). Suppression du compte : toutes ses histoires supprimées + `clearSessionCookies()` (`src/lib/supabase.ts`).
- **Page auteur** : lien = `authorHref(pseudo)` (`src/lib/author-href.ts` → `/@pseudo`) ; `src/proxy.ts` réécrit vers `/author/[username]` après avoir vérifié le pseudo (sinon `/author/auteur-introuvable`, 404 réel) et redirige `/author/{pseudo}` (accès direct) vers `/@pseudo`. Grille réutilisée : `StoryGrid` avec `filters={{ authors: [id] }}` et `showAuthor={false}`.
- **Bibliothèque (`/library`)** : `listLibrary(profileId)` (`services/library.ts`, partagé par `GET /api/bookmark` et la page) = marque-pages sur histoires publiées, tri `bookmarks.updatedAt` desc ; l'upsert de `POST /api/bookmark` pose `updatedAt = now()` (date de dernière lecture). Dates formatées côté serveur (fuseau fixe), passées en chaîne au composant client.
- **Pages légales** : `LegalPage` / `LegalSection` / `ContactLink` (`src/components/legal/LegalPage.tsx`) ; date de mise à jour et adresse de contact centralisées dans ce fichier. Tout nouveau prestataire ou traitement de données → mettre à jour `/privacy`.
- **Session côté affichage** : `getCurrentUser()` (`src/lib/session.ts`) → `{ id, username | null }` ou null, à appeler dans un Server Component sous `<Suspense>` (cacheComponents). Après login/logout côté client : `router.refresh()` pour re-rendre le header.
- **Graphe d'histoire** : spec `docs/STORY-GRAPH.md`, code `src/story/` (pur : ni React ni base). `graphRule` = `storyGraphSchema` (forme + intégrité → 400 ; clés inconnues retirées). Nouvelle histoire = `createStoryGraph()` (Début seul). Publication : `diagnose()` vide obligatoire, contrôlée dans `editOwnStory` (`services/story-edition.ts`, transaction + `FOR UPDATE`, état résultant) → 409. Tests : fixtures `tests/helpers/story-graph.ts` (publier = envoyer `publishableGraph()` avec `status`).
- **Studio** : `/studio` = `listOwnStories` (`services/own-stories.ts`, partagé avec `GET /api/profile/stories`) ; canevas `/studio/[slug]` = `getStudioStory` (propriétaire, non archivée ; graphe illisible → `createStoryGraph()`). Le canevas garde l'état dans les nœuds/liens xyflow, en dérive le graphe (`toGraph`) et passe par `@/story/edit` (`createNode`, `connect`, `removeElements`) pour toute modification ; sauvegarde = `useAutosave` (PUT ~1 s, une requête à la fois). Nom accessible d'un nœud = `ariaLabel` xyflow (« Page Nouvelle page »), poignées « Entrée » / « Sortie ».

## Erreurs rencontrées & fixes (ne pas reproduire)

1. **500 sans body** = exception avant les branches d'erreur. Causes vues : variable d'env `undefined` (mismatch nom : `.env` = `PUBLISHABLE_KEY`, code = `...`), table absente (reset sans migration), `db.select(username)` (string au lieu de colonne Drizzle).
2. **`pnpm db:reset` vide TOUT** (`supabase stop --no-backup`, base ET comptes auth) puis repousse le schéma par `drizzle-kit push` : sessions et comptes de test perdus. Pour un simple changement de config Supabase : `pnpm db:stop` + `pnpm db:start` (données conservées).
3. **drizzle-kit en shell non-TTY** (agent/CI) : prompts interactifs échouent. `push` demande "create or rename table" pour TOUTES les tables Supabase (`auth.*`, `realtime.*`) → configurer `schemaFilter: ['public']` dans `drizzle.config.ts`.
4. **Magic link persistant** : templates par défaut Supabase → surcharger `[auth.email.template.confirmation]` **ET** `[auth.email.template.magic_link]` dans `supabase/config.toml` avec `{{ .Token }}` (pas `.Code` ni `.ConfirmationURL`), redémarrage complet (`stop`+`start`), pas `restart`.
5. **Port 8000 = gateway Kong Supabase**. L'app Next = :3000. Mailpit = :54324 (`http://127.0.0.1:54324`, API REST `/api/v1/`).
6. **Requête « sans session » authentifiée par erreur** : un client qui rejoue les cookies reçus (cookie jar) envoie la session. Playwright : `page.request` partage les cookies de la page → contexte neuf (`playwright.request.newContext()`) pour un appel anonyme ou un autre utilisateur.
7. **JSON trailing comma** interdit dans un body : `parseJsonBody` renvoie 400 (avant le helper : 500 nu, cf. n°13).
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

25. **supabase-js en prérendu → "unstable value `Date.now()`"** (header, route `/`) : même sous `<Suspense>`, le prefetch runtime (`partialPrefetching`) fournit les cookies mais interdit l'heure. Fix : `await connection()` avant toute lecture de session (`getCurrentUser`). Idem `new Date()` dans un composant prérendu → `'use cache'` + `cacheLife` (année du footer). Idem requête Drizzle dans un Server Component (le driver postgres appelle `Math.random()`) → `await connection()` avant la requête, même après `await searchParams` (catalogue de l'accueil).

26. **Fonction exportée d'un module `'use client'` appelée depuis un Server Component** → 500 « Attempted to call X() from the server but X is on the client » (seulement dans l'état qui rend ce composant serveur : ici menu mobile connecté). Fix : helpers partagés serveur/client dans un module neutre (ex. `nav-link-classes.ts`), jamais dans un fichier `'use client'`.

27. **Dev : « Could not validate `instant` » sur `/` et `/auth`** (« This segment was dropped from rendering » ou « a Client Component in a parent segment prevented the page from rendering »), même avec un root layout vidé = état corrompu d'un `next dev` lancé depuis des heures (bascule après une recompilation de 15 s, puis ~92 % des `GET /` en erreur ; déclencheur non reproduit). Serveur relancé : 100 % des validations passent (41/41 pendant `pnpm test:e2e`), code inchangé. Fix : redémarrer `pnpm dev` (sinon `rm -rf .next`) avant de chercher dans le code ; diagnostic : `NEXT_PRIVATE_DEBUG_VALIDATION=1 pnpm dev` (✅/❌ par profondeur de navigation). Ne pas masquer par `export const instant = false`.

28. **Changement d'email validé dès le 1er code malgré `double_confirm_changes = true`** : GoTrue n'applique la double confirmation que si `[auth.email] enable_confirmations = true` (sinon « autoconfirm » → `verifyOtp({ type: 'email_change' })` change l'adresse au premier code). Fix : `enable_confirmations = true` (= défaut Supabase hébergé, sans effet sur la connexion par code), redémarrage `db:stop` + `db:start`. Attention : la ligne `enable_confirmations` de `[auth.sms]` doit rester `false`.
29. **401 en test d'intégration après un changement d'email** : session > ~3180 octets → `@supabase/ssr` découpe le cookie (`sb-…-auth-token.0`, `.1`) ; renvoyer `headers.get('set-cookie')` brut comme en-tête `Cookie` casse le 2ᵉ morceau. Fix : reconstruire l'en-tête depuis `getSetCookie()` (paires `nom=valeur` jointes par `; `).

30. **`notFound()` sous Cache Components → statut 200** : appelé pendant la requête (après `await params` ou une lecture de base), il arrive après l'envoi du shell, la page 404 est rendue avec un statut 200. Fix : vérifier l'existence dans `src/proxy.ts` et réécrire vers une page qui appelle `notFound()` au prérendu (statut 404 conservé) ; cette page a `export const instant = false` (elle ne rend jamais rien).
31. **E2E qui expirent en série (`POST /api/auth` 16 s, `GET /settings` 18 s) après des heures de `next dev`** : process `next-server` à ~2,6 Go, tout ralentit. Fix : redémarrer `pnpm dev` avant de chercher une régression (même famille que n°27).
32. **Tests e-mail E2E qui expirent en suite complète** (« Envoyer les codes » encore en chargement après 10 s) : avec ~7 workers Playwright, GoTrue local (envoi des mails) et `next dev` saturent. Fix : `workers: 4` dans `playwright.config.ts` (80/80, plus rapide). Ne pas augmenter les timeouts des tests.
33. **Faille double confirmation d'email** : GoTrue compte DEUX validations du MÊME code comme la double confirmation (verify(nouvelle) ×2 → adresse changée sans le code de l'adresse actuelle). Fix : `profiles.email_change_confirmed` + réservation atomique (`claimSide`, services/email-change.ts) → 409 si l'adresse est déjà confirmée ; remis à null à chaque nouvelle demande et à l'aboutissement.
34. **`next build` → « Cannot read properties of null (reading 'useContext') » sur `/_global-error`** : `NODE_ENV=development` hérité (`tsx --env-file=.env` charge le `NODE_ENV` de `.env`). Fix : ne pas passer `--env-file` aux scripts qui lancent `next` ; Next charge `.env` lui-même.
35. **`tsc` : « Cannot find module '…/[id]/page.js' » dans `.next/types/validator.ts` après suppression/renommage d'une route** : types de routes d'un ancien `next build`. Fix : `npx next typegen` (régénère les types), pas de modification du code.
36. **Retour arrière (« Précédent ») sur une page quittée par `router.push` → modale encore ouverte, bouton en chargement, liste périmée** : Next 16 conserve l'état et le rendu des pages visitées (Activity). Fix : remettre l'état local à zéro (modale fermée) et `router.refresh()` AVANT `router.push(...)` (`NewStoryButton`).

## Entretien de ce fichier (rôle de l'agent)

- **Mise à jour immédiate** : dès qu'une erreur nouvelle est rencontrée et résolue (cause racine + fix en une ligne), l'agent l'ajoute à "Erreurs rencontrées & fixes" — pas le développeur.
- **Après tout changement de convention** (handler, validation, test), refléter la convention dans "Conventions code".
- **Format** : une ligne = un fait vérifié. Pas de prose, pas de "peut-être". Si une info devient fausse (version changée, API retirée), la corriger ou la supprimer — jamais laisser traîner du périmé.
- **Style des réponses** : concis et clair en permanence (minimiser les tokens). Revues (test-reviewer, code-reviewer) = checklist binaire ✅/❌ (critères T1–T10 / C1–C16 dans `.claude/agents/`) ; REFUSÉ seulement si un critère est ❌ avec preuve ; remarques 🟡 non bloquantes.

## Commandes

```
pnpm dev          # next dev :3000 (prérequis tests)
pnpm redis:up     # Redis local (docker compose) — rate limits, prérequis tests
pnpm db:start     # supabase local (db :54322, API :54321, studio :54323, mailpit :54324)
pnpm db:reset     # recrée tout (supabase stop/start) + drizzle-kit push (schéma depuis schema.ts) + purge auth.users (sessions invalidées)
pnpm db:gen       # drizzle-kit generate → historique versionné dans drizzle/ (le schéma est appliqué par push)
pnpm test         # vitest run (intégration : tests/integration/)
pnpm test:watch
pnpm test:e2e     # playwright test (tests/e2e/, Chromium) — mêmes prérequis que pnpm test
pnpm test:prod    # next build + next start :3001 + vitest + Playwright (comme la CI)
pnpm db:clean     # supprime comptes @taleway.dev + leurs histoires (base locale uniquement) — après chaque passage de tests
pnpm icons:gen    # régénère src/components/ui/icons.generated.ts depuis scripts/gen-icons.ts
```

## Tests (patterns)

- **E2E front (Playwright)** : `tests/e2e/*.spec.ts`, config `playwright.config.ts` (pas de `webServer` : `pnpm dev` déjà lancé). Sélecteurs accessibles (`getByRole`/`getByLabel`), tailles d'écran via `page.setViewportSize`, connexion via l'API + Mailpit dans le contexte du navigateur. CI : job après `pnpm test` (`playwright install --with-deps chromium`).

- Helpers : `tests/helpers/mailpit.ts` — `clearMailpit()`, `getOtpCode(email)` (poll `/api/v1/search` + regex `\d{6}`).
- Gabarit `tests/integration/auth.test.ts` : POST JSON util, extraction cookie `set-cookie` (nom `sb-...`), circuit complet (signup → code Mailpit → verify → session → profil → conflit).
- Chaque ressource = un fichier test, cycle de vie enchaîné (create → read → update → delete → 404).
