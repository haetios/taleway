# 0018 — Format du graphe d'histoire v1

- **Date** : 2026-12-03
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Le studio (xyflow) et le lecteur doivent partager un format, validé et versionné.

## Décision

Graphe JSON « à la xyflow » (`nodes` / `edges`, `type`, `position`, `data`), `version: 1`. Toute la logique vit dans les liens : conditions (OU de groupes ET) et effets (`=`, `+=`, `-=`). Variables référencées par id (nombre, oui/non, texte). Titre, résumé et couverture restent des colonnes de l'histoire. `companion: null` réservé. Moteur pur dans `src/story/` (2026-12-04).

## Conséquences

Un graphe enregistré est toujours bien formé (400 sinon, clés inconnues retirées) ; il peut être incomplet.

## Règles à respecter

- Le graphe est validé par `storyGraphSchema` à chaque enregistrement ; jamais de clé hors format stockée.
- Variables référencées par id dans la logique ; tout changement du format met à jour `docs/STORY-GRAPH.md`.

## Références

docs/STORY-GRAPH.md, ADR 0019
