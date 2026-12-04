import { parseJsonBody } from "@/lib/parse-json-body"
import { deletionLimiter, rateLimit } from "@/lib/rate-limit"
import { s200, s204, s400, s404 } from "@/lib/responses"
import { getUserFromSupabase } from "@/lib/supabase"
import { confirmMedia, deleteMedia } from "@/services/story-media"
import { slugRule } from "@/validations/rules/slug"
import { confirmMediaSchema, mediaIdRule } from "@/validations/schemas/media"
import { NextRequest, NextResponse } from "next/server"

/** Un média d'une histoire (ADR 0039, docs/API.yml) : étape 3 de l'envoi (validation) et suppression partout. */

type Context = { params: Promise<{ slug: string, id: string }> }

async function parseParams(params: Context['params']) {
    const { slug, id } = await params
    const validSlug = slugRule.safeParse(slug)
    const validId = mediaIdRule.safeParse(id)
    if (!validSlug.success) return s400('Invalid slug')
    if (!validId.success) return s400('Invalid media id')
    return { slug: validSlug.data, id: validId.data }
}

export async function PUT(request: NextRequest, { params }: Context) {
    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body
    if (!confirmMediaSchema.safeParse(body).success) return s400('Expected { "status": "ready" }')
    const target = await parseParams(params)
    if (target instanceof NextResponse) return target

    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    const result = await confirmMedia(user.id, target.slug, target.id)
    if (!result.ok) return result.reason === 'not-found' ? s404('Media not found') : s400(result.detail)
    return s200(result.media)
}

// request inutilisé mais REQUIS en 1er argument (erreur n°12)
export async function DELETE(_: NextRequest, { params }: Context) {
    const target = await parseParams(params)
    if (target instanceof NextResponse) return target

    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    const rl = await rateLimit(deletionLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    if (!(await deleteMedia(user.id, target.slug, target.id))) return s404('Media not found')
    return s204()
}
