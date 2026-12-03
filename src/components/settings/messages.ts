/** Messages communs aux cartes de /settings (tutoiement, docs/DESIGN.md §5 « Paramètres »). */

/** 429 : délai réel renvoyé par l'API (header Retry-After). */
export function tooManyAttempts(retryAfter?: number): string {
    return `Trop de tentatives. Réessaie dans ${retryAfter ?? 60} s.`
}

export const GENERIC_ERROR = 'Une erreur est survenue. Réessaie dans quelques instants.'
