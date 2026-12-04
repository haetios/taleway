# 0020 — Une nouvelle histoire ne contient que le Début

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Point de départ d'une histoire dans le studio.

## Décision

À la création, le graphe ne contient que le nœud Début (`createStoryGraph()`).

## Conséquences

Une histoire neuve n'est pas publiable (Début non relié). Les anciens graphes `{}` sont ouverts comme des histoires neuves.

## Règles à respecter

- Création d'histoire : toujours `createStoryGraph()`.

## Références

src/story/create.ts
