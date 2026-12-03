import { eq } from "drizzle-orm"
import { db } from "@/db"
import { profiles } from "@/db/schema"

/**
 * Profil public d'un auteur par pseudo exact (sensible à la casse, comme l'unicité en base).
 * Utilisé par src/proxy.ts (existence → 404 avant le rendu) et la page /@pseudo.
 */
export async function getAuthorByUsername(username: string) {
    const [author] = await db
        .select({ id: profiles.id, username: profiles.username, bio: profiles.bio, createdAt: profiles.createdAt })
        .from(profiles)
        .where(eq(profiles.username, username))
    return author ?? null
}
