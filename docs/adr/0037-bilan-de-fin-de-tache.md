# 0037 — Une session par tâche, bilan de fin de tâche

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Une longue session relit tout son contexte à chaque message : elle consomme de plus en plus. Le PO ouvre désormais une nouvelle session par fonctionnalité, correctif ou petit changement, et a besoin de reprendre le fil sans perte.

## Décision

À la fin de chaque tâche, après le message de commit, la session principale donne un **« Reste à faire »** par ordre de priorité, avec pour chaque élément un message prêt à coller dans une nouvelle session. Le lead dev n'invente rien : le PO reste seul à décider du contenu et des priorités.

## Conséquences

Les messages de reprise doivent se suffire à eux-mêmes : objectif, décisions déjà prises, fichiers et docs à lire, questions ouvertes.

## Règles à respecter

- Sources uniquement : `TODO.md` (dans son ordre), suites prévues par un ADR, éléments reportés par le PO pendant la session.
- Un constat du lead dev (bug vu en passant, dette) va à part, en « À soumettre au PO », sans priorité ni message de reprise.

## Références

CLAUDE.md « Équipe et boucle TDD » (étape 8), ADR [0033](0033-registre-des-decisions.md)
