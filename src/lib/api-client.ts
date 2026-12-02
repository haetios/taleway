/**
 * Client HTTP du front vers l'API Taleway (même origine, cookies de session inclus).
 * Ne lève jamais : renvoie le statut, les données (`{ data }`) ou le détail problem+json.
 * Les messages affichés à l'utilisateur sont choisis par l'appelant selon `status`
 * (le `detail` de l'API est en anglais et destiné au debug).
 */

export type ApiResult<T, M = unknown> = {
    ok: boolean
    /** Statut HTTP ; 0 = erreur réseau (serveur injoignable) */
    status: number
    data?: T
    /** Métadonnées d'une liste paginée (`{ data, meta }`, ex : GET /api/story) */
    meta?: M
    detail?: string
    /** Header Retry-After (secondes) sur un 429 */
    retryAfter?: number
}

export async function api<T = unknown, M = unknown>(
    path: string,
    { method = 'GET', body }: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: unknown } = {}
): Promise<ApiResult<T, M>> {
    let response: Response
    try {
        response = await fetch(`/api${path}`, {
            method,
            headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
            body: body !== undefined ? JSON.stringify(body) : undefined,
            credentials: 'same-origin',
        })
    } catch {
        return { ok: false, status: 0 }
    }

    const retryAfter = Number(response.headers.get('Retry-After')) || undefined
    const json = await response.json().catch(() => null) as { data?: T, meta?: M, detail?: string } | null

    return {
        ok: response.ok,
        status: response.status,
        data: json?.data,
        meta: json?.meta,
        detail: json?.detail,
        retryAfter,
    }
}
