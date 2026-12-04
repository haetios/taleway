# 0013 — Tests sur build de production et nettoyage de la base locale

- **Date** : 2026-12-03
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

`next dev` se dégrade avec le temps et fausse les résultats ; les comptes de test s'accumulent.

## Décision

`pnpm test:prod` (build de prod + `next start` :3001 + vitest + Playwright), comme la CI ; `pnpm db:clean` supprime les comptes `@taleway.dev` et leurs histoires après chaque passage de tests.

## Conséquences

Complété le 2026-12-04 par l'ADR 0032 (passe complète par `test:prod`).

## Références

scripts/test-prod.ts, scripts/db-clean.ts
