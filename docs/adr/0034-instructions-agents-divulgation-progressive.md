# 0034 — Instructions des agents en divulgation progressive

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

Le `CLAUDE.md` racine pesait 34 Ko (~9 000 tokens) chargés à chaque session et pour chaque subagent, dont la moitié ne servait que dans un dossier précis.

## Décision

`CLAUDE.md` racine court (~80 lignes) : contexte, aiguillage « avant de toucher X, lis Y », carte, interdits, boucle TDD, règles transverses, commandes, erreurs transverses. Le détail va dans des `CLAUDE.md` locaux, chargés seulement quand on travaille dans le dossier : `src/app/`, `src/app/api/`, `src/components/`, `src/components/studio/`, `src/story/`, `src/services/`, `src/db/`, `src/validations/`, `supabase/`, `tests/`. Les ADR sont référencés, jamais recopiés, et ont une section « Règles à respecter ».

## Conséquences

Erreurs à numérotation globale, réparties par dossier (index dans le `CLAUDE.md` racine). Ce qui est transverse reste à la racine, car un fichier local ne se charge que si on lit un fichier de son dossier.

## Règles à respecter

- Garder le `CLAUDE.md` racine sous ~100 lignes : le détail va dans le `CLAUDE.md` local concerné.
- Nouvelle erreur résolue → `CLAUDE.md` du dossier concerné, numéro global suivant.

## Références

CLAUDE.md, ADR 0033
