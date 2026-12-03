import { and, eq, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { isUniqueViolation } from "@/lib/db-errors";
import { parseJsonBody } from "@/lib/parse-json-body";
import { rateLimit, settingsLimiter } from "@/lib/rate-limit";
import { s200, s204, s400, s404, s409 } from "@/lib/responses";
import { getUserFromSupabase } from "@/lib/supabase";
import { getAccountSettings } from "@/services/account-settings";
import { settingsSchema } from "@/validations/schemas/settings";

/** Paramètres du compte connecté (page /settings) : adresse (et changement en attente), pseudo, bio. */
export async function GET() {

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    // Vérification profil
    const settings = await getAccountSettings(user)

    if (!settings) {
        return s404()
    }

    return s200(settings)
}

/** Pseudo et/ou bio. L'email se change par POST /api/profile/email (double confirmation). */
export async function PUT(request: NextRequest) {
    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body

    // Vérification format (objet strict : `email` ou tout autre champ → 400)
    const result = settingsSchema.safeParse(body)

    if (!result.success) {
        return s400(result.error.issues[0].message)
    }

    const { username, bio } = result.data

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    // Rate limit
    const rl = await rateLimit(settingsLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    // Vérification profil
    const [existingProfile] = await db
        .select({ username: profiles.username })
        .from(profiles)
        .where(eq(profiles.id, user.id))

    if (!existingProfile) {
        return s404('Profile not found')
    }

    // Vérification du pseudo : pris par un AUTRE compte (renvoyer son propre pseudo n'est pas un conflit)
    if (username && username !== existingProfile.username) {
        const [usernameOwner] = await db
            .select({ id: profiles.id })
            .from(profiles)
            .where(and(eq(profiles.username, username), ne(profiles.id, user.id)))

        if (usernameOwner) {
            return s409('Username already used')
        }
    }

    // Mise à jour du profil (bio vide = effacée ; champ absent = inchangé)
    try {
        await db
            .update(profiles)
            .set({ username, bio: bio === undefined ? undefined : bio || null })
            .where(eq(profiles.id, user.id))
    } catch (error) {
        // Pseudo pris entre le contrôle et l'écriture (requêtes concurrentes)
        if (isUniqueViolation(error)) return s409('Username already used')
        throw error
    }

    return s204()
}
