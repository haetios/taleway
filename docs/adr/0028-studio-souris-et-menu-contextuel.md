# 0028 — Studio : souris (clic molette, sélection par zone, double-clic) et menu contextuel

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Retour du PO après essai : préférence pour un schéma proche des logiciels de dessin.

## Décision

Clic gauche = sélection (`Maj` + clic = multiple) ; glisser dans le vide = sélection par zone ; clic molette glissé ou `Espace` + glisser = déplacer le canevas (trackpad) ; molette = zoom ; double-clic sur un nœud ou un lien = ouvre le panneau et met le focus sur son premier champ ; pas de zoom au double-clic. Clic droit = menu contextuel (poser un nœud ici ; ouvrir dans le panneau ; supprimer).

## Conséquences

Remplace l'ADR 0027. Dupliquer / copier-coller : plus tard.

## Règles à respecter

- Glisser dans le vide sélectionne ; seul le clic molette ou `Espace` + glisser déplace le canevas.
- Pas de zoom au double-clic.

## Références

docs/DESIGN.md « Studio » (Souris, Clic droit)
