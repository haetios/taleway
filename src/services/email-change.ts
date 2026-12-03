import type { User } from "@supabase/supabase-js"

/**
 * Changement d'adresse e-mail avec double confirmation (Supabase `double_confirm_changes`) :
 * `auth.updateUser({ email })` envoie un code à l'adresse actuelle ET à la nouvelle, et GoTrue
 * garde la nouvelle adresse en attente (`user.new_email`) jusqu'à ce que les deux codes soient
 * validés par `auth.verifyOtp({ type: 'email_change' })`, dans n'importe quel ordre.
 * Contrat : docs/API.yml (POST /api/profile/email, POST /api/profile/email/verify).
 */

export type EmailChangeStatus = { email: string, pendingEmail: string | null }

/** Adresses comparées sans tenir compte de la casse (GoTrue les stocke en minuscules). */
export function sameEmail(a: string | undefined, b: string | undefined): boolean {
    return Boolean(a && b && a.toLowerCase() === b.toLowerCase())
}

/** Adresse actuelle + adresse en attente de confirmation (null si aucun changement en cours). */
export function emailChangeStatus(user: User): EmailChangeStatus {
    return { email: user.email ?? '', pendingEmail: user.new_email || null }
}
