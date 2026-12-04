# 0033 — Registre des décisions (ADR)

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Les décisions étaient dispersées entre `CLAUDE.md`, `docs/DESIGN.md`, `docs/STORY-GRAPH.md` et les conversations : leur date et leur raison se perdaient.

## Décision

Toutes les décisions prises depuis le début sont gardées dans `docs/adr/`, un fichier par décision (`NNNN-titre.md`, modèle `template.md`, index `README.md`). Toute nouvelle décision du PO y est ajoutée dans la même étape que le changement ; une décision qui en remplace une autre crée un nouvel ADR et passe l'ancien en « Remplacée par NNNN ». Pas de test ni de review pour les ADR.

## Conséquences

Les specs détaillées restent dans `docs/DESIGN.md` et `docs/STORY-GRAPH.md` ; l'ADR garde la date et le pourquoi. Les ADR 0001 à 0006 ont été reconstitués a posteriori.

## Règles à respecter

- Chaque décision du PO a son ADR, créé dans la même étape que le changement.

## Références

CLAUDE.md « Règles de travail »
