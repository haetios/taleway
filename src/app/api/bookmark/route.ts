import { db } from "@/db";
import { bookmarks, stories, StoryStatus } from "@/db/schema";
import { parseJsonBody } from "@/lib/parse-json-body";
import { bookmarkLimiter, rateLimit } from "@/lib/rate-limit";
import { s200, s400, s404 } from "@/lib/responses";
import { getUserFromSupabase } from "@/lib/supabase";
import { bookmarkSchema } from "@/validations/schemas/bookmark";
import { listLibrary } from "@/services/library";
import { and, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

/** Bibliothèque : marque-pages de l'utilisateur sur des histoires publiées, dernière lecture d'abord. */
export async function GET() {
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    return s200(await listLibrary(user.id))
}

export async function POST(request: NextRequest) {
    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body

    // Vérification format
    const result = bookmarkSchema.safeParse(body)

    if (!result.success) {
        return s400(result.error.issues[0].message)
    }

    const { slug, nodeId, variables } = result.data

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    // Rate limit
    const rl = await rateLimit(bookmarkLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    // Vérification existence du roman
    const [existingStory] = await db
        .select({ id: stories.id })
        .from(stories)
        .where(
            and(
                eq(stories.slug, slug),
                eq(stories.status, StoryStatus.published),
            )
        )

    if (!existingStory) {
        return s404('Story not found')
    }

    // Création ou mise à jour du marque-page
    await db.insert(bookmarks)
    .values({ storyId: existingStory.id, profileId: user.id, nodeId, variables })
    .onConflictDoUpdate({
        target: [bookmarks.profileId, bookmarks.storyId],
        // updatedAt = date de dernière lecture (tri de la bibliothèque) : posé explicitement sur l'upsert, horloge de la base
        set: { nodeId, variables, updatedAt: sql`now()` },
    })

    return s200()
}