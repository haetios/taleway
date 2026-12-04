# Tests (`tests/`)

Rôles et boucle TDD : `CLAUDE.md` racine et `.claude/agents/`. Pourquoi : ADR 0008 (TDD), 0013 (build de prod, `db:clean`), 0032 (tests rapides).

## Règles
- Tests **idempotents** : identifiants uniques par run (`Date.now()`), car la base est réelle et partagée entre les runs. Jamais d'email/username fixes dans les tests d'écriture.
- Tests : couvrir les **comportements** (statuts 201/400/401/403/404/409, cas limites métier), pas chaque champ manquant (un seul cas de validation suffit — même chemin zod).
- Un seul passage de tests à la fois (erreur n°37) ; `pnpm db:clean` après chaque passage ; passe complète = `pnpm test:prod` (ciblage : `pnpm test:prod -- tests/e2e/x.spec.ts -g "…"`).

## Patterns
- **E2E front (Playwright)** : `tests/e2e/*.spec.ts`, config `playwright.config.ts` (pas de `webServer` : `pnpm dev` déjà lancé). Sélecteurs accessibles (`getByRole`/`getByLabel`), tailles d'écran via `page.setViewportSize`, connexion via l'API (code OTP de `tests/helpers/otp.ts`) dans le contexte du navigateur. CI : job après `pnpm test` (`playwright install --with-deps chromium`).
- Helpers : connexion = `tests/helpers/otp.ts` (`createUserOtp` : code OTP par l'API admin Supabase, sans e-mail) via `login` / `loginWith` (`tests/e2e/helpers/auth.ts`) et `createTestUser` (`tests/helpers/auth.ts`) ; vrai parcours e-mail (`createTestUser(prefix, { viaEmail: true })`, `tests/helpers/mailpit.ts` : `getOtpCode`, `getNewOtpCode`) seulement pour les tests de connexion et de changement d'adresse. Graphes : `tests/helpers/story-graph.ts` (publier = `publishableGraph()` avec `status`) ; studio : `tests/e2e/helpers/studio.ts`, `panel.ts`.
- Gabarit `tests/integration/auth.test.ts` : POST JSON util, extraction cookie `set-cookie` (nom `sb-...`), circuit complet (signup → code Mailpit → verify → session → profil → conflit).
- Chaque ressource = un fichier test, cycle de vie enchaîné (create → read → update → delete → 404).

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

6. **Requête « sans session » authentifiée par erreur** : un client qui rejoue les cookies reçus (cookie jar) envoie la session. Playwright : `page.request` partage les cookies de la page → contexte neuf (`playwright.request.newContext()`) pour un appel anonyme ou un autre utilisateur.
8. **Vite warning** ESM/CJS dans vitest.config.ts : bénin, ou `"type": "module"` dans package.json.
14. **Rate limit (Redis + `rate-limiter-flexible`)** : `src/lib/rate-limit.ts` (limiters par endpoint, `RATE_LIMIT_*` en env). 429 + header `Retry-After` (vrai délai via `msBeforeNext`). Local : Redis via `docker compose up -d redis` (`REDIS_URL`). Prod : Upstash (même client). **Compteurs persistés entre les runs de tests** — users uniques par run obligatoires pour les tests à limite basse ; `redis-cli flushall` pour repartir à zéro en cas de pollution.
17. **`clearMailpit()` dans un test + fichiers parallèles = race** : vitest exécute les 5 fichiers ensemble ; un `clearMailpit()` de `beforeAll` (auth.test.ts) efface les OTP en vol des autres suites → échec flaky "Aucun code OTP reçu". Fix : jamais de clearMailpit par-fichier ; emails uniques par run suffisent (avant-clearMailpit dans auth.test.ts supprimé le 2026-10-26).
29. **401 en test d'intégration après un changement d'email** : session > ~3180 octets → `@supabase/ssr` découpe le cookie (`sb-…-auth-token.0`, `.1`) ; renvoyer `headers.get('set-cookie')` brut comme en-tête `Cookie` casse le 2ᵉ morceau. Fix : reconstruire l'en-tête depuis `getSetCookie()` (paires `nom=valeur` jointes par `; `).
32. **Tests e-mail E2E qui expirent en suite complète** (« Envoyer les codes » encore en chargement après 10 s) : avec ~7 workers Playwright, GoTrue local (envoi des mails) et `next dev` saturent. Fix : `workers: 4` dans `playwright.config.ts` (80/80, plus rapide). Ne pas augmenter les timeouts des tests.
38. **429 GoTrue `over_email_send_rate_limit` (« request this after 0 seconds ») sur `POST /api/auth` juste après la création d'un utilisateur de test** : `admin.generateLink({ type: 'magiclink' })` (helper `createUserOtp`) pose `recovery_sent_at` → une demande de code par e-mail du même compte dans la seconde (`max_frequency = "1s"`) est refusée. Fix : les tests du vrai parcours e-mail créent leurs comptes par `createTestUser(prefix, { viaEmail: true })` (POST /api/auth + Mailpit).
