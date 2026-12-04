# Composants (`src/components/`)

Style : `docs/DESIGN.md` (tokens dans `src/app/globals.css`, vitrines `/lab/ui` et `/lab/taleway`) — tokens Tailwind uniquement (`bg-surface`, `text-muted`, `rounded-md`, `h-control`…), jamais de couleur en dur. Pourquoi : ADR 0007.

## Conventions
- **Composants UI** : `src/components/ui/` (exports nommés, vitrine `/lab/ui`). Classes via `cn()` (`src/lib/cn.ts`), teintes sémantiques via `toneStyle(tone)` + `var(--tone)`. Icônes : `<Icon name>` typé (SVG embarqués, pas d'`@iconify/react` → pas d'appel réseau) ; nouvelle icône = `scripts/gen-icons.ts` + `pnpm icons:gen`. Contrôles de formulaire dans `<Field label hint error>` (id/aria reliés par contexte). `'use client'` uniquement si hook/contexte (Field, Input, OtpInput, Modal, Toast) ; `useToast()` dispo partout (`ToastProvider` dans le layout racine).
- **Appels API côté front** : `api(path, { method, body })` (`src/lib/api-client.ts`) — ne lève jamais, renvoie `{ ok, status, data, detail, retryAfter }`. Messages utilisateur en français choisis selon `status` (le `detail` de l'API est en anglais, pour le debug) ; validation client = mêmes règles zod (`src/validations/rules/`). Navigation vers une route handler qui redirige (OAuth) = `window.location.assign(new URL(...))`, pas le routeur client.
- Après login / logout côté client : `router.refresh()` pour re-rendre le header.
- **Liens vers `/auth`** : toujours avec la page de retour (ADR 0041) — `authHref(chemin)` (`src/lib/auth-next.ts`) quand le chemin est connu, `AuthLink` (`layout/AuthLink.tsx`, lit l'URL : sous `<Suspense>`) dans le header ; `AuthFlow` suit `?next=` validé par `safeNext`.

## Erreurs rencontrées
Erreurs : numérotation globale du projet (index dans le `CLAUDE.md` racine). Nouvelle erreur → numéro suivant, ici si elle concerne ce dossier.

23. **Tailwind : deux utilitaires concurrents dans un même `className` (pas de tailwind-merge)** → l'ordre de la feuille générée gagne, pas l'ordre des classes (`border-transparent` écrasait `border-border-strong`, `w-full` écrasait `w-11.5`). Fix : jamais deux classes du même rôle dans un composant — chaque variante/taille fournit la sienne (`controlClasses(invalid, null)` quand l'appelant fixe les dimensions).
24. **Effet de montage qui consomme l'URL (`?error=` + `history.replaceState`) rejoué par StrictMode (dev)** → 2ᵉ passage sans le paramètre, l'état est écrasé (alerte OAuth disparue). Fix : lire la valeur une seule fois dans un `useRef`, l'effet devient idempotent.
26. **Fonction exportée d'un module `'use client'` appelée depuis un Server Component** → 500 « Attempted to call X() from the server but X is on the client » (seulement dans l'état qui rend ce composant serveur : ici menu mobile connecté). Fix : helpers partagés serveur/client dans un module neutre (ex. `nav-link-classes.ts`), jamais dans un fichier `'use client'`.
36. **Retour arrière (« Précédent ») sur une page quittée par `router.push` → modale encore ouverte, bouton en chargement, liste périmée** : Next 16 conserve l'état et le rendu des pages visitées (Activity). Fix : remettre l'état local à zéro (modale fermée) et `router.refresh()` AVANT `router.push(...)` (`NewStoryButton`).
40. **Calque coloré sur un `<textarea>` : curseur et retours à la ligne décalés** quand un morceau du calque est en `font-weight` gras (lettres plus larges que le texte transparent du champ). Fix : gras simulé par `-webkit-text-stroke` (`ConditionalTextarea`), jamais de graisse, taille ou espacement propres aux morceaux.
