import type { User } from "@supabase/supabase-js"
import { and, eq, isNull } from "drizzle-orm"
import { db } from "@/db"
import { profiles, type EmailChangeSides } from "@/db/schema"

/**
 * Changement d'adresse e-mail avec double confirmation (Supabase `double_confirm_changes`) :
 * `auth.updateUser({ email })` envoie un code à l'adresse actuelle ET à la nouvelle, et GoTrue
 * garde la nouvelle adresse en attente (`user.new_email`) jusqu'à ce que les deux codes soient
 * validés par `auth.verifyOtp({ type: 'email_change' })`, dans n'importe quel ordre.
 *
 * Garde anti double validation (faille trouvée le 2026-12-03, CLAUDE.md n°33) : GoTrue compte
 * DEUX validations du MÊME code comme la double confirmation. L'API mémorise donc l'adresse déjà
 * confirmée (`profiles.email_change_confirmed`) et refuse de la revalider.
 * Contrat : docs/API.yml (POST /api/profile/email, POST /api/profile/email/verify).
 */

export type EmailChangeSide = keyof typeof EmailChangeSides
export type EmailChangeStatus = { email: string, pendingEmail: string | null }

/** Adresses comparées sans tenir compte de la casse (GoTrue les stocke en minuscules). */
export function sameEmail(a: string | undefined, b: string | undefined): boolean {
    return Boolean(a && b && a.toLowerCase() === b.toLowerCase())
}

/** Adresse actuelle + adresse en attente de confirmation (null si aucun changement en cours). */
export function emailChangeStatus(user: User): EmailChangeStatus {
    return { email: user.email ?? '', pendingEmail: user.new_email || null }
}

/** Enregistre l'adresse confirmée (`null` : nouveau changement demandé, ou changement abouti). */
export async function setConfirmedSide(profileId: string, side: EmailChangeSide | null): Promise<void> {
    await db.update(profiles).set({ emailChangeConfirmed: side }).where(eq(profiles.id, profileId))
}

/**
 * Réserve `side` AVANT d'appeler GoTrue, de façon atomique (update conditionnel) :
 *   'claimed'    → aucune adresse confirmée : `side` est réservé (à libérer si GoTrue refuse le code) ;
 *   'completing' → l'autre adresse est déjà confirmée : ce code termine le changement ;
 *   'already'    → `side` est déjà confirmé : refuser (sinon GoTrue changerait l'adresse) ;
 *   'no-profile' → compte sans profil.
 */
export async function claimSide(profileId: string, side: EmailChangeSide): Promise<'claimed' | 'completing' | 'already' | 'no-profile'> {
    const [claimed] = await db
        .update(profiles)
        .set({ emailChangeConfirmed: side })
        .where(and(eq(profiles.id, profileId), isNull(profiles.emailChangeConfirmed)))
        .returning({ id: profiles.id })
    if (claimed) return 'claimed'

    const [profile] = await db
        .select({ confirmed: profiles.emailChangeConfirmed })
        .from(profiles)
        .where(eq(profiles.id, profileId))
    if (!profile) return 'no-profile'
    return profile.confirmed === side ? 'already' : 'completing'
}

/** Annule une réservation de `claimSide` (code refusé par GoTrue). */
export async function releaseSide(profileId: string, side: EmailChangeSide): Promise<void> {
    await db
        .update(profiles)
        .set({ emailChangeConfirmed: null })
        .where(and(eq(profiles.id, profileId), eq(profiles.emailChangeConfirmed, side)))
}
