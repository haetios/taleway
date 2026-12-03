import { NextResponse, type NextRequest } from "next/server"
import { getAuthorByUsername } from "@/services/author-profile"

/**
 * Pages auteur `/@pseudo` → `/author/[username]` (un dossier `@x` est un slot parallèle dans Next).
 * L'existence du pseudo est vérifiée ICI, avant le rendu : avec Cache Components, un `notFound()`
 * appelé pendant la requête arrive après l'envoi de l'en-tête (statut 200). Pseudo inconnu →
 * réécriture vers une page qui appelle `notFound()` au prérendu, donc un vrai statut 404.
 */
export async function proxy(request: NextRequest) {
    const username = decodeUsername(request.nextUrl.pathname.slice('/@'.length))
    const url = request.nextUrl.clone()
    url.pathname = username !== null && (await getAuthorByUsername(username))
        ? `/author/${encodeURIComponent(username)}`
        : '/author/auteur-introuvable'
    return NextResponse.rewrite(url)
}

/** Segment d'URL décodé ; null si l'encodage est invalide (ex. `/@%E0%A4%A`) → traité comme pseudo inconnu (404). */
function decodeUsername(segment: string): string | null {
    try {
        return decodeURIComponent(segment)
    } catch {
        return null
    }
}

export const config = {
    matcher: '/@:username',
}
