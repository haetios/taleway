# 0038 — Studio : écrire le texte conditionnel {{si}} (accolades auto, autocomplétion, coloration)

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

`{{si}}` est spécifié (ADR 0022). Il reste à décider comment le panneau aide à l'écrire et à le relire.

## Décision

- Syntaxe confirmée : `{{sinon si}}` et imbrication autorisés (ADR 0022 inchangée).
- Accolades automatiques : `{{` donne `{{|}}` (sauf après `\`) ; taper `}}` devant `}}` passe par-dessus ;
  Retour arrière dans `{{|}}` vide efface les quatre accolades.
- Autocomplétion dès une lettre entre `{{ }}` : variables et mots-clés, en **liste sous le curseur** (flèches,
  Entrée / Tab, Échap). Les alias anglais (`if`, `else`, `else if`, `end`, `and`, `or`, `not`, `true`, `false`)
  proposent le mot français, seul inséré. Choisir `si` insère aussi `{{fin}}` (autour du texte sélectionné
  s'il y en avait un).
- Coloration : accolades, mots-clés et opérateurs en indigo (couleur primaire) gras ; variables et valeurs en
  bleu ; le **rouge est réservé aux erreurs** (rouge = suppression ou erreur, ADR 0030).
- Erreur : morceau fautif souligné en rouge ondulé + message court sous le paragraphe ; alerte sur le nœud.

## Conséquences

Nouveau diagnostic `text-syntax-error`. Les variables des conditions du texte comptent comme utilisées (type
verrouillé) et sont renommées avec la variable. L'évaluation du texte (rendu au lecteur) viendra avec le lecteur
(ADR 0023).

## Règles à respecter

- Le texte stocké n'utilise que les mots-clés français.
- Pas de rouge dans la coloration hors erreurs.

## Références

ADR 0022, 0030 ; docs/STORY-GRAPH.md « Texte » ; docs/DESIGN.md « Étape texte conditionnel ».
