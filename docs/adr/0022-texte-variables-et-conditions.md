# 0022 — Texte : variables {{nom}} et texte conditionnel {{si}}

- **Date** : 2026-12-03
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Afficher des variables et faire varier le texte sans quitter le paragraphe ; rendre convertible une partie des macros Twine.

## Décision

Variables dans le texte entre doubles accolades `{{nom}}` (une accolade simple reste du texte, `\{{` littéral). Texte conditionnel `{{si C}}…{{sinon si C}}…{{sinon}}…{{fin}}` avec les conditions des choix (`et`, `ou`, `non`) — décision du 2026-12-04. Mots-clés stockés en français ; plus tard, affichés et saisis dans la langue de l'auteur, comme Excel. Mots-clés interdits comme noms de variables. Erreur de syntaxe ou variable inconnue = alerte (pas de refus de sauvegarde).

## Conséquences

`{{nom}}` livré avec le panneau latéral ; `{{si}}` à l'étape suivante. Renommer une variable réécrit ses `{{nom}}`.

## Règles à respecter

- Mots-clés (`si`, `sinon`, `fin`, `et`, `ou`, `non`, `vrai`, `faux`) interdits comme noms de variables.
- Une erreur dans le texte est une alerte, jamais un refus de sauvegarde.

## Références

docs/STORY-GRAPH.md « Texte »
