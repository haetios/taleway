/**
 * Retour après connexion (ADR 0041) : `/auth?next=/chemin`. Module neutre (serveur et client, erreur n°26).
 * Un `next` n'est suivi que s'il désigne une page du site : jamais un autre domaine (pas de redirection ouverte),
 * ni `/auth` (boucle), ni une route d'API.
 */

const MAX_LENGTH = 2000

/** `value` si c'est un chemin de page du site, sinon `null`. */
export function safeNext(value: string | null | undefined): string | null {
    if (!value || value.length > MAX_LENGTH) return null
    if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
    // Espaces et caractères de contrôle : jamais dans un chemin légitime (et `\t` / `\n` sont ignorés par les navigateurs)
    if (/[\s\u0000-\u001f\u007f]/.test(value)) return null
    if (/^\/auth(?:[/?#]|$)/.test(value) || /^\/api(?:[/?#]|$)/.test(value)) return null
    return value
}

/** Lien « Se connecter » depuis `path` (chemin + query) : `/auth?next=…`, ou `/auth` si inutile ou refusé. */
export function authHref(path: string): string {
    const next = safeNext(path)
    return next && next !== '/' ? `/auth?next=${encodeURIComponent(next)}` : '/auth'
}

/** Cookie qui garde `next` pendant l'aller-retour OAuth (pas dans `redirectTo` : liste blanche de Supabase). */
export const AUTH_NEXT_COOKIE = 'taleway-auth-next'
