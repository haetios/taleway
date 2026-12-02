import { cache } from "react"
import { eq } from "drizzle-orm"
import { connection } from "next/server"
import { db } from "@/db"
import { profiles } from "@/db/schema"
import { getSupabaseServerClient } from "@/lib/supabase"

/** Utilisateur courant vu par l'interface ; `username` null = session ouverte mais profil pas encore créé. */
export type CurrentUser = { id: string, username: string | null }

/**
 * Lit la session (cookies) côté serveur pour l'affichage (header, pages).
 * Lecture de requête : à appeler sous un <Suspense> (cacheComponents).
 * Mémoïsé par requête (React `cache`) : plusieurs composants (barre + menu mobile, pages)
 * peuvent l'appeler sans multiplier les appels GoTrue / requêtes SQL.
 * Les écritures restent protégées par les route handlers (getUserFromSupabase).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
    // supabase-js lit l'heure (Date.now, expiration du jeton) : interdit en prérendu (y compris prefetch
    // runtime où les cookies sont dispo) → arrêt explicite du prérendu ici
    await connection()

    const supabase = await getSupabaseServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return null

    const [profile] = await db
        .select({ username: profiles.username })
        .from(profiles)
        .where(eq(profiles.id, user.id))

    return { id: user.id, username: profile?.username ?? null }
})
