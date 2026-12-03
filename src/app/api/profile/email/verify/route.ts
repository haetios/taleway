import { isAuthApiError } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { parseJsonBody } from "@/lib/parse-json-body";
import { s200, s400, s500 } from "@/lib/responses";
import { authError, getSupabaseServerClient, getUserFromSupabase } from "@/lib/supabase";
import { emailChangeStatus, sameEmail } from "@/services/email-change";
import { verifyOtpSchema } from "@/validations/schemas/verify-otp";

/**
 * Validation d'un des deux codes du changement d'email. `email` = l'adresse qui a reçu le code
 * (actuelle ou nouvelle). Premier code → changement toujours en attente ; second → adresse changée.
 */
export async function POST(request: NextRequest) {
    const body = await parseJsonBody(request)
    if (body instanceof NextResponse) return body

    // Vérification format
    const result = verifyOtpSchema.safeParse(body)

    if (!result.success) {
        return s400(result.error.issues[0].message)
    }

    const { email, token } = result.data

    // Vérification authentification
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    // Vérification du changement en attente
    if (!user.new_email) {
        return s400('No pending email change')
    }

    if (!sameEmail(email, user.email) && !sameEmail(email, user.new_email)) {
        return s400('This email is not part of the pending change')
    }

    // Vérification du code (GoTrue relaie 403 code invalide/expiré, 429)
    const supabase = await getSupabaseServerClient()
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email_change' })

    if (error) {
        if (isAuthApiError(error) && error.status && error.status < 500) {
            return authError(error.status, error.message)
        }

        console.error("[profile/email/verify]", error)

        return s500()
    }

    // État après ce code : relu côté GoTrue (adresse changée seulement après le second)
    const updated = await getUserFromSupabase()
    if (updated instanceof NextResponse) return updated

    return s200(emailChangeStatus(updated))
}
