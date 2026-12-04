# 0039 — Studio : médias (images et sons téléversés, médiathèque, ambiance)

- **Date** : 2026-12-04
- **Statut** : Acceptée
- **Décideur** : PO

## Contexte

ADR 0030 : images et sons **téléversés** dans Supabase Storage, sans URL externe ; image avec texte alternatif,
son avec interrupteur « Boucle ». Restaient : formats, taille, quota, modération, suppression d'un média utilisé,
et les sons qui durent sur plusieurs pages (musique, ambiance).

## Décision

- **Formats et tailles** : images JPEG, PNG, WebP, GIF ≤ 5 Mo ; sons MP3, OGG, M4A ≤ 10 Mo. Pas de SVG (script
  possible) ni de WAV (trop lourd).
- **Quota** : 100 Mo par histoire (compteur dans le studio, téléversement refusé au-delà).
- **Modération a posteriori** : signalement à l'adresse de contact (CGU §5), retrait à la main par l'éditeur.
  Rappel sous le téléversement : « N'envoie que des fichiers dont tu as les droits et conformes aux conditions
  d'utilisation. » (lien vers les CGU).
- **Médiathèque par histoire** : onglet « Médias » dans le rail (liste, poids, quota, téléverser, supprimer). Un
  bloc Image / Son choisit un média de la médiathèque ou en téléverse un. **Supprimer un média le retire partout** :
  tous les blocs qui l'utilisent sont supprimés, après confirmation « Utilisé dans N blocs ».
- **Texte alternatif obligatoire pour publier** : brouillon libre, alerte « Image sans texte alternatif » sur le
  nœud (bloque la publication, ADR 0021).
- **Visibilité** : lien secret (espace public, noms aléatoires impossibles à deviner), y compris pour les brouillons.
- **Bloc Son** : nom du fichier, petit lecteur (écouter / pause), « Type » = **Effet** (joue sur cette page, coupé
  en la quittant) ou **Ambiance** (continue sur les pages suivantes ; une seule à la fois, une nouvelle ambiance
  remplace l'ancienne en fondu), interrupteur « Boucle ».
- **Bloc « Arrêter l'ambiance »** (sans fichier) : coupe l'ambiance en fondu en arrivant sur la page, sans devoir
  en lancer une autre. Une fin coupe toujours tout.

## Conséquences

Format du graphe : blocs image et son référencent un média de la médiathèque (plus d'URL), nouveau bloc d'arrêt de
l'ambiance, nouveau diagnostic. Nouvelle table des médias et espace Supabase Storage ; fichiers effacés avec
l'histoire et avec le compte. `/privacy` mentionne le stockage des fichiers. Le lecteur (ADR 0023) appliquera
Effet / Ambiance / Boucle / arrêt.

## Règles à respecter

- Jamais d'URL externe dans un bloc ; seul un média de l'histoire est accepté.
- Type et taille vérifiés côté serveur (contenu réel, pas seulement l'extension annoncée).

## Références

ADR 0021, 0023, 0030, 0031 ; docs/DESIGN.md « Étape médias » ; docs/STORY-GRAPH.md « Format ».
