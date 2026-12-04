# 0032 — Tests plus rapides sans perte d'efficacité

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Tests et agents jugés trop lents ; commandes laissées tournant en arrière-plan.

## Décision

Connexion des tests par code OTP obtenu via l'API admin Supabase, sans e-mail (le vrai parcours e-mail reste testé là où c'est le sujet) ; passe complète par `pnpm test:prod`, tests ciblés pendant le développement ; `timeout` obligatoire sur toute commande longue des agents, arrière-plan permis mais terminé avant leur rapport ; reviewers sans relance inutile ; `pnpm dev:fresh` pour relancer un `next dev` dégradé.

## Conséquences

Un seul passage de tests à la fois (`db:clean` concurrent). Les tests du changement d'e-mail créent leurs comptes par le vrai parcours.

## Règles à respecter

- Toute commande longue d'un agent a un `timeout` ; un seul passage de tests à la fois.
- Le vrai parcours e-mail n'est utilisé que par les tests qui en font leur sujet.

## Références

CLAUDE.md « Boucle de travail » (étape 4), erreurs n°37 et n°38
