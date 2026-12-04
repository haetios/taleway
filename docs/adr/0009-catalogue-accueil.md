# 0009 — Accueil : catalogue avec recherche @auteur et :catégorie

- **Date** : 2026-12-02
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Page d'accueil utile dès le premier visiteur, sans bandeau marketing.

## Décision

Accueil = catalogue des histoires publiées (pas de hero) : recherche dans le header avec syntaxe `@auteur` et `:catégorie`, puces de catégories, scroll infini (24 par page, « Charger plus »). Cartes : couverture 3:4, catégorie, titre, « par @pseudo ».

## Conséquences

`GET /api/story` paginé, partagé avec la page (`services/story-catalog.ts`).

## Références

docs/DESIGN.md « Accueil — catalogue »
