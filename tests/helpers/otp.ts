/**
 * Code de connexion sans e-mail pour les fixtures de test : l'API admin de Supabase crée le compte (adresse
 * confirmée) et génère un code OTP valide, que `POST /api/auth/verify` (`verifyOtp({ type: 'email' })`) accepte
 * comme celui d'un vrai e-mail. Aucun e-mail n'est envoyé (ni Mailpit, ni charge sur GoTrue).
 * À réserver aux tests qui ont juste BESOIN d'un utilisateur connecté : les tests du parcours e-mail lui-même
 * (`/api/auth`, page /auth, changement d'e-mail, limites OTP) gardent `POST /api/auth` + `getOtpCode` (Mailpit).
 */

import "dotenv/config"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

let admin: SupabaseClient | undefined

function adminClient(): SupabaseClient {
  if (!admin) {
    const url = process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SECRET_KEY
    if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SECRET_KEY manquants (.env)")
    admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  }
  return admin
}

/** Crée le compte `email` (déjà confirmé) et renvoie un code OTP à 6 chiffres pour `verify`. */
export async function createUserOtp(email: string): Promise<string> {
  const client = adminClient()
  const created = await client.auth.admin.createUser({ email, email_confirm: true })
  if (created.error) throw new Error(`admin.createUser « ${email} » : ${created.error.message}`)
  const link = await client.auth.admin.generateLink({ type: "magiclink", email })
  const otp = link.data?.properties?.email_otp
  if (link.error || !otp) throw new Error(`admin.generateLink « ${email} » : ${link.error?.message ?? "pas de code"}`)
  return otp
}
