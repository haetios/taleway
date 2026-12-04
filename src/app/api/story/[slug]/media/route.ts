import { parseJsonBody } from "@/lib/parse-json-body"
import { mediaUploadLimiter, rateLimit } from "@/lib/rate-limit"
import { s200, s201, s400, s404, s409, s500 } from "@/lib/responses"
import { getUserFromSupabase } from "@/lib/supabase"
import { listStoryMedia, reserveMedia } from "@/services/story-media"
import { slugRule } from "@/validations/rules/slug"
import { reserveMediaSchema } from "@/validations/schemas/media"
import { NextRequest, NextResponse } from "next/server"

/** Médiathèque d'une histoire (ADR 0039, docs/API.yml) : liste + quota, et étape 1 de l'envoi. */

type Context = { params: Promise<{ slug: string }> }

export async function GET(_: NextRequest, { params }: Context) {
    const slug = slugRule.safeParse((await params).slug)
    if (!slug.success) return s400('Invalid slug')

    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    const media = await listStoryMedia(user.id, slug.data)
    if (!media) return s404('Story not found')
    return s200(media.data, media.meta)
}

export async function POST(request: NextRequest, { params }: Context) {
    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body

    const file = reserveMediaSchema.safeParse(body)
    if (!file.success) return s400(file.error.issues[0].message)
    const slug = slugRule.safeParse((await params).slug)
    if (!slug.success) return s400('Invalid slug')

    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    const rl = await rateLimit(mediaUploadLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    const result = await reserveMedia(user.id, slug.data, file.data)
    if (!result.ok) {
        if (result.reason === 'invalid') return s400(result.detail)
        if (result.reason === 'storage') return s500()
        return result.reason === 'quota' ? s409('Story media quota exceeded') : s404('Story not found')
    }
    return s201({ id: result.id, uploadUrl: result.uploadUrl, mime: result.mime })
}
