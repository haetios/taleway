/** Page publique d'un auteur : `/@pseudo` (réécrite vers /author/[username] par src/proxy.ts). Module neutre. */
export function authorHref(username: string): string {
    return `/@${encodeURIComponent(username)}`
}
