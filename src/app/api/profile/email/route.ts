import { isAuthApiError } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { parseJsonBody } from "@/lib/parse-json-body";
import { emailChangeLimiter, rateLimit } from "@/lib/rate-limit";
import { s202, s400, s409, s500 } from "@/lib/responses";
import { authError, getSupabaseServerClient, getUserFromSupabase } from "@/lib/supabase";
import { emailChangeStatus, sameEmail, setConfirmedSide } from "@/services/email-change";
import { emailRule } from "@/validations/rules";

/**
 * Demande de changement d'email : un code est envoyé à l'adresse actuelle et un à la nouvelle
 * (double confirmation). Rappeler la route renvoie de nouveaux codes. Voir services/email-change.ts.
 */
export async function POST(request: NextRequest) {
    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body

    // Vérification format
    const result = emailRule.safeParse((body as { email?: string }).email)

    if (!result.success) {
        return s400('Invalid email')
    }

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    if (sameEmail(result.data, user.email)) {
        return s400('This is already your email')
    }

    // Rate limit (chaque demande envoie deux mails)
    const rl = await rateLimit(emailChangeLimiter, user.id)
    if (rl instanceof NextResponse) return rl

    // Envoi des deux codes (GoTrue)
    const supabase = await getSupabaseServerClient()
    const { data, error } = await supabase.auth.updateUser({ email: result.data })

    if (error) {
        if (isAuthApiError(error) && error.code === 'email_exists') {
            return s409('Email already used')
        }
        if (isAuthApiError(error) && error.status && error.status < 500) {
            return authError(error.status, error.message)
        }

        console.error("[profile/email]", error)

        return s500()
    }

    // Nouveaux codes : aucune adresse n'est plus confirmée
    await setConfirmedSide(user.id, null)

    return s202(emailChangeStatus(data.user))
}
