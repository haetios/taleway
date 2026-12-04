# 0030 — Studio : panneau latéral, médias téléversés, déclencheurs globaux

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Éditer le contenu des nœuds et des liens.

## Décision

Panneau à droite (rail : réduire en haut, Élément, Variables). Découpage : éléments + variables + `{{nom}}` d'abord ; puis `{{si}}`, médias, déclencheurs, réglages de l'histoire. Images et sons **téléversés** (Supabase Storage), pas d'URL externe. Déclencheurs = **règles globales** « QUAND une condition devient vraie, ALORS aller à un nœud / modifier une variable ». Retours du PO : panneau de 400 px, rien de coupé, suppressions en rouge, sous-textes réduits, icônes des pastilles à gauche.

## Conséquences

Saisie invalide jamais envoyée au serveur ; variables : type verrouillé et suppression impossible si elles sont utilisées.

## Règles à respecter

- Toute modification du panneau passe par un graphe produit par `@/story/edit` (ou `graph-updates`), une étape d'annulation par champ.
- Toute suppression ou retrait s'affiche en rouge.

## Références

docs/DESIGN.md « Étape panneau latéral »
