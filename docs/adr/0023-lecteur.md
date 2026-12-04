# 0023 — Lecteur : page par page, sauvegarde automatique, sans barre de progression

- **Date** : 2026-12-03
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Expérience de lecture d'une histoire interactive.

## Décision

Lecture page par page avec sauvegarde automatique (marque-page). Pas de barre de progression. Titre d'une page affiché seulement si l'auteur l'active (« Afficher le titre au lecteur », désactivé par défaut), pas de numéro de page. Mode debug pour l'auteur (variables éditables, aller à une page, parcours). Validé sur le lab, à construire.

## Conséquences

Le moteur de lecture rejoindra `src/story/`.

## Références

docs/DESIGN.md « Lecteur »
