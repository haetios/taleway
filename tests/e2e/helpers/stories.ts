/**
 * Fixtures « histoires » pour les specs E2E : auteurs et histoires créés via l'API
 * (POST /api/story puis PUT /api/story/{slug}), dans un contexte de requêtes isolé par auteur
 * (son propre cookie jar → sa propre session).
 * Rate limit de création : 10 histoires/h/utilisateur → au-delà, répartir sur plusieurs auteurs.
 */

import { expect, type APIRequestContext, type PlaywrightWorkerArgs, type TestInfo } from "@playwright/test"
import { loginWith } from "./auth"

export interface Author {
    username: string
    /** Contexte de requêtes portant la session de l'auteur (à libérer avec `dispose()`). */
    api: APIRequestContext
}

export type Category = "romance" | "horror" | "adventure" | "sci_fi" | "historical" | "detective" | "fantasy"

export interface CreatedStory {
    id: number
    slug: string
    title: string
    profileId: string
}

/** Couverture embarquée (PNG 1×1) : chargement garanti, sans dépendre d'un hôte d'images. */
export const COVER_DATA_URL =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="

/** Nouvel auteur connecté (profil créé), dans son propre contexte de requêtes. */
export async function createAuthor(playwright: PlaywrightWorkerArgs["playwright"], testInfo: TestInfo): Promise<Author> {
    const api = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL })
    const { username } = await loginWith(api)
    return { username: username!, api }
}

/**
 * Crée une histoire puis lui applique `fields` (par défaut : publiée).
 * Passer `{ status: "draft" }` pour un brouillon.
 */
export async function createStory(
    author: Author,
    title: string,
    fields: { status?: "draft" | "published"; category?: Category; coverUrl?: string } = {},
): Promise<CreatedStory> {
    const created = await author.api.post("/api/story", { data: { title } })
    expect(created.status(), `POST /api/story « ${title} »`).toBe(201)
    const { slug } = (await created.json()).data as { slug: string }

    const updated = await author.api.put(`/api/story/${slug}`, { data: { status: "published", ...fields } })
    expect(updated.status(), `PUT /api/story/${slug}`).toBe(200)
    const row = (await updated.json()).data as { id: number; profileId: string }

    return { id: row.id, slug, title, profileId: row.profileId }
}

/** Supprime le profil de l'auteur (ses histoires restent publiées, détachées). */
export async function deleteAuthor(author: Author, profileId: string): Promise<void> {
    const res = await author.api.delete(`/api/profile/${profileId}`)
    expect(res.status(), `DELETE /api/profile/${profileId}`).toBe(204)
}
