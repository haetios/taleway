# Taleway

Plateforme de **romans interactifs** : des histoires à choix multiples, lues nœud par nœud et écrites dans un studio graphique.

Stack : Next.js 16 (App Router) · Drizzle ORM · Supabase (auth par code e-mail, Postgres) · Redis (rate limiting) · Tailwind CSS v4 · vitest · Playwright.

## Démarrer en local

Prérequis : Node 24, pnpm, Docker (Supabase local et Redis).

```bash
pnpm install
cp .env.example .env    # puis renseigner SUPABASE_PUBLISHABLE_KEY / SUPABASE_SECRET_KEY (`supabase status -o env`)
pnpm db:start           # Supabase local (API :54321, base :54322, studio :54323, Mailpit :54324)
pnpm db:push            # applique src/db/schema.ts
pnpm redis:up           # Redis local
pnpm dev                # http://localhost:3000
```

Les codes de connexion envoyés par e-mail arrivent dans Mailpit : http://127.0.0.1:54324.

## Tests

```bash
pnpm test         # vitest : unitaires + intégration API (serveur de dev, Supabase et Redis lancés)
pnpm test:e2e     # Playwright (Chromium), mêmes prérequis
pnpm test:prod    # les deux suites sur un build de production (:3001), comme la CI
pnpm db:clean     # après les tests : supprime les comptes de test @taleway.dev et leurs histoires
```

## Documentation

- `CLAUDE.md` : organisation du projet, arborescence, conventions et pièges connus.
- `docs/DESIGN.md` : charte graphique et spécification des pages.
- `docs/API.yml` : contrat OpenAPI de l'API REST.
- `docs/DB.dbml` : schéma de la base.
