# 0021 — Les alertes du graphe bloquent la publication

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Éviter de publier une histoire impossible à lire jusqu'au bout.

## Décision

Un brouillon incomplet s'enregistre toujours ; une histoire ne peut ni devenir ni rester publiée tant qu'il reste une alerte : Début non relié, page sans sortie, aiguillage sans « sinon », nœud inatteignable, variable inconnue dans un texte (409). Dépublier reste possible.

## Conséquences

Contrôle atomique côté serveur (`editOwnStory`, transaction + `FOR UPDATE`). Le studio affiche les mêmes alertes.

## Règles à respecter

- Le contrôle de publication porte sur l'état résultant (statut et graphe), dans une transaction verrouillée.
- Le studio affiche exactement les mêmes alertes que l'API (`diagnose`).

## Références

docs/STORY-GRAPH.md « Diagnostics »
