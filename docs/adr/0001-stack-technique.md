# 0001 — Stack technique : Next.js, Drizzle, Supabase, PostgreSQL, Tailwind

- **Date** : 2026-10-19
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Démarrage de la v2 de Taleway (reconstitué a posteriori depuis l'historique git et CLAUDE.md). Besoin d'un framework full-stack React, d'une base relationnelle et d'une authentification gérée.

## Décision

Next.js (App Router, aujourd'hui v16 avec Cache Components) pour le front et les routes d'API ; PostgreSQL via Supabase (local en dev) ; Drizzle ORM v1.0-rc ; Tailwind v4 ; vitest pour l'API et les fonctions pures, Playwright pour le front.

## Conséquences

Next 16 et Drizzle 1.0-rc divergent des habitudes (docs à consulter : `node_modules/next/dist/docs/`, conventions de CLAUDE.md). Supabase fournit aussi l'auth et, plus tard, le stockage des médias.

## Références

CLAUDE.md « Contexte projet »
