import { db } from "@/db";
import { profiles, stories } from "@/db/schema";
import { deletionLimiter, rateLimit } from "@/lib/rate-limit";
import { s200, s204, s400, s403, s404, s500 } from "@/lib/responses";
import { authError, clearSessionCookies, getSupabaseAdminClient, getUserFromSupabase } from "@/lib/supabase";
import { profileIdRule } from "@/validations/rules";
import { mediaPathsOfAuthor, removeMediaFiles } from "@/services/story-media";
import { isAuthApiError } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params

    // Vérification format
    const result = profileIdRule.safeParse(id)

    if (!result.success) {
        return s400('Invalid profile id')
    }

    const validId = result.data

    // Vérification existence du profil
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, validId))

    if (!profile) {
        return s404('Profile not found')
    }

    return s200(profile)
}

export async function DELETE(_: NextRequest, { params } : { params: Promise<{ id: string }> }) {
    const { id } = await params

    const result = profileIdRule.safeParse(id)

    if (!result.success) {
        return s400('Invalid ID')
    }

    const validId = result.data

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    if (user.id != validId) {
        return s403()
    }

    const rl = await rateLimit(deletionLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    // Fichiers des médias de ses histoires (ADR 0039) : relevés avant toute suppression (une cascade depuis
    // auth.users effacerait les lignes avant qu'on les lise), effacés une fois le compte supprimé.
    const mediaPaths = await mediaPathsOfAuthor(db, user.id)

    // Compte GoTrue d'abord (erreur n°19), puis les données applicatives
    const supabase = getSupabaseAdminClient()
    const { error } = await supabase.auth.admin.deleteUser(validId)

    if (error) {
        if (isAuthApiError(error) && error.status && error.status < 500) {
            return authError(error.status, error.message)
        }

        console.error("[profile/[id]]", error)

        return s500()
    }

    // Compte supprimé : la session de cet appareil ne sert plus, ses cookies sont effacés ; ses fichiers aussi
    await clearSessionCookies()
    await removeMediaFiles(mediaPaths)

    // Toutes ses histoires (brouillons, publiées, archivées) puis son profil (décision PO 2026-12-02).
    // Marque-pages : ceux des lecteurs sur ces histoires et les siens partent en cascade (FK).
    // À l'arrivée du payant : anonymiser et archiver ses histoires payantes au lieu de les supprimer (DESIGN.md §8).
    // Médias : lignes effacées en cascade avec les histoires
    let profile: { id: string } | undefined
    try {
        profile = await db.transaction(async (tx) => {
            await tx.delete(stories).where(eq(stories.profileId, user.id))
            const [deleted] = await tx.delete(profiles).where(eq(profiles.id, user.id)).returning({ id: profiles.id })
            return deleted
        })
    } catch (dbError) {
        // Compte GoTrue déjà supprimé : profil et histoires restent orphelins (à nettoyer), erreur générique au client
        console.error("[profile/[id]] suppression des données après celle du compte GoTrue", dbError)
        return s500()
    }

    if (!profile) {
        return s404('Profile not found')
    }

    return s204()
}