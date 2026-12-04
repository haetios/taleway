# 0002 — Connexion sans mot de passe : code OTP par e-mail, plus OAuth Google et Discord

- **Date** : 2026-10-20
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Éviter la gestion des mots de passe et les liens magiques peu fiables (reconstitué a posteriori depuis l'historique git et CLAUDE.md).

## Décision

Connexion par code à 6 chiffres envoyé par e-mail (`signInWithOtp` puis `verifyOtp`), comptes créés à la première connexion ; pseudo choisi juste après (fiche `profiles`). OAuth Google et Discord côté serveur (PKCE par cookies), ajouté le 2026-10-30.

## Conséquences

Pas de mot de passe ni de magic link (gabarits e-mail surchargés). Le flux complet auth → vérification → profil est requis avant toute écriture liée au profil.

## Règles à respecter

- Jamais de mot de passe ni de magic link : code OTP à 6 chiffres uniquement.
- Flux complet auth → vérification → profil avant toute écriture liée au profil.

## Références

CLAUDE.md conventions « Auth », erreurs n°4, n°11, n°22
