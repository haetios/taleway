# 0041 — Retour après connexion (`?next=`) et messages d'erreur du lecteur

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Le lecteur invite à se connecter pour garder sa progression, mais la connexion ramenait toujours à l'accueil. Le
lecteur affichait aussi « Connexion perdue, réessaie. » pour un refus du serveur (409) qui n'avait rien à voir avec la
connexion.

## Décision

- **Tous** les liens « Se connecter » et « Choisir mon pseudo » portent `?next=` (la page courante) : après
  connexion, création du pseudo comprise, OAuth Google / Discord compris, on revient à la page où l'on était.
  Seulement une adresse du site, jamais un autre domaine.
- Lecteur, histoire bloquée à cet endroit (409 « Story cannot be read here ») : toast « Ce passage est bloqué :
  l'auteur doit corriger son histoire. », la page reste affichée.
- Lecteur, choix devenu indisponible (409 « Choice not available ») : la page est remise à jour et un toast dit
  « Ce choix n'est plus disponible. ».

## Conséquences

`src/lib/auth-next.ts` (`safeNext`, `authHref`) ; `AuthFlow` suit `next` ; OAuth le garde le temps de l'aller-retour
dans un cookie (`taleway-auth-next`, 10 min), pas dans `redirectTo` (liste blanche d'URL de Supabase).

## Règles à respecter

- Un `next` n'est suivi que s'il passe `safeNext` (chemin du site, ni `//`, ni `/auth`, ni `/api/`) : pas de
  redirection ouverte.

## Références

docs/DESIGN.md « Connexion / inscription », « Lecteur » ; ADR 0002, 0040
