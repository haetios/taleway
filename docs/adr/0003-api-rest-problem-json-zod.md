# 0003 — API REST, erreurs problem+json, validation zod

- **Date** : 2026-10-21
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Contrat d'API stable et testable pour le front et les tests (reconstitué a posteriori depuis l'historique git et CLAUDE.md).

## Décision

Routes REST (méthodes HTTP = verbes, une ressource par fichier `route.ts`), contrat OpenAPI dans `docs/API.yml` ; handler = valider (zod `safeParse`) → authentifier → service → réponse ; erreurs `{ title, status, detail }` ; règles zod atomiques dans `validations/rules/`, schémas composites dans `validations/schemas/` ; logique métier dans `services/`.

## Conséquences

`detail` en anglais pour le debug, messages utilisateur en français choisis par le front selon le statut. Docs, code et tests doivent rester synchronisés à chaque changement de route.

## Règles à respecter

- Handler : valider (zod) → authentifier → service → réponse ; erreurs `{ title, status, detail }`.
- Tout changement de route met à jour `docs/API.yml` et les tests dans la même étape.

## Références

CLAUDE.md « Conventions code », docs/API.yml
