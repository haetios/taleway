# 0042 — Studio : « Tester » et mode debug, moteur côté auteur

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

L'auteur doit pouvoir lire son histoire, brouillon compris, et l'inspecter (variables, pages, parcours). Le lecteur
public fait tourner le moteur sur le serveur et ne reçoit jamais le graphe (ADR 0040) ; un brouillon y est
introuvable.

## Décision

- Le test vit **dans le studio** : calque plein écran par-dessus le canevas `/studio/{slug}`, ouvert par « Tester »
  (barre) ou « Tester d'ici » (panneau d'une page ou du Début). « Éditer » ou `Échap` le ferme et sélectionne le nœud
  courant ; l'historique Annuler / Rétablir est gardé.
- Le test fait tourner **le même moteur dans le navigateur de l'auteur**, sur le graphe affiché (modifications non
  enregistrées comprises), avec le même rendu de page que le lecteur public. Rien n'est écrit en base.
- Progression non gardée : chaque test repart du début (ou du nœud choisi) avec les valeurs initiales.
- Mode debug (panneau à gauche, activé par défaut) : variables éditables (cachées comprises), « Aller à la page »,
  parcours cliquable, choix masqués visibles, « Recommencer », « Éditer ».
- **Pas de debug dans `/read`** : le lecteur public reste identique pour tous.

## Conséquences

`src/story/reader-view.ts` (vue de page pure, partagée par `POST /api/read` et le test) ; `jumpTo` et
`choicesFor({ debug })` dans le moteur. Remplace, pour l'auteur, le lecteur du lab (toujours en place).

## Règles à respecter

- Le graphe n'est envoyé qu'à son auteur (studio) ; aucune route publique ne l'expose pour le debug.

## Références

docs/DESIGN.md « Lecteur » et « Studio » ; ADR 0023, 0040
