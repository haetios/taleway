# 0014 — Bibliothèque : histoires en cours uniquement

- **Date** : 2026-12-03
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Retrouver ses lectures commencées.

## Décision

`/library` liste seulement les histoires « en cours » (un marque-page par histoire), de la plus récemment lue à la plus ancienne ; « Retirer » avec confirmation. Page ouverte à tous : déconnecté, invitation à se connecter (pas de redirection). Pas d'autres listes (favoris, terminées) pour l'instant.

## Conséquences

`POST /api/bookmark` pose la date de dernière lecture ; `GET /api/bookmark` partagé avec la page.

## Références

docs/DESIGN.md « Bibliothèque »
