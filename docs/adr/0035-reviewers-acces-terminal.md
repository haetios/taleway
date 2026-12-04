# 0035 — Accès des reviewers au terminal

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO (délégué au lead dev : « Fais ce que tu penses être bon »)

## Contexte

Les deux reviewers avaient Bash. Leur « lecture seule » ne tenait qu'à leur consigne : rien n'empêchait techniquement un `rm` ou un `git checkout`. Leurs relances de tests pouvaient aussi entrer en concurrence avec un autre passage (erreur n°37). La plupart de leurs commandes (`tsc`, `lint`, tests) doublaient celles du lead dev.

## Décision

- **test-reviewer** : plus de Bash (`tools: Read, Grep, Glob`). Le lead dev lui fournit la liste des fichiers et le diff, le rapport du test-writer (cause d'échec de chaque test rouge), les sorties de `tsc`/`lint` et `git status --short`. Une information manquante donne un ❌ « preuve manquante ».
- **code-reviewer** : garde Bash, seul moyen de vérifier lui-même le diff et de relancer un test en doute. Un hook `PreToolUse` déclaré dans son frontmatter (`.claude/hooks/reviewer-bash-guard.mjs`) refuse git en écriture, l'écriture ou la suppression de fichiers, les redirections, les interpréteurs, curl hors GET, et le pilotage des services, du build et des dépendances.

## Conséquences

- Le rapport du test-writer détaille la première erreur de chaque test rouge (T8 se juge dessus).
- Le hook est une liste noire : un faux positif se contourne en reformulant ; un nouveau besoin légitime se traite en modifiant le hook et son script de vérification.
- Les hooks de frontmatter d'un agent du projet ne s'exécutent que si le dossier est marqué de confiance dans Claude Code.

## Règles à respecter

- Toute modification du garde-fou → relancer `node .claude/hooks/reviewer-bash-guard.test.mjs`.
- Le lead dev n'envoie jamais le test-reviewer sans les sorties qu'il ne peut plus produire lui-même.

## Références

`.claude/agents/test-reviewer.md`, `.claude/agents/code-reviewer.md`, `.claude/agents/test-writer.md`, ADR [0008](0008-organisation-tdd.md), [0032](0032-tests-rapides.md)
