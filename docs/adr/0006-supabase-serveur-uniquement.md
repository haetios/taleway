# 0006 — Clients Supabase uniquement côté serveur

- **Date** : 2026-10-26
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Ne jamais exposer de clé dans le bundle navigateur (reconstitué a posteriori depuis l'historique git et CLAUDE.md).

## Décision

Tous les clients Supabase sont serveur (cookies `@supabase/ssr`, client admin) ; variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` sans préfixe `NEXT_PUBLIC_`. Écritures : `getUser()` (revalidé), jamais `getSession()`.

## Conséquences

Le front passe toujours par l'API (`api()` de `src/lib/api-client.ts`). Repréfixer en `NEXT_PUBLIC_` seulement si un client navigateur apparaît, jamais pour la clé secrète.

## Règles à respecter

- Aucun client Supabase dans le navigateur ; aucune variable `NEXT_PUBLIC_` pour Supabase.
- Écritures : `getUser()`, jamais `getSession()`.

## Références

CLAUDE.md erreur n°21
