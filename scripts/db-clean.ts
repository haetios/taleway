/**
 * `pnpm db:clean` — purge des données de test de la base LOCALE (décision PO 2026-12-03) :
 * comptes `@taleway.dev` (GoTrue + profil), leurs histoires (+ marque-pages en cascade) et les
 * histoires sans auteur (créées détachées par les tests). À lancer APRÈS un passage de tests,
 * jamais pendant (les tests en cours perdraient leurs comptes).
 * Refuse de s'exécuter si Supabase ou la base ne sont pas locaux.
 */

import { createClient } from "@supabase/supabase-js"
import { inArray, isNull } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import { profiles, stories } from "../src/db/schema"

const TEST_DOMAIN = "@taleway.dev"
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"]

function assertLocal(name: string, value: string | undefined): string {
    if (!value) throw new Error(`${name} manquant (.env)`)
    if (!LOCAL_HOSTS.includes(new URL(value).hostname)) {
        throw new Error(`${name} ne pointe pas vers une machine locale : nettoyage refusé`)
    }
    return value
}

async function main() {
    const supabaseUrl = assertLocal("SUPABASE_URL", process.env.SUPABASE_URL)
    const databaseUrl = assertLocal("DATABASE_URL", process.env.DATABASE_URL)
    const secretKey = process.env.SUPABASE_SECRET_KEY
    if (!secretKey) throw new Error("SUPABASE_SECRET_KEY manquant (.env)")

    const admin = createClient(supabaseUrl, secretKey, { auth: { autoRefreshToken: false, persistSession: false } })
    const db = drizzle(databaseUrl)

    // Comptes de test : adresse actuelle OU adresse en attente en @taleway.dev
    const ids: string[] = []
    for (let page = 1; ; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
        if (error) throw error
        for (const user of data.users) {
            if (user.email?.endsWith(TEST_DOMAIN) || user.new_email?.endsWith(TEST_DOMAIN)) ids.push(user.id)
        }
        if (data.users.length < 1000) break
    }

    let deletedStories = 0
    let deletedProfiles = 0
    for (let i = 0; i < ids.length; i += 500) {
        const batch = ids.slice(i, i + 500)
        deletedStories += (await db.delete(stories).where(inArray(stories.profileId, batch)).returning({ id: stories.id })).length
        deletedProfiles += (await db.delete(profiles).where(inArray(profiles.id, batch)).returning({ id: profiles.id })).length
    }
    const orphans = (await db.delete(stories).where(isNull(stories.profileId)).returning({ id: stories.id })).length

    // Comptes GoTrue (par lots parallèles de 10)
    let deletedUsers = 0
    for (let i = 0; i < ids.length; i += 10) {
        const results = await Promise.all(ids.slice(i, i + 10).map((id) => admin.auth.admin.deleteUser(id)))
        deletedUsers += results.filter((result) => !result.error).length
    }

    console.log(`db:clean — ${deletedUsers}/${ids.length} comptes, ${deletedProfiles} profils, ${deletedStories + orphans} histoires (dont ${orphans} sans auteur) supprimés.`)
    process.exit(0)
}

main().catch((error) => {
    console.error("db:clean a échoué :", error instanceof Error ? error.message : error)
    process.exit(1)
})
