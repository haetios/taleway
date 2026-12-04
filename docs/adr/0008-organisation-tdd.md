# 0008 — Organisation de l'équipe en TDD avec reviews

- **Date** : 2026-12-02
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Travail avec des agents IA : garantir la qualité et garder le PO maître du produit.

## Décision

Rôles : PO (humain, décide, seul à commiter), lead dev (session principale), test-writer, test-reviewer, code-reviewer (subagents). Boucle : clarifier → tests d'abord → review des tests seuls avant tout code → implémenter → vérifier → review finale → présentation au PO. Plafond de 3 refus par review, puis arbitrage du PO. L'agent propose un message de commit sans « Co-Authored-By », au format `type(scope) : description`.

## Conséquences

Chaque étape demande le feu vert du PO ; depuis le 2026-12-04, le PO peut demander d'attendre son GO entre les tests approuvés et le code.

## Règles à respecter

- Tests écrits et approuvés avant tout code ; le lead dev ne modifie pas les tests pour les faire passer.
- Jamais de commit par un agent ; 3 refus maximum par review, puis arbitrage du PO.

## Références

CLAUDE.md « Organisation de l'équipe », .claude/agents/
