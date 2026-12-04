# Base de données (`src/db/`)

Schéma documenté dans `docs/DB.dbml`. Pourquoi : ADR 0004 (`schema.ts` source unique, `drizzle-kit push`).

## Conventions
- **Drizzle v1.0-rc** (≠ 0.x !) : pas d'export `drizzle` racine — driver explicite (`drizzle-orm/postgres-js`). `timestamp()` modes : `'date'` (défaut, JS Date) | `'string'` — `timestamp_ms` n'existe plus. Colonnes snake_case explicites (`uuid('profile_id')`) ou `snakeCase.table()`. `extraConfig` de `pgTable` = **tableau**, pas objet : `(t) => [uniqueIndex().on(...)]`. Select : `db.select({ col: table.col })` — JAMAIS une string/variable brute à la place de l'objet colonne (erreur 500 silencieuse).
- **Après tout changement de `src/db/schema.ts`** : `pnpm db:gen` (historique versionné dans `drizzle/`) — le schéma est appliqué par `drizzle-kit push` (`pnpm db:push` ou `pnpm db:reset`), PAS par des SQL copiés dans supabase (dossier migrations supprimé, workflow à une seule source de vérité).

- **Client** (`src/db/index.ts`) : un seul pool `postgres.js` (gardé sur `globalThis` hors production, `idle_timeout: 20`) — jamais `drizzle(url)` par module, qui ouvre un pool à chaque rechargement à chaud (erreur n°42, `CLAUDE.md` racine).

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

3. **drizzle-kit en shell non-TTY** (agent/CI) : prompts interactifs échouent. `push` demande "create or rename table" pour TOUTES les tables Supabase (`auth.*`, `realtime.*`) → configurer `schemaFilter: ['public']` dans `drizzle.config.ts`.
15. **update() Drizzle SANS where = catastrophe** (toutes les rows touchées) — vu 3 fois (PUT story, POST bookmark, PUT settings). Toujours `.where(and(...))` contraint sur l'id propriétaire, même après un select de contrôle.
