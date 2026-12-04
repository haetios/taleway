# 0010 — Changement d'e-mail avec double confirmation

- **Date** : 2026-12-02
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Un changement d'adresse ne doit pas permettre de prendre un compte avec un seul code.

## Décision

Deux codes requis : un sur l'adresse actuelle, un sur la nouvelle (GoTrue `double_confirm_changes` + `enable_confirmations`). Un code accepté reste validé au rechargement ; le même code ne peut pas compter deux fois (réservation atomique, `profiles.email_change_confirmed`, correctif du 2026-12-03).

## Conséquences

Configuration Supabase locale à garder alignée sur l'hébergé. Les tests de ce parcours utilisent le vrai envoi d'e-mails (Mailpit).

## Références

docs/DESIGN.md « Paramètres », CLAUDE.md erreurs n°28 et n°33
