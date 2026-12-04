# 0005 — Limitation de débit par Redis

- **Date** : 2026-10-23
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Protéger les écritures et les actions sensibles contre les abus (reconstitué a posteriori depuis l'historique git et CLAUDE.md).

## Décision

`rate-limiter-flexible` sur Redis (local : docker compose ; prod : Upstash), un limiteur par type d'action, réglable par variables `RATE_LIMIT_*` ; 429 + `Retry-After`. Clé = utilisateur authentifié, jamais un id d'URL.

## Conséquences

Compteurs persistants entre les runs de tests : utilisateurs uniques par test obligatoires.

## Règles à respecter

- Clé de limitation = `user.id` après authentification, jamais un id venu de l'URL.
- Nom de variable `RATE_LIMIT_*` identique dans le code et `ci.yml`.

## Références

src/lib/rate-limit.ts, CLAUDE.md erreurs n°14 et n°19
