# Taleway — Instructions agents IA

Plateforme de **romans interactifs** (histoires à choix, graphe de nœuds). Next.js 16 (App Router, Cache Components) + Drizzle v1.0-rc + Supabase (auth, Postgres) + Redis + Tailwind v4 ; vitest (API, fonctions pures) + Playwright (front). Réponses au PO : en français, concises.

## Aiguillage — lire AVANT de toucher

| Sujet | À lire |
|---|---|
| Une page, un écran, du style | `docs/DESIGN.md` (§5 = spec des pages) + `src/app/CLAUDE.md` / `src/components/CLAUDE.md` |
| Code Next (pages, layouts, routes) | `AGENTS.md` + `node_modules/next/dist/docs/` (Next 16 ≠ habitudes) |
| Une route d'API | `docs/API.yml` + `src/app/api/CLAUDE.md` |
| Base, schéma, Drizzle | `docs/DB.dbml` + `src/db/CLAUDE.md` |
| Logique métier, validation | `src/services/CLAUDE.md`, `src/validations/CLAUDE.md` |
| Graphe d'histoire, moteur | `docs/STORY-GRAPH.md` + `src/story/CLAUDE.md` |
| Studio (canevas, panneau) | `src/components/studio/CLAUDE.md` |
| Tests | `tests/CLAUDE.md` + `.claude/agents/` |
| Config Supabase, auth, CI | `supabase/CLAUDE.md`, `.github/workflows/ci.yml` |
| Pourquoi une décision a été prise | `docs/adr/README.md` (index des ADR) |

## Carte

```
.claude/agents/   test-writer, test-reviewer, code-reviewer      docs/        DESIGN, API.yml, DB.dbml, STORY-GRAPH, adr/
scripts/          gen-icons, db-clean, test-prod, dev-fresh      supabase/    config.toml, templates/
src/app/          (client)/ pages du site · (studio)/ canevas · (reader)/ lecteur · api/ routes REST · lab/ vitrines
src/components/   ui/ génériques · layout/ · auth/ · catalog/ · settings/ · library/ · studio/ (canvas/, panel/) · reader/ · legal/
src/              db/ · lib/ · services/ · story/ (moteur pur) · validations/ · proxy.ts (/@pseudo, 404 de /read)
tests/            unit/ · integration/ · e2e/ (+ helpers/) · helpers/
TODO.md           roadmap du PO — ne jamais modifier
```

## Interdits absolus

- **Jamais de commit** (ni `git add` / `stash` / `reset`) : proposer un message `type(scope) : description` en français, sans « Co-Authored-By » ; seul le PO commite.
- **Jamais modifier `TODO.md`.** Jamais de secret dans le code ni de `NEXT_PUBLIC_` sur une clé Supabase ; jamais `error.message` brut au client.
- **Jamais trancher seul une question produit / UX** : AskUserQuestion au PO. Contester une demande incohérente.
- **Jamais modifier un test du test-writer pour le faire passer** (erreur de test avérée → le test-writer corrige, signalé au code-reviewer).

## Équipe et boucle TDD (obligatoire pour toute modification de code, sauf petit changement)

PO (humain : décide, valide, commite) · lead dev (session principale : code propre, maintenable, documenté pour qu'un autre dev reprenne) · `test-writer` (Sonnet, high : écrit les tests AVANT le code, seulement dans `tests/`) · `test-reviewer` (Sonnet, medium : relit les tests seuls) · `code-reviewer` (Opus, medium : review finale ; Bash bridé par le hook `.claude/hooks/reviewer-bash-guard.mjs`). Type d'agent pas encore chargé → `general-purpose` avec le même model/effort, à qui on demande d'appliquer `.claude/agents/<nom>.md`.

1. **Clarifier** la demande (questions au PO avant tout test ou code).
2. **Tests d'abord** : `test-writer` avec la demande du PO citée mot pour mot + les décisions ; rouges pour la bonne raison.
3. **Review des tests seuls** : `test-reviewer` (sans terminal : lui fournir fichiers, diff, rapport du test-writer, sorties `tsc`/`lint`, `git status --short`) ; on ne code que sur des tests APPROUVÉS. Si le PO l'a demandé pour l'étape en cours : attendre son GO avant de coder.
4. **Implémenter** + synchroniser docs (`API.yml`, `DB.dbml`, `DESIGN.md`, `STORY-GRAPH.md`, `CLAUDE.md` concerné, `ci.yml`) + un ADR par décision du PO.
5. **Vérifier** : `npx tsc --noEmit -p .`, `pnpm -s lint <chemins>`, tests ciblés, puis **une** passe `pnpm test:prod` ; `pnpm db:clean` après chaque passage.
6. **Review finale** : `code-reviewer` (demande citée, résumé, fichiers, résultats des tests).
7. **Itérer** : REFUSÉ → corriger et relancer le même reviewer (SendMessage). **3 refus max par review** (tests et finale comptés à part), puis arbitrage du PO. Les 🟡 ne relancent jamais de cycle.
8. **Présenter au PO** après APPROUVÉ : résumé, tests, points traités, limites, message de commit, puis le **bilan de fin de tâche** (ci-dessous). Attendre son feu vert.

**Petit changement** (ADR 0036) : aucun comportement nouveau ni modifié (libellé, style, doc, config, renommage). Pas de test ni de test-reviewer : implémenter → `tsc` + `lint` + tests existants concernés → `code-reviewer` → présenter. L'annoncer au PO dès le départ (« petit changement ») ; au moindre doute, boucle complète.

**Bilan de fin de tâche** (ADR 0037, une session par tâche) : après le message de commit, « Reste à faire », par ordre de priorité. Sources **uniquement** : `TODO.md` (dans son ordre), suites prévues par un ADR, ce que le PO a reporté pendant la session. Jamais d'invention : un constat du lead dev (bug vu en passant…) va à part, en « À soumettre au PO », sans priorité. Pour chaque élément : un message prêt à coller pour une nouvelle session (objectif, décisions déjà prises, fichiers et docs à lire, questions ouvertes).

Revues = checklist binaire ✅/❌ (T1–T10, C1–C16 dans `.claude/agents/`) ; REFUSÉ seulement avec preuve.

## Règles transverses

- **Synchro code / docs / tests = responsabilité de l'agent** : un nouveau comportement = un test ; un comportement changé = le test ajusté ; jamais de divergence.
- **Décisions du PO** → un ADR dans `docs/adr/` (modèle `template.md`, ligne dans l'index `README.md`) dans la même étape ; une décision qui en remplace une autre → nouvel ADR, l'ancien passe en « Remplacée par NNNN ». Pas de test ni de review pour les ADR.
- **Commandes longues** (tests, build) : `timeout` obligatoire, même en arrière-plan ; un seul passage de tests à la fois.
- **Ce fichier et les `CLAUDE.md` locaux** : une ligne = un fait vérifié ; erreur nouvelle résolue → l'ajouter (cause + fix en une ligne) dans le `CLAUDE.md` du dossier concerné, numéro global suivant ; convention changée → la refléter dans ce `CLAUDE.md` ; info périmée → corriger ou supprimer. Garder ce fichier court : le détail va dans les fichiers locaux.

## Commandes

```
pnpm dev / dev:fresh   # next dev :3000 (prérequis des tests) / arrêter + relancer (--clean : vide .next/dev)
pnpm redis:up          # Redis local (rate limits)
pnpm db:start          # Supabase local (db :54322, API :54321, studio :54323, mailpit :54324)
pnpm db:reset          # recrée TOUT (base + comptes) + drizzle-kit push      pnpm db:gen  # historique drizzle/
pnpm test              # vitest (unit + intégration, tape :3000)                pnpm test:e2e # Playwright (:3000)
pnpm test:prod         # build de prod :3001 + vitest + Playwright (comme la CI) ; ciblage : -- fichier.spec.ts -g "…"
pnpm db:clean          # supprime les comptes @taleway.dev et leurs histoires — après chaque passage de tests
pnpm icons:gen         # régénère src/components/ui/icons.generated.ts
```

## Erreurs transverses (numérotation globale)

Les erreurs n°1 à 39 sont réparties dans les `CLAUDE.md` locaux du dossier concerné ; ici, celles qui touchent tout le projet. Prochaine : **n°43**.

16. **Renommage de fichier de route (`.tsx`→`.ts`)** : le cache `.next` garde l'ancien module → 500 « Could not parse module, file not found » fantômes en cascade. Fix : `rm -rf .next` + redémarrer `pnpm dev`.
27. **Dev : « Could not validate `instant` »** sur `/` et `/auth` après des heures de `next dev` (état corrompu, code sain). Fix : `pnpm dev:fresh` (sinon `--clean`) avant de chercher dans le code ; diagnostic : `NEXT_PRIVATE_DEBUG_VALIDATION=1 pnpm dev`. Ne pas masquer par `export const instant = false`.
31. **E2E qui expirent en série** (`POST /api/auth` 16 s, `GET /settings` 18 s) : `next-server` à ~2,6 Go après des heures. Fix : `pnpm dev:fresh` avant de chercher une régression.
35. **`tsc` : « Cannot find module '…/page.js' » dans `.next/types/validator.ts`** après suppression ou renommage d'une route : types d'un ancien build. Fix : `npx next typegen`.
37. **E2E en échec « 401 » sur `POST /api/auth/profile` ou « ENOENT … test-results/.playwright-artifacts »** : deux passages de tests simultanés (le `db:clean` de l'un supprime les comptes de l'autre, chaque Playwright vide `test-results/`). Fix : un seul passage à la fois, relancer seul.
39. **Modification d'un agent (`.claude/agents/*.md` : outils, hooks, consigne) sans effet** : les définitions sont lues au démarrage de la session. Fix : nouvelle session, puis vérifier (ex. hook du code-reviewer : un `touch` doit être « Refusé »).
42. **E2E en échec en série « PostgresError: remaining connection slots are reserved »** (`pnpm test:prod`, pages sans rapport) : `next dev` lancé depuis des heures garde des dizaines de connexions `postgres.js` inactives (un pool par rechargement à chaud), plus de place pour le serveur de prod :3001. Diagnostic : `select count(*) from pg_stat_activity where application_name='postgres.js'`. Corrigé à la source (`src/db/index.ts` : pool unique sur `globalThis` + `idle_timeout`) ; si ça revient : redémarrer `pnpm dev` (`pnpm dev:fresh`), relancer la passe. Les tests `studio-media` « instables » en passe complète venaient de là (Storage Supabase sans connexion).

Index : n°1, 7, 12, 13, 19, 22 → `src/app/api/` · 3, 15 → `src/db/` · 9, 10, 18 → `src/validations/` · 11, 33 → `src/services/` · 25, 30, 34 → `src/app/` · 23, 24, 26, 36, 40 → `src/components/` · 2, 4, 5, 20, 21, 28, 41 → `supabase/` · 6, 8, 14, 17, 29, 32, 38 → `tests/`.
