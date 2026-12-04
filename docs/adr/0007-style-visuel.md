# 0007 — Style visuel Taleway : DESIGN.md, tokens et lab de référence

- **Date** : 2026-11-26
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Donner une identité cohérente (outil précis pour écrire, lecture confortable) et éviter les styles ad hoc.

## Décision

Style défini dans `docs/DESIGN.md` (tokens dans `src/app/globals.css`, polices Inter / Source Serif / JetBrains Mono), référence visuelle `/lab/taleway`, composants génériques dans `src/components/ui/` (vitrine `/lab/ui`). Jamais de couleur en dur : tokens Tailwind uniquement. Tutoiement dans l'interface.

## Conséquences

Toute nouvelle page est d'abord spécifiée dans DESIGN.md. Points ouverts (mode sombre, logo) suivis dans sa section « À trancher ».

## Règles à respecter

- Tokens Tailwind uniquement, jamais de couleur en dur.
- Toute nouvelle page est d'abord spécifiée dans `docs/DESIGN.md`.

## Références

docs/DESIGN.md
