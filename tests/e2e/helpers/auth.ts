/**
 * Connexion E2E via l'API (plus rapide et déterministe que de remplir /auth à chaque test).
 * `page.request` partage le cookie jar du contexte navigateur : la session posée par
 * /api/auth/verify est ensuite utilisée par les navigations de la page.
 */

import { expect, type APIRequestContext, type Page } from "@playwright/test"
import { getOtpCode } from "../../helpers/mailpit"

export interface E2EUser {
    email: string
    /** null si la session est ouverte sans profil (pseudo jamais choisi) */
    username: string | null
}

/** Identifiant unique par appel : base réelle partagée entre les runs (Date.now + aléa). */
export function runId(): string {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
}

/**
 * Ouvre une session : OTP → verify → (profil si `withProfile`).
 * `withProfile: false` = utilisateur authentifié sans fiche profiles (état « Choisir mon pseudo »).
 */
export async function login(page: Page, options: { withProfile?: boolean } = {}): Promise<E2EUser> {
    return loginWith(page.request, options)
}

/**
 * Même circuit que `login`, sur n'importe quel contexte de requêtes (ex. `playwright.request.newContext()`
 * dans un `beforeAll`, pour créer des auteurs de fixtures sans page).
 */
export async function loginWith(
    request: APIRequestContext,
    { withProfile = true }: { withProfile?: boolean } = {},
): Promise<E2EUser> {
    const id = runId()
    const email = `e2e-${id}@taleway.dev`
    // pseudo : lettres/chiffres/_ , 3+ caractères
    const username = `e2e_${id}`

    const otp = await request.post("/api/auth", { data: { email } })
    expect(otp.ok(), `POST /api/auth → ${otp.status()}`).toBeTruthy()

    const token = await getOtpCode(email)
    const verify = await request.post("/api/auth/verify", { data: { email, token } })
    expect(verify.status(), `POST /api/auth/verify pour ${email}`).toBe(200)

    if (!withProfile) return { email, username: null }

    const profile = await request.post("/api/auth/profile", { data: { username } })
    expect(profile.status(), `POST /api/auth/profile pour ${email}`).toBe(201)

    return { email, username }
}
