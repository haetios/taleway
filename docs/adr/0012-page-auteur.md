# 0012 — Page auteur publique à /@pseudo

- **Date** : 2026-12-02
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Permettre de découvrir un auteur et toutes ses histoires.

## Décision

URL `/@pseudo` (réécrite par `src/proxy.ts` vers `/author/[username]` après vérification du pseudo, vrai 404 sinon ; `/author/x` redirige vers `/@x`). Contenu : bio, histoires publiées (même grille et scroll infini que l'accueil, sans « par @pseudo »). Entrée « Mon profil » dans le menu du compte (2026-12-03).

## Conséquences

Le 404 se vérifie dans le proxy (sous Cache Components, `notFound()` tardif renverrait 200).

## Références

docs/DESIGN.md « Page auteur », CLAUDE.md erreur n°30
