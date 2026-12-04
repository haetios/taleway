# 0025 — Import Twine : sous-ensemble convertible, le reste signalé

- **Date** : 2026-12-04
- **Statut** : Proposée
- **Décideur** : PO

## Contexte

Permettre aux auteurs Twine de venir sur Taleway (convertir, publier) ; Ink pourra être proposé ensuite.

## Décision

Architecture prévue : `src/story/twine/` (lecture du .html / Twee, un traducteur par story format, conversion vers le graphe v1 + rapport). Passages → pages, liens → choix, affectations et conditions simples → effets et conditions, texte conditionnel simple → `{{si}}`. Les macros non convertibles (calculs, hasard, minuteries, JavaScript…) restent visibles dans une note et dans le rapport d'import.

## Conséquences

À discuter avec le PO avant implémentation (publication directe d'un fichier Twine, Ink).

## Références

docs/STORY-GRAPH.md « Import Twine »
