# 0029 — Studio : « Mes histoires », sauvegarde automatique, écran large

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Premier studio utilisable.

## Décision

`/studio` = liste minimale de ses histoires + « Nouvelle histoire » (modale titre) qui ouvre le canevas. Canevas `/studio/{slug}` en pleine fenêtre (sans header ni footer du site), réservé à l'auteur. Sauvegarde automatique ~1 s après chaque modification (« Enregistré », « Non enregistré » + « Réessayer », confirmation en quittant). Écran de moins de 1024 px : message « Le studio s'utilise sur un écran plus large. ».

## Conséquences

Header et footer déplacés dans le layout `(client)` ; page 404 du site dédiée. Mention « React Flow » masquée (licence MIT ; abonnement Pro de xyflow non souscrit).

## Règles à respecter

- Sauvegarde automatique : une requête à la fois, jamais d'envoi d'un graphe invalide.
- Le canevas n'est utilisable qu'à partir de 1024 px de large.

## Références

docs/DESIGN.md « Étape canevas »
