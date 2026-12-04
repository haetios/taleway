import { db } from "@/db";
import { stories, StoryStatus } from "@/db/schema";
import { parseJsonBody } from "@/lib/parse-json-body";
import { rateLimit, storyCreationLimiter } from "@/lib/rate-limit";
import { s200, s201, s400, s409 } from "@/lib/responses";
import { buildSlug } from "@/lib/slug";
import { getUserFromSupabase } from "@/lib/supabase";
import { listPublishedStories } from "@/services/story-catalog";
import { createStoryGraph } from "@/story/create";
import { titleRule } from "@/validations/rules/title";
import { queryParamSchema } from "@/validations/schemas/query-params";
import { and, eq, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {

    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body

    // Vérification format
    const result = titleRule.safeParse((body as { title?: string }).title)

    if (!result.success) {
        return s400('Invalid title')
    }

    const validTitle = result.data

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    // Rate limit
    const rl = await rateLimit(storyCreationLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    // Vérification existence du titre
    const [existingTitle] = await db
        .select({ id: stories.id })
        .from(stories)
        .where(and(
            eq(stories.title, validTitle),
            eq(stories.profileId, user.id),
            ne(stories.status, StoryStatus.archived)
        ))
        .limit(1)

    if (existingTitle) {
        return s409('One of your books has already this title')
    }

    // Ajout du roman
    const [createdStory] = await db.insert(stories).values({
        profileId: user.id,
        title: validTitle,
        slug: buildSlug(validTitle),
        // Nouvelle histoire : le Début seul (décision PO 2026-12-04)
        graph: createStoryGraph()
    }).returning({ slug: stories.slug })

    return s201(createdStory)
}

export async function GET(request: NextRequest) {
    // Vérification format
    const result = queryParamSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams))

    if (!result.success) {
        return s400(result.error.issues[0].message)
    }

    // Catalogue paginé (services/story-catalog.ts)
    const { data, meta } = await listPublishedStories(result.data)

    return s200(data, meta)
}
