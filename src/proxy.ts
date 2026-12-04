import { NextResponse, type NextRequest } from "next/server"
import { getAuthorByUsername } from "@/services/author-profile"
import { isReadable } from "@/services/reading"

/**
 * Lecteur `/read/{slug}` : histoire inconnue ou non publiée → 404 réel (même principe que ci-dessous).
 * Pages auteur `/@pseudo` → `/author/[username]` (un dossier `@x` est un slot parallèle dans Next) ;
 * `/author/{pseudo}` en accès direct → redirection vers `/@pseudo` (404 réel pour un pseudo inconnu).
 * L'existence du pseudo est vérifiée ICI, avant le rendu : avec Cache Components, un `notFound()`
 * appelé pendant la requête arrive après l'envoi de l'en-tête (statut 200). Pseudo inconnu →
 * réécriture vers une page qui appelle `notFound()` au prérendu, donc un vrai statut 404.
 */
export async function proxy(request: NextRequest) {
    // Lecteur : histoire inconnue ou non publiée → vrai 404 (ADR 0040)
    if (request.nextUrl.pathname.startsWith('/read/')) {
        const slug = decodeSegment(request.nextUrl.pathname.slice('/read/'.length))
        if (slug !== null && await isReadable(slug)) return NextResponse.next()
        const url = request.nextUrl.clone()
        url.pathname = '/read/histoire-introuvable'
        return NextResponse.rewrite(url)
    }

    // Adresse technique /author/{pseudo} → adresse publique (redirection permanente), qui passe ensuite ici
    if (request.nextUrl.pathname.startsWith('/author/')) {
        const url = request.nextUrl.clone()
        url.pathname = `/@${request.nextUrl.pathname.slice('/author/'.length)}`
        return NextResponse.redirect(url, 308)
    }

    const username = decodeSegment(request.nextUrl.pathname.slice('/@'.length))
    const url = request.nextUrl.clone()
    url.pathname = username !== null && (await getAuthorByUsername(username))
        ? `/author/${encodeURIComponent(username)}`
        : '/author/auteur-introuvable'
    return NextResponse.rewrite(url)
}

/** Segment d'URL décodé ; null si l'encodage est invalide (ex. `/@%E0%A4%A`) → traité comme inconnu (404). */
function decodeSegment(segment: string): string | null {
    try {
        return decodeURIComponent(segment)
    } catch {
        return null
    }
}

export const config = {
    // Les réécritures faites ici vers /author/… ne repassent pas par le proxy : pas de boucle
    matcher: ['/@:username', '/author/:username', '/read/:slug'],
}
