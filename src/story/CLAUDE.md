# Moteur du graphe (`src/story/`)

Code **pur** (ni React ni base), partagé par l'API, le studio, le lecteur (côté serveur) et l'import Twine. Spec : `docs/STORY-GRAPH.md` (format v1, intégrité, diagnostics, texte, import Twine). Décisions : ADR 0018 (format), 0019 (types de nœuds et liens), 0020 (Début seul), 0021 (alertes bloquantes), 0022 (`{{nom}}` / `{{si}}`), 0025 (Twine), 0038 (écriture de `{{si}}`), 0040 (lecteur : moteur côté serveur).

## Conventions
- Modules : `format` (types, limites), `schema` (zod : forme + intégrité, 400), `create`, `diagnostics` (alertes, 409 à la publication), `edit` (opérations pures : l'entrée n'est jamais modifiée, résultat conforme au schéma), `describe`, `text` (`{{nom}}` et `{{si}}` : `tokenizeText` coloration, `checkText` / `textIssues` erreurs, `textVariables`, `renameInText`, `renderText` rendu au lecteur ; mots-clés réservés), `engine` (lecture : `startReading`, `choicesFor`, `choose`, `resumeReading` — jamais exécuté dans le navigateur du lecteur, qui ne reçoit pas le graphe).
- Tout changement du format : STORY-GRAPH.md + tests unitaires (`tests/unit/story-*`) dans la même étape.
