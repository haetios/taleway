# 0004 — Schéma de base : `schema.ts` comme source unique, appliqué par drizzle-kit push

- **Date** : 2026-10-21
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Éviter la double maintenance SQL Supabase / schéma Drizzle (reconstitué a posteriori depuis l'historique git et CLAUDE.md).

## Décision

`src/db/schema.ts` est la seule source de vérité ; `drizzle-kit push` l'applique (`schemaFilter: ['public']`), `pnpm db:gen` versionne l'historique dans `drizzle/`. Le dossier de migrations Supabase est supprimé. `docs/DB.dbml` documente le schéma.

## Conséquences

Après tout changement de schéma : `pnpm db:gen`. `pnpm db:reset` vide tout (base et comptes).

## Règles à respecter

- Ne jamais écrire de SQL de migration à la main : modifier `schema.ts`, puis `pnpm db:gen`.
- Tout `update` / `delete` contraint par l'id du propriétaire.

## Références

CLAUDE.md « Règles de travail », erreurs n°2 et n°3
