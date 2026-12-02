import { CATEGORY_KEYS, CATEGORY_LABELS, type StoryCategory } from "./story-categories"

/**
 * Recherche du catalogue (`/?q=…`, docs/DESIGN.md §5 « Accueil — catalogue »).
 * Syntaxe : `@pseudo` → auteur ; `:catégorie` → catégorie ; le reste → titre.
 *   - seuls les jetons qui COMMENCENT par `@` / `:` sont spéciaux (`jean@mail` reste du titre) ;
 *   - `:catégorie` accepte le libellé français avec ou sans accent, ou la clé (`:enquête`, `:enquete`,
 *     `:detective`), sans tenir compte de la casse ; un `:mot` inconnu reste du titre ;
 *   - plusieurs `@pseudo` / `:catégorie` → le dernier gagne ; `@` seul est ignoré.
 * Module neutre (serveur et client).
 */

export type SearchQuery = { title?: string, author?: string, category?: StoryCategory }

/** Minuscules sans accents : « Enquête » → « enquete ». */
function normalize(word: string): string {
    return word.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** Jeton écrit dans l'URL pour une catégorie : libellé français normalisé (`:horreur`, `:science-fiction`). */
const TOKEN_BY_CATEGORY = Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, normalize(CATEGORY_LABELS[key])]),
) as Record<StoryCategory, string>

/** Formes reconnues après `:` → clé : libellé normalisé et clé. */
const CATEGORY_BY_TOKEN = new Map<string, StoryCategory>(
    CATEGORY_KEYS.flatMap((key) => [[TOKEN_BY_CATEGORY[key], key], [key, key]]),
)

/** Catégorie désignée par un jeton `:mot`, sinon null (jeton de titre). */
function categoryOf(token: string): StoryCategory | null {
    return token.startsWith(':') ? CATEGORY_BY_TOKEN.get(normalize(token.slice(1))) ?? null : null
}

const tokenize = (q: string) => q.split(/\s+/).filter(Boolean)

export function parseSearchQuery(q: string): SearchQuery {
    const title: string[] = []
    let author: string | undefined
    let category: StoryCategory | undefined

    for (const token of tokenize(q)) {
        if (token.startsWith('@')) {
            if (token.length > 1) author = token.slice(1)
            continue
        }
        const tokenCategory = categoryOf(token)
        if (tokenCategory) category = tokenCategory
        else title.push(token)
    }

    return {
        ...(title.length > 0 && { title: title.join(' ') }),
        ...(author && { author }),
        ...(category && { category }),
    }
}

/**
 * Recherche `q` avec la catégorie remplacée (chips) : retire tous les jetons de catégorie,
 * ajoute `:catégorie` en fin (null = « Toutes » → retrait seul). Le reste est conservé.
 */
export function withCategory(q: string, category: StoryCategory | null): string {
    const tokens = tokenize(q).filter((token) => !categoryOf(token))
    if (category) tokens.push(`:${TOKEN_BY_CATEGORY[category]}`)
    return tokens.join(' ')
}

/** URL du catalogue pour une recherche (vide → `/`). */
export function searchHref(q: string): string {
    const trimmed = q.trim()
    return trimmed ? `/?q=${encodeURIComponent(trimmed)}` : '/'
}
