# Graphe d'histoire — format v1 (moteur)

Spécification du graphe stocké dans `stories.graph`, validé par l'API et utilisé par le studio et le lecteur.
Code : `src/story/` (TypeScript pur, sans React ni base, utilisable côté serveur comme côté client).
Format validé par le PO dans le lab (`/lab/story`, « format A », 2026-12-03).

```
src/story/
  format.ts        types du format v1, arêtes autorisées (EDGE_ENDPOINTS), limites (GRAPH_LIMITS)
  schema.ts        storyGraphSchema (zod) : forme + intégrité → 400 à la sauvegarde
  create.ts        createStoryGraph() : graphe d'une nouvelle histoire (Début seul)
  diagnostics.ts   diagnose(graph) / isPublishable(graph) : alertes bloquantes pour la publication
  media.ts         mediaUsage(graph) (blocs par média) / removeMedia(graph, mediaId) : médias des blocs
  (à venir)        engine.ts (moteur de lecture), twine/ (import Twine, voir plus bas)
```

## Format

Le graphe garde la forme xyflow (`nodes` / `edges` avec `type`, `position`, `data`) : le studio le charge et le
sauvegarde sans traduction. Toute la logique (conditions, effets) vit dans les arêtes ; les variables sont
référencées par **id** (renommer une variable ne casse rien). Le titre, le résumé et la couverture ne sont **pas**
dans le graphe : ce sont des colonnes de `stories`.

```ts
StoryGraph = { version: 1, variables: Variable[], nodes: StoryNode[], edges: StoryEdge[], companion: null }
```

| Élément | Forme | Règles |
|---|---|---|
| Id (nœud, arête, variable, bloc) | `string` | 1–64 caractères `[A-Za-z0-9_-]` |
| `Variable` | `{ id, name, type, initial, visible }` | `type` : `number` \| `boolean` \| `text` ; `name` : lettre ou `_` puis lettres, chiffres, `_` (1–40), pas un mot-clé du texte (`si`, `sinon`, `fin`, `et`, `ou`, `non`, `vrai`, `faux`) ; `initial` du type de la variable ; `visible` = affichée au lecteur |
| Valeur | `number` \| `boolean` \| `string` | nombre fini ; texte ≤ 500 caractères |
| `Comparison` | `{ var, op, value }` | `op` : `==` `!=` (tous types), `>=` `<=` `>` `<` (nombres seulement) |
| `Conditions` | `Comparison[][]` | OU de groupes ET : `[[a, b], [c]]` = (a ET b) OU c ; `[]` = toujours vrai ; groupe vide interdit |
| `Effect` | `{ var, op, value }` | `op` : `=` (tous types), `+=` `-=` (nombres seulement) |
| `Block` | `{ id, type: 'text', text }` \| `{ id, type: 'image', media, alt }` \| `{ id, type: 'sound', media, mode, loop }` \| `{ id, type: 'stop-ambience' }` | texte ≤ 20 000 ; `media` = id d'un média de la médiathèque de l'histoire (format d'id, jamais d'URL) ; `alt` ≤ 500 ; `mode` : `effect` (joue sur la page) \| `ambience` (continue sur les pages suivantes) ; `loop` booléen ; `stop-ambience` coupe l'ambiance (ADR 0039) |

Nœuds (`{ id, type, position: { x, y }, data }`, coordonnées finies) :

| `type` | `data` | Rôle |
|---|---|---|
| `start` | `{}` | Début (un seul, non supprimable) |
| `page` | `{ title, showTitle, blocks }` | `title` ≤ 120 = repère de l'auteur ; affiché au lecteur seulement si `showTitle` |
| `end` | `{ title, kind, blocks }` | `kind` : `victory` \| `defeat` \| `neutral` \| `secret` |
| `router` | `{ title }` | Aiguillage invisible au lecteur : première sortie dont la condition est vraie |
| `note` | `{ text }` | Post-it de l'auteur (≤ 5 000), jamais relié |

Arêtes (`{ id, type, source, target, data? }`) :

| `type` | Source → cible | `data` |
|---|---|---|
| `next` | Début → page / fin / aiguillage | aucune ; **une seule** par graphe |
| `choice` | page → page / fin / aiguillage | `{ label ≤ 200, order, conditions, whenUnmet: 'hidden' \| 'locked', once, effects }` |
| `route` | aiguillage → page / fin / aiguillage | `{ order, conditions, default }` ; `default` (« sinon ») : sans condition, un seul par aiguillage |

`order` : entier ≥ 0. Une page peut se cibler elle-même (attendre, fouiller encore…). Plusieurs choix peuvent relier
les deux mêmes nœuds.

Limites (anti-abus) : 2 000 nœuds, 6 000 arêtes, 200 variables, 100 blocs par nœud, 50 effets par choix,
20 groupes de conditions × 20 comparaisons.

Clés inconnues : ignorées et retirées à la sauvegarde (xyflow ajoute `selected`, `measured`… côté studio).

## Nouvelle histoire

`createStoryGraph()` : un seul nœud, le Début.

```json
{ "version": 1, "variables": [], "nodes": [{ "id": "start", "type": "start", "position": { "x": 0, "y": 0 }, "data": {} }], "edges": [], "companion": null }
```

## Intégrité (sauvegarde refusée : 400)

Un graphe enregistré est toujours **bien formé** ; il peut être incomplet (brouillon).

1. Forme et limites ci-dessus ; `version` = 1.
2. Exactement **un** nœud `start`.
3. Ids uniques : nœuds, arêtes, variables, blocs d'un même nœud ; noms de variables uniques.
4. Chaque arête relie deux nœuds existants, selon le tableau des arêtes (aucune arête vers le Début, depuis une fin
   ni vers/depuis une note).
5. Conditions et effets : variable existante, opérateur permis pour son type, valeur du type de la variable.
   Idem pour `initial`.
6. Aiguillage : au plus une sortie `default`, sans condition.
7. Médias (contrôlé par l'API, pas par `storyGraphSchema` qui ne connaît pas la base) : chaque bloc `image` / `sound`
   cite un média **validé** de cette histoire, du même type (`image` / `sound`). Supprimer un média retire ses blocs
   (`removeMedia`, `@/story/media`).

## Diagnostics (publication refusée : 409)

`diagnose(graph)` → `{ code, nodeId }[]` (ordre non garanti). Le studio les affiche ; l'API refuse qu'une histoire
**soit ou reste publiée** tant qu'il en reste (passage à `published`, ou nouveau graphe sur une histoire publiée).

| `code` | Nœud visé | Cas |
|---|---|---|
| `start-not-connected` | Début | Début sans arête `next` |
| `page-without-exit` | page | page sans aucun choix sortant |
| `router-without-default` | aiguillage | aiguillage sans sortie « sinon » |
| `unreachable-node` | page / fin / aiguillage | inatteignable depuis le Début (arêtes suivies sans tenir compte des conditions) |
| `unknown-variable` | page / fin | un bloc de texte nomme une variable inexistante (`{{nom}}` ou dans une condition `{{si}}`) |
| `text-syntax-error` | page / fin | un bloc de texte a une erreur de syntaxe ou de type (voir « Texte ») |
| `image-without-alt` | page / fin | un bloc image a un texte alternatif vide (espaces seuls compris) |

Les notes et le Début ne sont jamais « inatteignables ». Un graphe enregistré illisible (ancien `{}`) n'est pas
publiable.

## Texte : variables et conditions (décisions PO 2026-12-04, ADR 0022 et 0038)

Dans un bloc de texte, tout ce qui est entre doubles accolades est de la logique ; une accolade simple reste du
texte (`\{{` pour écrire `{{` littéralement).

```
Bonjour {{nom}} !
Tu as {{si or >= 5}}beaucoup{{sinon si or > 0}}un peu{{sinon}}pas{{fin}} d'or.
{{si lanterne et non brisée ou courage >= 3}}La flamme danse sur les murs.{{fin}}
```

- `{{variable}}` : valeur de la variable.
- `{{si C}}` … (`{{sinon si C}}` …)* (`{{sinon}}` …)? `{{fin}}` : imbricable, peut couvrir plusieurs paragraphes
  d'un même bloc.
- Condition `C` = le modèle des choix (OU de groupes ET) : termes reliés par `et`, groupes par `ou` (pas de
  parenthèses) ; terme = `variable op valeur` (`=` `!=` `>=` `<=` `>` `<`, comparaisons d'ordre sur les nombres) ou
  `[non] variable` (booléen) ; valeur = nombre, `vrai` / `faux`, `"texte"`.
- Mots-clés stockés en français (forme canonique : `si`, `sinon`, `fin`, `et`, `ou`, `non`, `vrai`, `faux`). Plus
  tard, le studio les affichera et les acceptera dans la langue de l'auteur (navigateur / paramètre Taleway), comme
  les fonctions d'Excel : traduction à l'affichage et à la saisie, le stockage ne change pas.
- Le texte référence les variables **par nom** : renommer une variable dans le studio réécrit ses occurrences.
- Erreurs = **diagnostics** (brouillon enregistrable, publication refusée) : `text-syntax-error` (`si` sans `fin`,
  `sinon` orphelin, condition illisible) et `unknown-variable` (variable absente ou supprimée), sur le nœud concerné.
- Types : `>=` `<=` `>` `<` seulement sur une variable nombre ; la valeur comparée a le type de la variable ; `[non]
  variable` seulement sur une variable oui-non. Un écart est une `text-syntax-error`.
- Module `@/story/text` : `tokenizeText` (morceaux pour la coloration), `checkText` (erreurs avec position et
  message en français), `textVariables` et `renameInText` (couvrent aussi les conditions). L'évaluation (rendu au
  lecteur) viendra avec le lecteur.
- Messages d'erreur (affichés sous le paragraphe) : « {{si}} sans {{fin}} », « {{sinon}} sans {{si}} »,
  « {{sinon si}} sans {{si}} », « {{fin}} sans {{si}} », « {{sinon si}} après {{sinon}} », « {{sinon}} en double »,
  « {{ sans }} », « Expression vide », « Condition manquante », « Condition illisible », « Expression illisible »,
  « Variable inconnue : nom », « « nom » n'est pas un nombre », « « nom » n'est pas un oui-non », « « nom » attend
  un nombre / un oui-non / un texte ». `{{ }}` → « Expression vide » ; `{{si}}` nu → « Condition manquante » ;
  condition incomplète ou mal formée (`{{si or >=}}`) → « Condition illisible » ; autre contenu hors `si`
  (`{{or nom}}`) → « Expression illisible ». Variable inconnue dans une condition : une seule erreur, sans
  vérification de type. Position d'une erreur = l'expression `{{…}}` entière (« {{ sans }} » : les deux accolades) ;
  si imbriqué non fermé : erreur sur le `si` extérieur.
- Chaque bloc de texte est vérifié seul : un `{{si}}` ne se ferme pas dans un autre bloc.

## Import Twine (à venir — architecture prévue)

Un fichier Twine publié (`.html`) contient `<tw-storydata name format startnode>` et un `<tw-passagedata pid name
tags position="x,y">texte</tw-passagedata>` par passage (Twee 3 : même contenu en texte). Le texte d'un passage
mélange prose, liens `[[texte->Passage]]` et **macros** propres au *story format* choisi (Harlowe, SugarCube,
Chapbook, Snowman : quatre langages différents).

```
src/story/twine/
  parse.ts           .html / .twee → TwineStory { name, format, start, passages[] } (neutre, sans macros)
  formats/
    harlowe.ts       découpe le texte d'un passage en segments : prose, lien, macro reconnue, macro inconnue
    sugarcube.ts
  convert.ts         TwineStory → { graph: StoryGraph, report: ImportIssue[] }
```

- Passage → `page` (`title` = nom, `position` reprise de Twine, `showTitle: false`) ; passage de départ → arête
  `next` ; lien → arête `choice` ; passage sans lien → `end` (`neutral`).
- Macros convertibles (sous-ensemble) : affectation d'une valeur littérale (`(set: $x to 3)`, `<<set $x to 3>>`)
  → variable + effet, reporté sur les choix qui mènent au passage ; lien entouré d'un `if` simple
  (`$x >= 2`, `$cle is true`) → condition du choix ; affichage d'une variable (`$nom`) → `{{nom}}` ; texte
  conditionnel simple (`(if: $or >= 5)[…](else:)[…]`, `<<if>>…<<else>>…<</if>>`) → `{{si or >= 5}}…{{sinon}}…{{fin}}`.
- Tout le reste → passage importé quand même, la macro reste visible dans une **note** à côté, et une ligne du
  rapport d'import (« passage X : macro `(live:)` non convertie »).
- Le résultat passe par `storyGraphSchema` comme une sauvegarde du studio : l'import ne peut pas produire un graphe
  mal formé ; les diagnostics disent ce qui reste à faire avant publication.
