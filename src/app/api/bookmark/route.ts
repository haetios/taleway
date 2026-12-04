import { s200 } from "@/lib/responses";
import { getUserFromSupabase } from "@/lib/supabase";
import { listLibrary } from "@/services/library";
import { NextResponse } from "next/server";

/**
 * Pas de POST : seul le serveur écrit le marque-page, en lisant (POST /api/read/{slug}, ADR 0040) ; un marque-page
 * posé par le client permettrait de sauter à n'importe quelle page.
 */

/** Bibliothèque : marque-pages de l'utilisateur sur des histoires publiées, dernière lecture d'abord. */
export async function GET() {
    const user = await getUserFromSupabase()
    if (user instanceof NextResponse) return user

    return s200(await listLibrary(user.id))
}
