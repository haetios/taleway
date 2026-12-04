import { AUTH_NEXT_COOKIE, safeNext } from "@/lib/auth-next";
import { getSupabaseServerClient } from "@/lib/supabase";
import { NextRequest, NextResponse } from "next/server";

/**
 * Retour OAuth (Discord/Google) : le provider redirige ici avec un code
 * d'autorisation. On l'échange contre une session (le verifier PKCE,
 * stocké en cookie au départ par /api/auth/oauth/[provider], est relu
 * automatiquement par le client SSR), puis on renvoie l'utilisateur
 * vers la suite du flux (choix du pseudo si profil absent).
 *
 * Erreurs : redirection vers /auth?error=... (le navigateur ne sait pas
 * lire un problem+json sur une 302).
 * Retour après connexion (ADR 0041) : le `next` gardé en cookie au départ
 * est relu, revalidé, effacé et transmis à /auth (succès comme erreur).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const oauthError = searchParams.get("error")
  const next = safeNext(request.cookies.get(AUTH_NEXT_COOKIE)?.value)

  /** Redirection vers /auth avec ses paramètres (+ next), cookie de next effacé. */
  const toAuth = (params: Record<string, string> = {}) => {
    const url = new URL("/auth", request.url)
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    if (next) url.searchParams.set("next", next)
    const response = NextResponse.redirect(url)
    if (request.cookies.has(AUTH_NEXT_COOKIE)) response.cookies.delete(AUTH_NEXT_COOKIE)
    return response
  }

  // Le provider peut renvoyer une erreur explicite (refus de consentement...)
  if (oauthError) return toAuth({ error: oauthError })

  if (!code) return toAuth({ error: "missing_code" })

  const supabase = await getSupabaseServerClient()

  const { error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    // Code expiré/consommé ou verifier PKCE absent : pas de distinction
    // utile côté navigateur — redirection d'échec générique.
    console.error("[auth/callback]", error)
    return toAuth({ error: "exchange_failed" })
  }

  // Session posée (cookie sb-... joint automatiquement). Prochaine étape
  // du flux : le front vérifie GET /profile/settings — 404 = profil à créer.
  return toAuth()
}
