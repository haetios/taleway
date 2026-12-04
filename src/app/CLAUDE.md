# Pages et layouts (`src/app/`)

**Next 16 a des breaking changes** : lire `AGENTS.md` (racine) et consulter `node_modules/next/dist/docs/` avant d'écrire du code Next. Specs des pages : `docs/DESIGN.md` §5 (décisions : `docs/adr/`).

## Conventions
- Layouts : `layout.tsx` racine (polices, `ToastProvider`) ; `(client)/layout.tsx` = Header + `<main>` + Footer ; `(studio)/` et `(reader)/` = pleine fenêtre ; `not-found.tsx` = 404 générique qui remet Header/Footer.
- **Session côté affichage** : `getCurrentUser()` (`src/lib/session.ts`) → `{ id, username | null }` ou null, à appeler dans un Server Component sous `<Suspense>` (cacheComponents). Après login/logout côté client : `router.refresh()` pour re-rendre le header.
- **Page auteur** : lien = `authorHref(pseudo)` (`src/lib/author-href.ts` → `/@pseudo`) ; `src/proxy.ts` réécrit vers `/author/[username]` après avoir vérifié le pseudo (sinon `/author/auteur-introuvable`, 404 réel) et redirige `/author/{pseudo}` (accès direct) vers `/@pseudo`. Grille réutilisée : `StoryGrid` avec `filters={{ authors: [id] }}` et `showAuthor={false}`.
- **Lecteur** (`(reader)/read/[slug]`) : `src/proxy.ts` vérifie que l'histoire est publiée (sinon réécriture vers `/read/histoire-introuvable`, vrai 404) ; la page passe au client `Reader` (`src/components/reader/`) l'histoire SANS graphe et, pour un connecté avec marque-page, la page déjà calculée (`bookmarkedPage`).
- **Pages légales** : `LegalPage` / `LegalSection` / `ContactLink` (`src/components/legal/LegalPage.tsx`) ; date de mise à jour et adresse de contact centralisées dans ce fichier. Tout nouveau prestataire ou traitement de données → mettre à jour `/privacy`.
- Dates affichées : formatées côté serveur (fuseau fixe `Europe/Paris`), passées en chaîne aux composants client.

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

25. **supabase-js en prérendu → "unstable value `Date.now()`"** (header, route `/`) : même sous `<Suspense>`, le prefetch runtime (`partialPrefetching`) fournit les cookies mais interdit l'heure. Fix : `await connection()` avant toute lecture de session (`getCurrentUser`). Idem `new Date()` dans un composant prérendu → `'use cache'` + `cacheLife` (année du footer). Idem requête Drizzle dans un Server Component (le driver postgres appelle `Math.random()`) → `await connection()` avant la requête, même après `await searchParams` (catalogue de l'accueil).
30. **`notFound()` sous Cache Components → statut 200** : appelé pendant la requête (après `await params` ou une lecture de base), il arrive après l'envoi du shell, la page 404 est rendue avec un statut 200. Fix : vérifier l'existence dans `src/proxy.ts` et réécrire vers une page qui appelle `notFound()` au prérendu (statut 404 conservé) ; cette page a `export const instant = false` (elle ne rend jamais rien).
34. **`next build` → « Cannot read properties of null (reading 'useContext') » sur `/_global-error`** : `NODE_ENV=development` hérité (`tsx --env-file=.env` charge le `NODE_ENV` de `.env`). Fix : ne pas passer `--env-file` aux scripts qui lancent `next` ; Next charge `.env` lui-même.
