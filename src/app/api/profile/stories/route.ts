import { db } from "@/db";
import { profiles } from "@/db/schema";
import { s200, s404 } from "@/lib/responses";
import { getUserFromSupabase } from "@/lib/supabase";
import { listOwnStories } from "@/services/own-stories";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

export async function GET() {

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    // Vérification profil
    const [profile] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, user.id))

    if (!profile) {
        return s404()
    }

    // Ses histoires (hors archive), plus récemment modifiée d'abord
    const storyList = await listOwnStories(profile.id)

    return s200(storyList)
}