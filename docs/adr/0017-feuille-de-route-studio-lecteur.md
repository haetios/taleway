# 0017 — Ordre de construction : studio, lecteur, personnalisations, compagnon

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Le cœur du produit (écrire et lire une histoire interactive) est gros ; il faut un ordre clair.

## Décision

Ordre : graphe visuel → panneau latéral (paragraphe, image, son, variables, événements…) → thème du studio (packs de couleurs, nœuds, liens, à la VS Code) → lecteur → mode debug → personnalisation complète du livre (couverture, titre, couleurs, typographies) → compagnon → personnalisation complète du compagnon. Un lab (`/lab/story`) a d'abord servi à valider l'apparence (2026-12-03).

## Conséquences

Chaque morceau passe par la boucle TDD ; l'import Twine et Ink seront discutés ensuite (ADR 0025).

## Références

Conversation PO 2026-12-03 / 2026-12-04
