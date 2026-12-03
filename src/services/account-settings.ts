import type { User } from "@supabase/supabase-js"
import { eq } from "drizzle-orm"
import { db } from "@/db"
import { profiles } from "@/db/schema"
import { emailChangeStatus, type EmailChangeSide, type EmailChangeStatus } from "./email-change"

type AccountSettings = EmailChangeStatus & {
    /** Adresse dont le code est déjà accepté pour le changement en cours (null si aucun) */
    emailChangeConfirmed: EmailChangeSide | null
    username: string
    bio: string | null
}

/**
 * Paramètres du compte (GET /api/profile/settings et page /settings) : adresse et changement
 * en attente (GoTrue), pseudo et bio (profil). null si le compte n'a pas encore de profil (pseudo).
 */
export async function getAccountSettings(user: User): Promise<AccountSettings | null> {
    const [profile] = await db
        .select({ username: profiles.username, bio: profiles.bio, emailChangeConfirmed: profiles.emailChangeConfirmed })
        .from(profiles)
        .where(eq(profiles.id, user.id))

    if (!profile) return null

    const status = emailChangeStatus(user)
    return {
        ...status,
        emailChangeConfirmed: status.pendingEmail ? profile.emailChangeConfirmed : null,
        username: profile.username,
        bio: profile.bio || null,
    }
}
