# 0019 — Types de nœuds et de liens

- **Date** : 2026-12-03
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Définir les briques de base d'une histoire.

## Décision

Nœuds : Début (unique, non supprimable), page, fin (victoire, défaite, neutre, secrète), aiguillage (invisible au lecteur, première sortie vraie, « sinon » en dernier), note (post-it de l'auteur). Chapitre : plus tard. Liens : `next` (Début → premier nœud), choix (libellé, conditions, masqué ou verrouillé, unique, effets), sortie d'aiguillage. Les choix s'éditent depuis la page (liste, ordre) et depuis leur propre panneau.

## Conséquences

Règles d'intégrité et de diagnostic dans STORY-GRAPH.md.

## Références

docs/STORY-GRAPH.md, docs/DESIGN.md « Studio »
