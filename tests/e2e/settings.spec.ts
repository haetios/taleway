/**
 * Page « Paramètres » `/settings` (TODO « Ajouter page de profil et de paramètres », sous-étape 1).
 * Spec : docs/DESIGN.md §5 « Paramètres — `/settings` » (+ « Page standard ») — décisions PO 2026-12-02 :
 * une page à ancres (#profil, #email, #suppression), changement d'e-mail avec DEUX codes (adresse
 * actuelle + nouvelle, ordre indifférent), suppression du compte par modale + saisie du pseudo,
 * toutes les histoires de l'utilisateur supprimées avec son compte.
 *
 * - Les ancres font partie du contrat (URL `/settings#email`) : les cartes sont repérées par leur id.
 * - Un utilisateur neuf par test : rate limit settings (5/min/utilisateur) et base partagés entre les runs.
 * - Codes e-mail : `inboxSnapshot` + `getNewOtpCode` (l'adresse actuelle a déjà reçu le code de connexion).
 * - Hydratation : l'onglet actif d'une ancre (`/settings#email`) ne peut être calculé que côté client
 *   (le fragment n'est pas envoyé au serveur) → l'attendre sert de signal « page hydratée ».
 */

import { expect, test, type Locator, type Page } from "@playwright/test"
import { getNewOtpCode, inboxSnapshot } from "../helpers/mailpit"
import { login, loginWith, runId, type E2EUser } from "./helpers/auth"
import { publishableGraph } from "../helpers/story-graph"

const DESKTOP = { width: 1280, height: 900 }

/** Valeurs d'`aria-current` qui marquent l'élément courant. */
const CURRENT = /^(page|location|true)$/

const main = (page: Page) => page.getByRole("main")
const header = (page: Page) => page.getByRole("banner")
/** Seuls les éléments affichés (une variante masquée par CSS selon la largeur ne compte pas). */
const visible = (locator: Locator) => locator.filter({ visible: true })

/** Carte repérée par son ancre (contrat d'URL : #profil, #email, #suppression). */
const card = (page: Page, anchor: "profil" | "email" | "suppression") => main(page).locator(`[id="${anchor}"]`)
const subnavLink = (page: Page, name: "Profil" | "Adresse e-mail" | "Zone de danger") =>
    visible(main(page).getByRole("link", { name, exact: true }))

// Carte Profil
const usernameField = (page: Page) => card(page, "profil").getByRole("textbox", { name: /^Pseudo/ })
const bioField = (page: Page) => card(page, "profil").getByRole("textbox", { name: /^Bio/ })
const saveButton = (page: Page) => card(page, "profil").getByRole("button", { name: "Enregistrer", exact: true })
const cancelButton = (page: Page) => card(page, "profil").getByRole("button", { name: "Annuler", exact: true })
const bioCounter = (page: Page, n: number) => card(page, "profil").getByText(`${n} / 255`, { exact: true })

// Carte Adresse e-mail
const newAddressField = (page: Page) => card(page, "email").getByRole("textbox", { name: /^Nouvelle adresse/ })
const emailButton = (page: Page, name: string) => card(page, "email").getByRole("button", { name, exact: true })
const codeLabel = (address: string) => `Code reçu sur ${address}`
/** Contrôle nommé « Code reçu sur … » : groupe de cases OTP ou champ unique. */
const codeControl = (page: Page, address: string) =>
    card(page, "email")
        .getByRole("group", { name: codeLabel(address), exact: true })
        .or(card(page, "email").getByRole("textbox", { name: codeLabel(address), exact: true }))
/** Case à remplir : 1ʳᵉ case du groupe OTP (le collage d'un code entier se répartit) ou champ unique. */
const codeInput = (page: Page, address: string) =>
    card(page, "email")
        .getByRole("group", { name: codeLabel(address), exact: true })
        .getByRole("textbox")
        .first()
        .or(card(page, "email").getByRole("textbox", { name: codeLabel(address), exact: true }))
/** Le code de `address` peut-il encore être saisi ? (au moins une case/champ éditable : ni désactivé, ni readonly) */
async function codeIsEditable(page: Page, address: string): Promise<boolean> {
    const inputs = card(page, "email")
        .getByRole("group", { name: codeLabel(address), exact: true })
        .getByRole("textbox")
        .or(card(page, "email").getByRole("textbox", { name: codeLabel(address), exact: true }))
    for (const input of await inputs.all()) {
        if (await input.isEditable()) return true
    }
    return false
}
/** « Renvoyer les codes » cliquable (fin du compte à rebours). */
const resendReady = (page: Page) =>
    card(page, "email").getByRole("button", { name: "Renvoyer les codes", exact: true, disabled: false })
const TWO_CODES_SENT = "Un code a été envoyé à chacune des deux adresses."
const INVALID_CODE = "Code invalide ou expiré."

// Zone de danger
const deleteDialog = (page: Page) => page.getByRole("dialog", { name: "Supprimer ton compte ?" })
const confirmField = (page: Page) => deleteDialog(page).getByRole("textbox", { name: /^Tape ton pseudo pour confirmer/ })
const confirmDelete = (page: Page) => deleteDialog(page).getByRole("button", { name: "Supprimer définitivement", exact: true })

const uniqueEmail = (prefix: string) => `${prefix}-${runId()}@taleway.dev`

/**
 * Ouvre /settings sur une ancre et attend que le lien correspondant soit actif :
 * seul le client connaît le fragment → la page est hydratée quand l'attente aboutit.
 */
async function gotoSettings(page: Page, anchor: "email" | "suppression") {
    const names = { email: "Adresse e-mail", suppression: "Zone de danger" } as const
    await page.goto(`/settings#${anchor}`)
    await expect(subnavLink(page, names[anchor])).toHaveAttribute("aria-current", CURRENT)
}

/**
 * Saisie dans un champ contrôlé, rejouée tant que l'effet client attendu n'est pas observé
 * (une saisie faite avant l'hydratation peut être perdue). Le champ est vidé à chaque essai
 * pour que React voie bien un changement de valeur.
 */
async function fillUntil(field: Locator, value: string, effect: () => Promise<void>) {
    await expect(async () => {
        await field.fill("")
        await field.fill(value)
        await effect()
    }).toPass({ timeout: 30_000 })
}

/** Ouvre l'étape 1 du changement d'e-mail (page déjà hydratée via `gotoSettings`). */
async function openEmailChange(page: Page) {
    await emailButton(page, "Modifier").click()
    await expect(newAddressField(page)).toBeVisible()
}

/** Envoie les codes depuis l'étape 1 et renvoie les deux codes reçus. */
async function sendCodes(page: Page, user: E2EUser, newEmail: string) {
    const seenCurrent = await inboxSnapshot(user.email)
    const seenNew = await inboxSnapshot(newEmail)
    await newAddressField(page).fill(newEmail)
    await emailButton(page, "Envoyer les codes").click()
    await expect(card(page, "email").getByText(TWO_CODES_SENT)).toBeVisible()
    return {
        seenCurrent,
        seenNew,
        currentCode: await getNewOtpCode(user.email, seenCurrent),
        newCode: await getNewOtpCode(newEmail, seenNew),
    }
}

/** Succès du changement d'e-mail : toast + la carte affiche la nouvelle adresse, plus l'ancienne. */
async function expectEmailChanged(page: Page, oldEmail: string, newEmail: string) {
    await expect(page.getByText("Adresse e-mail modifiée.")).toBeVisible()
    await expect(card(page, "email").getByText(newEmail, { exact: true })).toBeVisible()
    await expect(card(page, "email").getByText(oldEmail, { exact: true })).toHaveCount(0)
    await expect(emailButton(page, "Modifier")).toBeVisible()
}

// ---------------------------------------------------------------------------
// Accès
// ---------------------------------------------------------------------------

test.describe("Paramètres — accès", () => {
    test("déconnecté : redirection vers /auth", async ({ page }) => {
        await page.goto("/settings")
        await expect(page).toHaveURL(/\/auth(\?|$)/)
    })

    test("connecté sans pseudo : redirection vers /auth", async ({ page }) => {
        await login(page, { withProfile: false })
        await page.goto("/settings")
        await expect(page).toHaveURL(/\/auth(\?|$)/)
    })
})

// ---------------------------------------------------------------------------
// En-tête et sous-navigation à ancres
// ---------------------------------------------------------------------------

test.describe("Paramètres — en-tête et sous-navigation", () => {
    test.use({ viewport: DESKTOP })

    test("fil d'Ariane « Accueil › Paramètres », H1, trois cartes ; « Profil » actif par défaut", async ({ page }) => {
        await login(page)
        await page.goto("/settings")

        const breadcrumb = page.getByRole("navigation", { name: "Fil d'Ariane" })
        await expect(breadcrumb.getByRole("link", { name: "Accueil" })).toHaveAttribute("href", "/")
        await expect(breadcrumb.getByText("Paramètres", { exact: true })).toBeVisible()
        await expect(page.getByRole("heading", { level: 1, name: "Paramètres" })).toBeVisible()

        await expect(subnavLink(page, "Profil")).toHaveAttribute("href", /#profil$/)
        await expect(subnavLink(page, "Adresse e-mail")).toHaveAttribute("href", /#email$/)
        await expect(subnavLink(page, "Zone de danger")).toHaveAttribute("href", /#suppression$/)

        await expect(card(page, "profil").getByRole("heading", { name: "Profil" })).toBeVisible()
        await expect(card(page, "profil").getByText("Visible sur ta page auteur.")).toBeVisible()
        await expect(card(page, "email").getByRole("heading", { name: "Adresse e-mail" })).toBeVisible()
        await expect(card(page, "email").getByText("Tu te connectes avec un code envoyé à cette adresse.")).toBeVisible()
        await expect(card(page, "suppression").getByRole("button", { name: /Supprimer mon compte/ })).toBeVisible()

        // Sans ancre dans l'URL : « Profil » est le lien actif
        await expect(subnavLink(page, "Profil")).toHaveAttribute("aria-current", CURRENT)
        await expect(subnavLink(page, "Adresse e-mail")).not.toHaveAttribute("aria-current", CURRENT)
        await expect(subnavLink(page, "Zone de danger")).not.toHaveAttribute("aria-current", CURRENT)
    })

    test("le lien actif suit l'ancre : chargement direct sur #email, puis clic sur « Zone de danger »", async ({ page }) => {
        await login(page)
        await gotoSettings(page, "email")
        await expect(subnavLink(page, "Profil")).not.toHaveAttribute("aria-current", CURRENT)

        await subnavLink(page, "Zone de danger").click()
        await expect(page).toHaveURL(/\/settings#suppression$/)
        await expect(subnavLink(page, "Zone de danger")).toHaveAttribute("aria-current", CURRENT)
        await expect(subnavLink(page, "Adresse e-mail")).not.toHaveAttribute("aria-current", CURRENT)
        await expect(card(page, "suppression")).toBeInViewport()
    })

    test("disposition : colonne à gauche des cartes ≥ 768 px, ligne au-dessus des cartes < 768 px", async ({ page }) => {
        await login(page)
        await page.goto("/settings")

        for (const [width, layout] of [[1280, "left"], [768, "left"], [767, "above"], [390, "above"]] as const) {
            await page.setViewportSize({ width, height: 900 })
            await page.evaluate(() => window.scrollTo(0, 0))
            await expect
                .poll(
                    async () => {
                        const link = await subnavLink(page, "Profil").boundingBox()
                        const profile = await card(page, "profil").boundingBox()
                        if (!link || !profile) return "absent"
                        if (link.x + link.width <= profile.x) return "left"
                        if (link.y + link.height <= profile.y) return "above"
                        return "other"
                    },
                    { message: `${width} px → sous-navigation ${layout === "left" ? "à gauche" : "au-dessus"}` },
                )
                .toBe(layout)
        }
    })
})

// ---------------------------------------------------------------------------
// Carte « Profil » : pseudo + bio
// ---------------------------------------------------------------------------

test.describe("Paramètres — carte Profil", () => {
    test.use({ viewport: DESKTOP })

    test("état initial : valeurs enregistrées, préfixe @, aide du pseudo, compteur, boutons désactivés", async ({ page }) => {
        const user = await login(page)
        await page.goto("/settings")

        await expect(usernameField(page)).toHaveValue(user.username!)
        await expect(card(page, "profil").getByText("@", { exact: true })).toBeVisible()
        await expect(usernameField(page)).toHaveAccessibleDescription(/3 caractères minimum : lettres, chiffres et _/)
        await expect(bioField(page)).toHaveValue("")
        await expect(bioCounter(page, 0)).toBeVisible()
        await expect(saveButton(page)).toBeDisabled()
        await expect(cancelButton(page)).toBeDisabled()
    })

    test("« Annuler » rétablit les valeurs enregistrées et redésactive les boutons", async ({ page }) => {
        const user = await login(page)
        await page.goto("/settings")

        await fillUntil(bioField(page), "Bonjour", () => expect(bioCounter(page, 7)).toBeVisible({ timeout: 1_000 }))
        await usernameField(page).fill(`autre_${runId()}`)
        await expect(saveButton(page)).toBeEnabled()
        await expect(cancelButton(page)).toBeEnabled()

        await cancelButton(page).click()
        await expect(usernameField(page)).toHaveValue(user.username!)
        await expect(bioField(page)).toHaveValue("")
        await expect(bioCounter(page, 0)).toBeVisible()
        await expect(saveButton(page)).toBeDisabled()
        await expect(cancelButton(page)).toBeDisabled()
    })

    test("« Enregistrer » : toast « Profil enregistré. », header à jour, valeurs conservées au rechargement", async ({ page }) => {
        await login(page)
        await page.goto("/settings")
        const newName = `e2e_${runId()}`

        await fillUntil(usernameField(page), newName, () => expect(saveButton(page)).toBeEnabled({ timeout: 1_000 }))
        await bioField(page).fill("Ma bio")
        await expect(bioCounter(page, 6)).toBeVisible()
        await saveButton(page).click()

        await expect(page.getByText("Profil enregistré.")).toBeVisible()
        // Les nouvelles valeurs sont les valeurs enregistrées : plus rien à enregistrer ni annuler
        await expect(saveButton(page)).toBeDisabled()
        await expect(cancelButton(page)).toBeDisabled()

        // Header : le menu du compte affiche le nouveau pseudo sans rechargement
        await visible(header(page).getByRole("button", { name: "Mon compte" })).click()
        await expect(visible(header(page).getByText(`@${newName}`, { exact: true }))).toBeVisible()

        await page.reload()
        await expect(usernameField(page)).toHaveValue(newName)
        await expect(bioField(page)).toHaveValue("Ma bio")
    })

    test("pseudo déjà pris : « Ce pseudo est déjà pris. » sous le champ", async ({ page, playwright }, testInfo) => {
        const otherApi = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL })
        const other = await loginWith(otherApi)
        await otherApi.dispose()

        await login(page)
        await page.goto("/settings")
        await fillUntil(usernameField(page), other.username!, () => expect(saveButton(page)).toBeEnabled({ timeout: 1_000 }))
        await saveButton(page).click()

        await expect(usernameField(page)).toHaveAccessibleDescription(/Ce pseudo est déjà pris\./)
        await expect(usernameField(page)).toHaveAttribute("aria-invalid", "true")
    })

    test("validation client : pseudo invalide signalé sous le champ, sans appel à l'API", async ({ page }) => {
        await login(page)
        const puts: string[] = []
        page.on("request", (req) => {
            if (req.method() === "PUT" && req.url().includes("/api/profile/settings")) puts.push(req.url())
        })
        await page.goto("/settings")

        // Bio modifiée d'abord : prouve l'hydratation (compteur) et rend le formulaire « modifié »
        await fillUntil(bioField(page), "x", () => expect(bioCounter(page, 1)).toBeVisible({ timeout: 1_000 }))
        await usernameField(page).fill("a!")
        await usernameField(page).press("Tab")
        // Erreur affichée à la saisie/sortie du champ ou à l'envoi (bouton éventuellement désactivé si invalide)
        if (await saveButton(page).isEnabled()) await saveButton(page).click()

        await expect(usernameField(page)).toHaveAttribute("aria-invalid", "true")
        expect(puts, "aucun PUT /api/profile/settings ne doit partir").toEqual([])
    })

    test("trop de tentatives (429) : « Trop de tentatives. Réessaie dans N s. »", async ({ page }) => {
        await login(page)
        // Épuise le quota settings de CET utilisateur via l'API (RATE_LIMIT_SETTINGS, 5/min par défaut)
        let limited = false
        for (let i = 0; i < 30 && !limited; i++) {
            const res = await page.request.put("/api/profile/settings", { data: { bio: `quota ${i}` } })
            limited = res.status() === 429
        }
        expect(limited, "le quota settings doit finir par renvoyer 429").toBe(true)

        await page.goto("/settings")
        await fillUntil(bioField(page), "Encore une", () => expect(saveButton(page)).toBeEnabled({ timeout: 1_000 }))
        await saveButton(page).click()

        await expect(page.getByText(/Trop de tentatives\. Réessaie dans \d+ s\./)).toBeVisible()
    })
})

// ---------------------------------------------------------------------------
// Carte « Adresse e-mail » : double confirmation (deux codes)
// ---------------------------------------------------------------------------

test.describe("Paramètres — carte Adresse e-mail", () => {
    test.use({ viewport: DESKTOP })

    test("étape 1 : erreurs sous le champ (invalide, même adresse, adresse prise) puis « Annuler »", async ({ page, playwright }, testInfo) => {
        const otherApi = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL })
        const other = await loginWith(otherApi)
        await otherApi.dispose()

        const user = await login(page)
        await gotoSettings(page, "email")
        await expect(card(page, "email").getByText(user.email, { exact: true })).toBeVisible()
        await openEmailChange(page)

        // Adresse invalide : validation client (à la sortie du champ ou à l'envoi, bouton éventuellement désactivé)
        await newAddressField(page).fill("pas-une-adresse")
        await newAddressField(page).press("Tab")
        if (await emailButton(page, "Envoyer les codes").isEnabled()) await emailButton(page, "Envoyer les codes").click()
        await expect(newAddressField(page)).toHaveAttribute("aria-invalid", "true")

        await newAddressField(page).fill(user.email)
        await emailButton(page, "Envoyer les codes").click()
        await expect(newAddressField(page)).toHaveAccessibleDescription(/C'est déjà ton adresse\./)

        await newAddressField(page).fill(other.email)
        await emailButton(page, "Envoyer les codes").click()
        await expect(newAddressField(page)).toHaveAccessibleDescription(/Cette adresse est déjà utilisée par un autre compte\./)

        // Aucun code envoyé : on n'est jamais passé à l'étape 2
        await expect(card(page, "email").getByText(TWO_CODES_SENT)).toHaveCount(0)

        await emailButton(page, "Annuler").click()
        await expect(newAddressField(page)).toHaveCount(0)
        await expect(card(page, "email").getByText(user.email, { exact: true })).toBeVisible()
        await expect(emailButton(page, "Modifier")).toBeVisible()
    })

    test("circuit complet : un code par adresse → « Adresse e-mail modifiée. », nouvelle adresse affichée", async ({ page }) => {
        const user = await login(page)
        const newEmail = uniqueEmail("e2e-new")
        await gotoSettings(page, "email")
        await openEmailChange(page)

        const { currentCode, newCode } = await sendCodes(page, user, newEmail)
        await expect(codeControl(page, user.email)).toBeVisible()
        await expect(codeControl(page, newEmail)).toBeVisible()
        await codeInput(page, user.email).fill(currentCode)
        await codeInput(page, newEmail).fill(newCode)
        await emailButton(page, "Confirmer").click()

        await expectEmailChanged(page, user.email, newEmail)

        // Persisté : au rechargement, nouvelle adresse et plus d'étape 2
        await page.reload()
        await expect(card(page, "email").getByText(newEmail, { exact: true })).toBeVisible()
        await expect(card(page, "email").getByText(TWO_CODES_SENT)).toHaveCount(0)
    })

    test("code faux : « Code invalide ou expiré. » sous le bon champ ; le code accepté n'est plus redemandé", async ({ page }) => {
        const user = await login(page)
        const newEmail = uniqueEmail("e2e-bad")
        await gotoSettings(page, "email")
        await openEmailChange(page)

        const { currentCode, newCode } = await sendCodes(page, user, newEmail)
        const wrong = currentCode === "000000" ? "111111" : "000000"
        await codeInput(page, user.email).fill(wrong)
        await codeInput(page, newEmail).fill(newCode)
        await emailButton(page, "Confirmer").click()

        // L'erreur est rattachée au champ de l'adresse actuelle, et à lui seul
        await expect(codeControl(page, user.email)).toHaveAccessibleDescription(new RegExp(INVALID_CODE.replace(/\./g, "\\.")))
        await expect(card(page, "email").getByText(INVALID_CODE)).toHaveCount(1)

        // Le code de la nouvelle adresse, accepté, n'est plus redemandé : sa saisie disparaît ou est verrouillée
        await expect.poll(() => codeIsEditable(page, newEmail), { message: "code accepté encore éditable" }).toBe(false)
        await expect.poll(() => codeIsEditable(page, user.email)).toBe(true)

        // Seul le code faux est corrigé
        await codeInput(page, user.email).fill(currentCode)
        await emailButton(page, "Confirmer").click()

        await expectEmailChanged(page, user.email, newEmail)
    })

    test("« Renvoyer les codes » : compte à rebours de 30 s, puis nouveaux codes qui permettent de confirmer", async ({ page }) => {
        // Décompte réel de 30 s (comme la connexion) : pas d'horloge simulée, on attend la fin de façon observable
        test.setTimeout(120_000)
        const user = await login(page)
        const newEmail = uniqueEmail("e2e-resend")
        await gotoSettings(page, "email")
        await openEmailChange(page)

        // Les premiers codes sont consommés (marqués lus) : on n'utilisera que ceux du renvoi
        const { seenCurrent, seenNew } = await sendCodes(page, user, newEmail)

        // Juste après l'envoi : « Renvoyer les codes (dans N s) », pas encore cliquable
        await expect(card(page, "email").getByText(/Renvoyer les codes \(dans \d+ s\)/)).toBeVisible()
        await expect(resendReady(page)).toHaveCount(0)

        // Fin du décompte : le bouton devient actif (≤ 30 s + marge de compilation/rendu)
        await expect(resendReady(page)).toBeVisible({ timeout: 45_000 })
        await expect(card(page, "email").getByText(/\(dans \d+ s\)/)).toHaveCount(0)
        await resendReady(page).click()

        const currentCode = await getNewOtpCode(user.email, seenCurrent)
        const newCode = await getNewOtpCode(newEmail, seenNew)
        // Nouveau décompte après le renvoi
        await expect(resendReady(page)).toHaveCount(0)

        await codeInput(page, user.email).fill(currentCode)
        await codeInput(page, newEmail).fill(newCode)
        await emailButton(page, "Confirmer").click()

        await expectEmailChanged(page, user.email, newEmail)
    })

    test("« Annuler » à l'étape 2 masque l'étape sans rien annuler : elle réapparaît au rechargement", async ({ page }) => {
        const user = await login(page)
        const newEmail = uniqueEmail("e2e-hide")
        await gotoSettings(page, "email")
        await openEmailChange(page)
        await sendCodes(page, user, newEmail)

        await emailButton(page, "Annuler").click()
        await expect(card(page, "email").getByText(TWO_CODES_SENT)).toHaveCount(0)
        await expect(codeControl(page, user.email)).toHaveCount(0)
        await expect(codeControl(page, newEmail)).toHaveCount(0)
        await expect(card(page, "email").getByText(user.email, { exact: true })).toBeVisible()
        await expect(emailButton(page, "Modifier")).toBeVisible()

        // Côté serveur, le changement est toujours en attente : l'étape 2 revient au chargement
        await page.reload()
        await expect(card(page, "email").getByText(TWO_CODES_SENT)).toBeVisible()
        await expect(codeControl(page, user.email)).toBeVisible()
        await expect(codeControl(page, newEmail)).toBeVisible()
    })

    test("changement en attente au chargement : étape 2 affichée directement", async ({ page }) => {
        const user = await login(page)
        const newEmail = uniqueEmail("e2e-pending")

        // Changement démarré ailleurs (API), page ouverte ensuite
        const seenCurrent = await inboxSnapshot(user.email)
        const seenNew = await inboxSnapshot(newEmail)
        const res = await page.request.post("/api/profile/email", { data: { email: newEmail } })
        expect(res.status(), "POST /api/profile/email").toBe(202)
        const currentCode = await getNewOtpCode(user.email, seenCurrent)
        const newCode = await getNewOtpCode(newEmail, seenNew)

        await gotoSettings(page, "email")
        await expect(card(page, "email").getByText(TWO_CODES_SENT)).toBeVisible()
        await expect(codeControl(page, user.email)).toBeVisible()
        await expect(codeControl(page, newEmail)).toBeVisible()

        await codeInput(page, user.email).fill(currentCode)
        await codeInput(page, newEmail).fill(newCode)
        await emailButton(page, "Confirmer").click()

        await expectEmailChanged(page, user.email, newEmail)
    })

    // Dette : au rechargement entre les deux codes, les deux étaient redemandés (le serveur ne disait pas
    // lequel était déjà accepté). Le code accepté est maintenant restitué par GET /api/profile/settings.
    for (const accepted of ["new", "current"] as const) {
        test(`rechargement après le seul code de l'adresse ${accepted === "new" ? "nouvelle" : "actuelle"} : il reste validé, seul l'autre est redemandé`, async ({ page }) => {
            const user = await login(page)
            const newEmail = uniqueEmail(`e2e-reload-${accepted}`)

            // Changement démarré et premier code accepté via l'API, page ouverte ensuite (= rechargement)
            const seenCurrent = await inboxSnapshot(user.email)
            const seenNew = await inboxSnapshot(newEmail)
            const started = await page.request.post("/api/profile/email", { data: { email: newEmail } })
            expect(started.status(), "POST /api/profile/email").toBe(202)
            const currentCode = await getNewOtpCode(user.email, seenCurrent)
            const newCode = await getNewOtpCode(newEmail, seenNew)

            const acceptedAddress = accepted === "new" ? newEmail : user.email
            const otherAddress = accepted === "new" ? user.email : newEmail
            const otherCode = accepted === "new" ? currentCode : newCode
            const firstVerify = await page.request.post("/api/profile/email/verify", {
                data: { email: acceptedAddress, token: accepted === "new" ? newCode : currentCode },
            })
            expect(firstVerify.status(), "POST /api/profile/email/verify (1er code)").toBe(200)

            await gotoSettings(page, "email")
            await expect(card(page, "email").getByText(TWO_CODES_SENT)).toBeVisible()
            await expect(codeControl(page, otherAddress)).toBeVisible()
            await expect(codeInput(page, otherAddress)).toBeEditable()
            // Le code déjà accepté est marqué validé : plus saisissable
            await expect.poll(() => codeIsEditable(page, acceptedAddress), { message: "code accepté encore éditable" }).toBe(false)
            await expect.poll(() => codeIsEditable(page, otherAddress)).toBe(true)

            // Saisir seulement l'autre code suffit
            await codeInput(page, otherAddress).fill(otherCode)
            await emailButton(page, "Confirmer").click()

            await expectEmailChanged(page, user.email, newEmail)
        })
    }
})

// ---------------------------------------------------------------------------
// Zone de danger : suppression du compte
// ---------------------------------------------------------------------------

test.describe("Paramètres — zone de danger", () => {
    test.use({ viewport: DESKTOP })

    test("modale : « Supprimer définitivement » actif seulement avec le pseudo exact ; Échap ferme sans supprimer", async ({ page }) => {
        const user = await login(page)
        await gotoSettings(page, "suppression")

        await expect(
            card(page, "suppression").getByText(
                "Ton compte, ton profil et toutes tes histoires (publiées et brouillons) sont supprimés définitivement.",
            ),
        ).toBeVisible()
        await card(page, "suppression").getByRole("button", { name: /Supprimer mon compte/ }).click()
        await expect(deleteDialog(page)).toBeVisible()

        await expect(confirmDelete(page)).toBeDisabled()
        // Début du pseudo, puis bonne saisie à la casse près : toujours refusé
        await confirmField(page).fill(user.username!.slice(0, -1))
        await expect(confirmDelete(page)).toBeDisabled()
        await confirmField(page).fill(user.username!.toUpperCase())
        await expect(confirmDelete(page)).toBeDisabled()
        await confirmField(page).fill(user.username!)
        await expect(confirmDelete(page)).toBeEnabled()

        await page.keyboard.press("Escape")
        await expect(deleteDialog(page)).toBeHidden()

        // Rien n'a été supprimé : la page est toujours accessible, avec le même pseudo
        await page.reload()
        await expect(page).toHaveURL(/\/settings/)
        await expect(usernameField(page)).toHaveValue(user.username!)
    })

    test("suppression en erreur (500) : la modale reste ouverte avec un message, la session reste ouverte", async ({ page }) => {
        const user = await login(page)
        // Panne simulée du serveur sur la seule suppression ; les autres appels passent
        let deleteCalls = 0
        await page.route("**/api/profile/*", (route) => {
            if (route.request().method() !== "DELETE") return route.continue()
            deleteCalls++
            return route.fulfill({
                status: 500,
                contentType: "application/problem+json",
                body: JSON.stringify({ title: "Internal Server Error", status: 500, detail: "Simulated failure" }),
            })
        })
        await gotoSettings(page, "suppression")
        await card(page, "suppression").getByRole("button", { name: /Supprimer mon compte/ }).click()
        await confirmField(page).fill(user.username!)

        /** Textes des alertes visibles de la modale + description accessible et état invalide du champ. */
        const errorState = async () => ({
            alerts: (
                await Promise.all(
                    (await deleteDialog(page).getByRole("alert").filter({ visible: true }).all()).map((a) => a.innerText()),
                )
            )
                .map((t) => t.trim())
                .filter(Boolean),
            description: await confirmField(page).evaluate((el) =>
                (el.getAttribute("aria-describedby") ?? "")
                    .split(/\s+/)
                    .map((id) => (id ? document.getElementById(id)?.textContent ?? "" : ""))
                    .join(" ")
                    .trim(),
            ),
            invalid: (await confirmField(page).getAttribute("aria-invalid")) === "true",
        })

        // Avant le clic : aucune alerte, champ valide (une aide éventuelle peut déjà décrire le champ)
        const before = await errorState()
        expect(before.alerts).toEqual([])
        expect(before.invalid).toBe(false)

        await confirmDelete(page).click()
        await expect.poll(() => deleteCalls, { message: "le DELETE /api/profile/{id} doit être appelé" }).toBe(1)

        // Message d'erreur dans la modale, texte libre : nouvelle alerte (role=alert), ou erreur du champ
        // (aria-invalid + description changée — une aide présente avant le clic ne suffit pas)
        await expect
            .poll(
                async () => {
                    const after = await errorState()
                    if (after.alerts.length > 0) return true
                    return after.invalid && after.description !== "" && after.description !== before.description
                },
                { message: "un message d'erreur doit apparaître dans la modale après l'échec" },
            )
            .toBe(true)
        await expect(deleteDialog(page)).toBeVisible()
        await expect(page).toHaveURL(/\/settings#suppression$/)
        await expect(visible(header(page).getByRole("button", { name: "Mon compte" }))).toBeVisible()
    })

    test("suppression : retour à l'accueil déconnecté, toast, et ses histoires ont disparu du catalogue", async ({ page }) => {
        const user = await login(page)
        const marker = `del${runId().replace(/_/g, "")}`
        const title = `${marker} Publiée`

        // Une histoire publiée et un brouillon, créés avec la session de l'utilisateur
        for (const [storyTitle, status] of [[title, "published"], [`${marker} Brouillon`, "draft"]] as const) {
            const created = await page.request.post("/api/story", { data: { title: storyTitle } })
            expect(created.status(), `POST /api/story « ${storyTitle} »`).toBe(201)
            const { slug } = (await created.json()).data as { slug: string }
            // Publier exige un graphe publiable (diagnostics bloquants) ; un brouillon n'a besoin de rien
            const data = status === "published" ? { status, graph: publishableGraph() } : { status }
            const updated = await page.request.put(`/api/story/${slug}`, { data })
            expect(updated.status(), `PUT /api/story/${slug}`).toBe(200)
        }
        // Précondition (et compilation de / par next dev) : l'histoire publiée est au catalogue
        const storyLink = main(page).getByRole("link", { name: title, exact: true })
        await page.goto(`/?q=${marker}`)
        await expect(storyLink).toBeVisible()

        await gotoSettings(page, "suppression")
        await card(page, "suppression").getByRole("button", { name: /Supprimer mon compte/ }).click()
        await confirmField(page).fill(user.username!)
        await confirmDelete(page).click()

        await expect(page).toHaveURL(/\/$/)
        await expect(page.getByText("Ton compte a été supprimé.")).toBeVisible()
        await expect(visible(header(page).getByRole("link", { name: "Se connecter", exact: true }))).toBeVisible()

        await page.goto(`/?q=${marker}`)
        await expect(main(page).getByText("Aucune histoire ne correspond à ta recherche.")).toBeVisible()
        await expect(storyLink).toHaveCount(0)

        // Session fermée : la page des paramètres renvoie vers /auth
        await page.goto("/settings")
        await expect(page).toHaveURL(/\/auth(\?|$)/)
    })
})
