# Validation (`src/validations/`)

## Conventions
- Validation : règles dans `src/validations/rules/` (atomiques, réutilisées), schemas composites dans `src/validations/schemas/`. Mono-champ → cast étroit inline + règle atomique (`(body as { x?: string }).x`) ; multi-champs → schema composite dans `schemas/`.
- **zod v4** : `safeParse`/`parse` — PAS `validate`/`validateAsync` (ça, c'est Yup).
- Front : mêmes règles zod pour la validation client (`src/validations/rules/`).

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

9. **Zod `validateAsync` n'existe pas** : confusion Yup/zod (voir conventions).
10. **Username "" valide** si `usernameRule` sans `.min()` → insérer un NOT NULL bizarre. Règles : ajouter longueur min.
18. **`z.string().max(1)` ≠ `.min(1)`** : commit "custom zod error message" avait écrit `max(1)` pour interdire le vide → tout blurb non vide rejeté 400. Relire les rules après un changement de messages (tests intégration passés à travers : le 400 du PUT était caché par un skip en amont).
