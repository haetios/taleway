# 0036 — Petits changements sans nouveaux tests

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

La boucle TDD complète (test-writer, test-reviewer, review finale) s'appliquait à tout changement de code, même à un libellé ou une classe CSS. Elle coûte cher en usage pour un gain nul quand aucun comportement ne change.

## Décision

Un **petit changement** (aucun comportement nouveau ni modifié : libellé, style, doc, config, renommage) se fait sans nouveaux tests et sans test-reviewer. Le lead dev implémente, vérifie avec `tsc`, `lint` et les tests existants concernés, puis le `code-reviewer` relit avant présentation au PO.

## Conséquences

Le lead dev annonce « petit changement » au PO dès le départ. Le code-reviewer met ❌ C1 si le changement modifie en fait un comportement.

## Règles à respecter

- Au moindre doute sur le classement : boucle complète.
- Un texte assuré par un test existant qui change → le test est ajusté (synchro code / tests).

## Références

CLAUDE.md « Équipe et boucle TDD », `.claude/agents/code-reviewer.md`, ADR [0008](0008-organisation-tdd.md)
