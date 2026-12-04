import { NextRequest, NextResponse } from "next/server"
import { parseJsonBody } from "@/lib/parse-json-body"
import { rateLimit, readingLimiter } from "@/lib/rate-limit"
import { READ_CONFLICT } from "@/lib/reading-errors"
import { s200, s400, s404, s409 } from "@/lib/responses"
import { getCurrentUser } from "@/lib/session"
import { readStep } from "@/services/reading"
import { slugRule } from "@/validations/rules/slug"
import { readSchema } from "@/validations/schemas/read"

/**
 * Lecture d'une histoire publiée (ADR 0040, docs/API.yml) : page courante, choix, recommencer. Session
 * facultative : connecté (avec profil) → marque-page écrit à chaque page ; sinon → jeton d'état signé.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const slugResult = slugRule.safeParse(slug)
    if (!slugResult.success) return s400('Invalid slug')

    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body
    const result = readSchema.safeParse(body)
    if (!result.success) return s400(result.error.issues[0].message)

    // Session sans profil (pseudo pas encore choisi) : lecture sans compte (le marque-page exige un profil, erreur n°11)
    const user = await getCurrentUser()
    const profileId = user?.username ? user.id : null

    const rl = await rateLimit(readingLimiter, profileId ?? `ip:${clientIp(request)}`)
    if (rl) return rl

    const outcome = await readStep(slugResult.data, profileId, result.data)
    if (outcome.ok) return s200(outcome.page)
    switch (outcome.reason) {
        case 'not-found': return s404('Story not found')
        case 'choice-unavailable': return s409(READ_CONFLICT.choiceUnavailable)
        case 'unreadable': return s409(READ_CONFLICT.storyBlocked)
    }
}

/** IP du lecteur sans compte : `x-real-ip` (posé par l'hébergeur), sinon la première de `x-forwarded-for`. */
function clientIp(request: NextRequest): string {
    return request.headers.get('x-real-ip')
        ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim()
        ?? 'unknown'
}
