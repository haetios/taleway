/**
 * Studio, étape « médias » (demande PO : « Étape suivante du studio : les médias (ADR 0030). Images et sons téléversés
 * dans Supabase Storage, sans URL externe. Image avec texte alternatif, son avec interrupteur « Boucle » » ;
 * « il faudra aussi que le son se poursuive sur plusieurs pages » → Type Ambiance / Effet + bloc « Arrêter l'ambiance » ;
 * suppression d'un média utilisé : « il est supprimé partout » ; décisions PO 2026-12-04, ADR 0039,
 * docs/DESIGN.md §5 « Étape « médias » »).
 * Périmètre : onglet « Médias » (téléverser, liste, quota, supprimer), boutons « Image » / « Son » / « Arrêter l'ambiance »
 * du contenu d'une page ou d'une fin, blocs image et son, alerte « Image sans texte alternatif », suppression partout.
 * Les fixtures (médias, graphe) passent par l'API ; l'enregistrement est relu via l'API (sauvegarde automatique ~1 s).
 * Les boutons de suppression sont rouges : la couleur n'est pas testée. Chaque test crée son utilisateur.
 */

import { expect, test, type Page } from "@playwright/test"
import { MIB, notAMedia, tinyMp3, tinyPng } from "../helpers/media-files"
import { choiceEdge, endNode, graphOf, imageBlock, nextEdge, pageNode, soundBlock, startNode, textBlock, type Json } from "../helpers/story-graph"
import { login, runId } from "./helpers/auth"
import { mediaList, seedMedia, uploadWith, type SeededMedia } from "./helpers/media"
import { at, dataOf, field, nodeById, panelButton, panelOf, railButton, rowOf, storedFull, choose, type Stored } from "./helpers/panel"
import { alertBadge, canvasOf, createDraft, nodeOf, openCanvas, selectNode } from "./helpers/studio"

test.use({ viewport: { width: 1600, height: 900 } })

const png = (name: string) => ({ name, mime: "image/png", bytes: tinyPng() })
const mp3 = (name: string) => ({ name, mime: "audio/mpeg", bytes: tinyMp3() })
const chooserFile = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer })

type Ids = { phare: SeededMedia; tempete: SeededMedia; vagues: SeededMedia }

/** Début → « Le phare » → « La fin », avec des blocs de contenu au choix (par défaut : un paragraphe). */
const lighthouse = (pageBlocks?: Json[], endBlocks?: Json[]): Json =>
    graphOf(
        [
            at(startNode(), 0, 0),
            at(pageNode("p1", { title: "Le phare", ...(pageBlocks ? { blocks: pageBlocks } : {}) }), 450, 0),
            at(endNode("e1", { title: "La fin", ...(endBlocks ? { blocks: endBlocks } : {}) }), 900, 0),
        ],
        [nextEdge("n1", "start", "p1"), choiceEdge("c1", "p1", "e1", { label: "Continuer" })],
    )

/**
 * Connecte un auteur, crée l'histoire, y envoie 2 images (« phare.png », « tempete.png ») et 1 son (« vagues.mp3 »),
 * enregistre le graphe (qui peut citer ces médias) et ouvre le canevas hydraté. `withMedia: false` : médiathèque vide.
 */
async function openWith(page: Page, graphFor: (ids: Ids) => Json = () => lighthouse(), { withMedia = true } = {}) {
    await login(page)
    const slug = await createDraft(page.request, `Médias ${runId()}`)
    const ids = withMedia
        ? {
              phare: await seedMedia(page.request, slug, png("phare.png")),
              tempete: await seedMedia(page.request, slug, png("tempete.png")),
              vagues: await seedMedia(page.request, slug, mp3("vagues.mp3")),
          }
        : ({} as Ids)
    const saved = await page.request.put(`/api/story/${slug}`, { data: { graph: graphFor(ids) } })
    expect(saved.status(), `PUT /api/story/${slug}`).toBe(200)
    await openCanvas(page, slug)
    return { slug, ids }
}

const stored = (page: Page, slug: string, pick: (graph: Stored) => unknown) =>
    expect.poll(async () => pick(await storedFull(page.request, slug)), { timeout: 15_000 })
const blocksAt = (nodeId: string) => (g: Stored) => (dataOf(nodeById(g, nodeId)).blocks ?? []) as Json[]
const lastBlock = (nodeId: string) => (g: Stored) => blocksAt(nodeId)(g).at(-1)

async function selectAndWait(page: Page, nodeName: string, heading: string) {
    await selectNode(page, nodeName)
    await expect(panelOf(page).getByRole("heading", { level: 2, name: heading, exact: true })).toBeVisible()
}
const selectPage = (page: Page) => selectAndWait(page, "Page Le phare", "Le phare")

const imageDialog = (page: Page) => page.getByRole("dialog", { name: "Choisir une image" })
const soundDialog = (page: Page) => page.getByRole("dialog", { name: "Choisir un son" })
/** Fenêtre de confirmation de suppression d'un média (nom accessible = son titre) : « Annuler » existe aussi dans la barre du studio. */
const deleteDialog = (page: Page, name: string) => page.getByRole("dialog", { name: new RegExp(`Supprimer\\s*«\\s*${name.replace(".", "\\.")}`) })

// ---------------------------------------------------------------------------------------------------------
// Onglet « Médias »
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — médias : onglet « Médias »", () => {
    test("le rail propose « Médias » après « Variables » : titre « Médias (0) », jauge, « Téléverser », rappel des droits avec lien vers les CGU", async ({ page }) => {
        await openWith(page, () => lighthouse(), { withMedia: false })
        const variables = (await railButton(page, "Variables").boundingBox())!
        const medias = (await railButton(page, "Médias").boundingBox())!
        expect(medias.y, "« Médias » est sous « Variables » dans le rail").toBeGreaterThan(variables.y)
        await expect(railButton(page, "Médias")).toHaveAttribute("aria-pressed", "false")

        await railButton(page, "Médias").click()

        await expect(railButton(page, "Médias")).toHaveAttribute("aria-pressed", "true")
        await expect(railButton(page, "Élément")).toHaveAttribute("aria-pressed", "false")
        await expect(panelOf(page).getByText("Médias (0)")).toBeVisible()
        await expect(panelOf(page).getByText(/\/\s*100\s*Mo/)).toBeVisible()
        await expect(panelButton(page, "Téléverser")).toBeVisible()
        await expect(panelOf(page).getByText(/N'envoie que des fichiers dont tu as les droits/)).toBeVisible()
        await expect(panelOf(page).getByRole("link", { name: /conditions d'utilisation/ })).toHaveAttribute("href", /\/terms/)
    })

    test("téléverser une image : ligne avec miniature, nom, poids et « Non utilisé » ; « Médias (1) » ; fichier présent dans la médiathèque", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await railButton(page, "Médias").click()

        await uploadWith(page, panelOf(page), chooserFile("phare.png", "image/png", Buffer.from(tinyPng())))

        const row = rowOf(page, "phare.png")
        await expect(row).toBeVisible()
        await expect(row.getByText("Non utilisé")).toBeVisible()
        await expect(row).toContainText(/\d[\d\s,.]*\s?(o|Ko|Mo)\b/)
        await expect(row.locator("img")).toBeVisible()
        await expect(panelOf(page).getByText("Médias (1)")).toBeVisible()
        expect((await mediaList(page.request, slug)).map((m) => [m.name, m.kind])).toEqual([["phare.png", "image"]])
    })

    test("téléverser un son : il est listé en premier (plus récents d'abord), « Non utilisé »", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await seedMedia(page.request, slug, png("phare.png"))
        await page.reload()
        await expect(nodeOf(page, "Début")).toBeVisible()
        await railButton(page, "Médias").click()
        await expect(rowOf(page, "phare.png")).toBeVisible()

        await uploadWith(page, panelOf(page), chooserFile("vagues.mp3", "audio/mpeg", Buffer.from(tinyMp3())))

        await expect(rowOf(page, "vagues.mp3").getByText("Non utilisé")).toBeVisible()
        const rows = panelOf(page).getByRole("listitem")
        await expect(rows.first()).toContainText("vagues.mp3")
        await expect(rows.last()).toContainText("phare.png")
    })

    test("format refusé (SVG) : message « Format non accepté », aucune ligne ajoutée", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await railButton(page, "Médias").click()

        await uploadWith(page, panelOf(page), chooserFile("dessin.svg", "image/svg+xml", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")))

        await expect(panelOf(page).getByText(/Format non accepté/)).toBeVisible()
        await expect(panelOf(page).getByText("Médias (0)")).toBeVisible()
        expect(await mediaList(page.request, slug)).toEqual([])
    })

    test("image de plus de 5 Mo : message « Fichier trop lourd (5 Mo max) », aucune ligne ajoutée", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await railButton(page, "Médias").click()

        await uploadWith(page, panelOf(page), chooserFile("enorme.png", "image/png", Buffer.alloc(5 * MIB + 1)))

        await expect(panelOf(page).getByText(/Fichier trop lourd \(5 Mo max\)/)).toBeVisible()
        await expect(panelOf(page).getByText("Médias (0)")).toBeVisible()
        expect(await mediaList(page.request, slug)).toEqual([])
    })

    test("contenu qui n'est pas une image envoyé comme .png : refusé à la validation (400), aucune ligne ne reste", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await railButton(page, "Médias").click()
        const validation = page.waitForResponse((r) => r.request().method() === "PUT" && /\/media\/[0-9a-f-]{36}$/.test(new URL(r.url()).pathname))

        await uploadWith(page, panelOf(page), chooserFile("faux.png", "image/png", Buffer.from(notAMedia())))

        expect((await validation).status()).toBe(400)
        await expect(rowOf(page, "faux.png")).toHaveCount(0)
        await expect(panelOf(page).getByText("Médias (0)")).toBeVisible()
        expect(await mediaList(page.request, slug)).toEqual([])
    })
})

// ---------------------------------------------------------------------------------------------------------
// Contenu d'une page : Image
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — médias : bloc Image", () => {
    test("« Image » ouvre « Choisir une image » (images seulement) ; choisir une image ajoute le bloc en fin de contenu, focus sur « Texte alternatif »", async ({ page }) => {
        const { slug, ids } = await openWith(page)
        await selectPage(page)

        await panelButton(page, "Image").click()

        const dialog = imageDialog(page)
        await expect(dialog).toBeVisible()
        await expect(dialog.getByText("phare.png", { exact: true })).toBeVisible()
        await expect(dialog.getByText("tempete.png", { exact: true })).toBeVisible()
        await expect(dialog.getByText("vagues.mp3", { exact: true })).toHaveCount(0)

        await dialog.getByText("phare.png", { exact: true }).click()

        await expect(dialog).toBeHidden()
        await expect(field(page, "Texte alternatif")).toBeFocused()
        await expect(panelOf(page).getByText("phare.png").first()).toBeVisible()
        await stored(page, slug, (g) => blocksAt("p1")(g).map((b) => b.type)).toEqual(["text", "image"])
        await stored(page, slug, lastBlock("p1")).toMatchObject({ type: "image", media: ids.phare.id, alt: "" })
    })

    test("image sans texte alternatif : alerte « Image sans texte alternatif » sur le nœud ; elle disparaît une fois le texte saisi (enregistré)", async ({ page }) => {
        const { slug } = await openWith(page)
        await selectPage(page)
        await expect(alertBadge(page, 0)).toBeVisible()

        await panelButton(page, "Image").click()
        await imageDialog(page).getByText("phare.png", { exact: true }).click()

        await expect(alertBadge(page, 1)).toBeVisible()
        await expect(canvasOf(page).getByLabel(/Alerte : .*Image sans texte alternatif/)).toBeVisible()

        await field(page, "Texte alternatif").fill("Un phare sous la pluie")

        await expect(alertBadge(page, 0)).toBeVisible()
        await expect(canvasOf(page).getByLabel(/Alerte :/)).toHaveCount(0)
        await stored(page, slug, (g) => lastBlock("p1")(g)?.alt).toBe("Un phare sous la pluie")
    })

    test("Échap ferme « Choisir une image » sans rien ajouter", async ({ page }) => {
        const { slug } = await openWith(page)
        await selectPage(page)
        await panelButton(page, "Image").click()
        await expect(imageDialog(page)).toBeVisible()

        await page.keyboard.press("Escape")

        await expect(imageDialog(page)).toBeHidden()
        expect(blocksAt("p1")(await storedFull(page.request, slug)).map((b) => b.type)).toEqual(["text"])
    })

    // À CLARIFIER : on suppose que le fichier téléversé depuis la fenêtre est choisi aussitôt (bloc ajouté).
    test("« Téléverser » dans la fenêtre : le fichier rejoint la médiathèque et le bloc image est ajouté", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await selectPage(page)
        await panelButton(page, "Image").click()
        const dialog = imageDialog(page)
        await expect(dialog).toBeVisible()

        await uploadWith(page, dialog, chooserFile("nouveau.png", "image/png", Buffer.from(tinyPng())))

        await expect(dialog).toBeHidden()
        await expect(field(page, "Texte alternatif")).toBeVisible()
        const [created] = await mediaList(page.request, slug)
        expect(created.name).toBe("nouveau.png")
        await stored(page, slug, lastBlock("p1")).toMatchObject({ type: "image", media: created.id })
    })

    test("« Changer l'image » remplace le média du bloc par celui qu'on choisit", async ({ page }) => {
        const { slug, ids } = await openWith(page, (m) => lighthouse([textBlock("t1"), imageBlock("b1", m.phare.id, "Un phare")]))
        await selectPage(page)
        await expect(field(page, "Texte alternatif")).toHaveValue("Un phare")

        await panelButton(page, "Changer l'image").click()
        await imageDialog(page).getByText("tempete.png", { exact: true }).click()

        await expect(imageDialog(page)).toBeHidden()
        await expect(panelOf(page).getByText("tempete.png").first()).toBeVisible()
        await stored(page, slug, lastBlock("p1")).toMatchObject({ type: "image", media: ids.tempete.id })
    })

    test("un bloc image se monte, se descend et se supprime (le média reste dans la médiathèque)", async ({ page }) => {
        const { slug, ids } = await openWith(page, (m) => lighthouse([textBlock("t1", "Premier"), imageBlock("b1", m.phare.id, "Un phare")]))
        await selectPage(page)
        const imageRow = rowOf(page, "phare.png")

        await imageRow.getByRole("button", { name: /^Monter/ }).click()

        await stored(page, slug, (g) => blocksAt("p1")(g).map((b) => b.id)).toEqual(["b1", "t1"])

        await imageRow.getByRole("button", { name: /^Supprimer/ }).click()

        await expect(field(page, "Texte alternatif")).toHaveCount(0)
        await stored(page, slug, (g) => blocksAt("p1")(g).map((b) => b.id)).toEqual(["t1"])
        expect((await mediaList(page.request, slug)).map((m) => m.id)).toContain(ids.phare.id)
    })

    test("sur une fin aussi : « Image » ajoute un bloc image à la fin", async ({ page }) => {
        const { slug, ids } = await openWith(page)
        await selectAndWait(page, "Fin La fin", "La fin")

        await panelButton(page, "Image").click()
        await imageDialog(page).getByText("tempete.png", { exact: true }).click()

        await stored(page, slug, lastBlock("e1")).toMatchObject({ type: "image", media: ids.tempete.id })
    })

    test("l'image et son texte alternatif sont conservés après rechargement (sauvegarde automatique)", async ({ page }) => {
        const { slug } = await openWith(page)
        await selectPage(page)
        await panelButton(page, "Image").click()
        await imageDialog(page).getByText("phare.png", { exact: true }).click()
        await field(page, "Texte alternatif").fill("Un phare sous la pluie")
        await stored(page, slug, (g) => lastBlock("p1")(g)?.alt).toBe("Un phare sous la pluie")

        await page.reload()
        await expect(nodeOf(page, "Début")).toBeVisible()
        await selectPage(page)

        await expect(field(page, "Texte alternatif")).toHaveValue("Un phare sous la pluie")
        await expect(panelOf(page).getByText("phare.png").first()).toBeVisible()
    })
})

// ---------------------------------------------------------------------------------------------------------
// Contenu d'une page : Son et « Arrêter l'ambiance »
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — médias : bloc Son et « Arrêter l'ambiance »", () => {
    test("« Son » ouvre « Choisir un son » (sons seulement) ; le bloc a un lecteur, « Type » = Effet et « Boucle » désactivée par défaut", async ({ page }) => {
        const { slug, ids } = await openWith(page)
        await selectPage(page)

        await panelButton(page, "Son").click()

        const dialog = soundDialog(page)
        await expect(dialog).toBeVisible()
        await expect(dialog.getByText("vagues.mp3", { exact: true })).toBeVisible()
        await expect(dialog.getByText("phare.png", { exact: true })).toHaveCount(0)

        await dialog.getByText("vagues.mp3", { exact: true }).click()

        await expect(dialog).toBeHidden()
        await expect(panelOf(page).getByText("vagues.mp3").first()).toBeVisible()
        await expect(panelOf(page).locator("audio")).toBeVisible()
        await expect(panelOf(page).getByText("Joue sur cette page.")).toBeVisible()
        await expect(field(page, "Boucle")).not.toBeChecked()
        await stored(page, slug, lastBlock("p1")).toMatchObject({ type: "sound", media: ids.vagues.id, mode: "effect", loop: false })
    })

    test("« Type » = Ambiance (« Continue sur les pages suivantes. ») et interrupteur « Boucle » sont enregistrés", async ({ page }) => {
        const { slug } = await openWith(page, (m) => lighthouse([textBlock("t1"), soundBlock("b1", m.vagues.id)]))
        await selectPage(page)

        await choose(page, "Type", "Ambiance")

        await expect(panelOf(page).getByText("Continue sur les pages suivantes.")).toBeVisible()
        await stored(page, slug, lastBlock("p1")).toMatchObject({ mode: "ambience", loop: false })

        await field(page, "Boucle").click()

        await expect(field(page, "Boucle")).toBeChecked()
        await stored(page, slug, lastBlock("p1")).toMatchObject({ mode: "ambience", loop: true })
    })

    test("« Changer le son » remplace le média du bloc en gardant son type et sa boucle", async ({ page }) => {
        const { slug } = await openWith(page, (m) => lighthouse([soundBlock("b1", m.vagues.id, "ambience", true)]))
        const other = await seedMedia(page.request, slug, mp3("mouette.mp3"))
        await page.reload()
        await expect(nodeOf(page, "Début")).toBeVisible()
        await selectPage(page)

        await panelButton(page, "Changer le son").click()
        await soundDialog(page).getByText("mouette.mp3", { exact: true }).click()

        await stored(page, slug, lastBlock("p1")).toMatchObject({ media: other.id, mode: "ambience", loop: true })
    })

    test("« Arrêter l'ambiance » ajoute un bloc sans fichier (« Coupe l'ambiance en arrivant sur cette page. »), supprimable", async ({ page }) => {
        const { slug } = await openWith(page)
        await selectPage(page)

        await panelButton(page, "Arrêter l'ambiance").click()

        await expect(panelOf(page).getByText("Coupe l'ambiance en arrivant sur cette page.")).toBeVisible()
        await stored(page, slug, lastBlock("p1")).toEqual({ id: expect.any(String), type: "stop-ambience" })

        const row = rowOf(page, "Coupe l'ambiance")
        await row.getByRole("button", { name: /^Supprimer/ }).click()

        await expect(panelOf(page).getByText("Coupe l'ambiance en arrivant sur cette page.")).toHaveCount(0)
        await stored(page, slug, (g) => blocksAt("p1")(g).map((b) => b.type)).toEqual(["text"])
    })

    test("sur une fin aussi : « Son » ajoute un bloc son", async ({ page }) => {
        const { slug, ids } = await openWith(page)
        await selectAndWait(page, "Fin La fin", "La fin")

        await panelButton(page, "Son").click()
        await soundDialog(page).getByText("vagues.mp3", { exact: true }).click()

        await stored(page, slug, lastBlock("e1")).toMatchObject({ type: "sound", media: ids.vagues.id, mode: "effect" })
    })

    test("« Téléverser » dans « Choisir un son » : le fichier rejoint la médiathèque et le bloc son est ajouté", async ({ page }) => {
        const { slug } = await openWith(page, () => lighthouse(), { withMedia: false })
        await selectPage(page)
        await panelButton(page, "Son").click()
        const dialog = soundDialog(page)
        await expect(dialog).toBeVisible()

        await uploadWith(page, dialog, chooserFile("orage.mp3", "audio/mpeg", Buffer.from(tinyMp3())))

        await expect(dialog).toBeHidden()
        const [created] = await mediaList(page.request, slug)
        expect(created).toMatchObject({ name: "orage.mp3", kind: "sound" })
        await stored(page, slug, lastBlock("p1")).toMatchObject({ type: "sound", media: created.id })
    })
})

// ---------------------------------------------------------------------------------------------------------
// Médiathèque : usage et suppression partout
// ---------------------------------------------------------------------------------------------------------

test.describe("Studio — médias : suppression d'un média utilisé", () => {
    // « phare.png » est cité par 2 blocs (page et fin) ; « vagues.mp3 » (page) et « tempete.png » (inutilisé) restent.
    const usedTwice = (m: Ids) =>
        lighthouse(
            [textBlock("t1"), imageBlock("b1", m.phare.id, "Un phare"), soundBlock("b2", m.vagues.id, "ambience", true)],
            [imageBlock("b3", m.phare.id, "Le phare au matin")],
        )

    test("la liste indique « Utilisé dans 2 blocs » / « Non utilisé »", async ({ page }) => {
        await openWith(page, usedTwice)

        await railButton(page, "Médias").click()

        await expect(panelOf(page).getByText("Médias (3)")).toBeVisible()
        await expect(rowOf(page, "phare.png").getByText("Utilisé dans 2 blocs")).toBeVisible()
        await expect(rowOf(page, "tempete.png").getByText("Non utilisé")).toBeVisible()
    })

    test("« Supprimer le média » demande confirmation (« Utilisé dans 2 blocs : ils seront retirés ») ; « Annuler » ne supprime rien", async ({ page }) => {
        const { slug } = await openWith(page, usedTwice)
        await railButton(page, "Médias").click()

        await rowOf(page, "phare.png").getByRole("button", { name: "Supprimer le média" }).click()

        await expect(page.getByText(/Supprimer\s*«\s*phare\.png\s*»\s*\?/)).toBeVisible()
        await expect(page.getByText(/Utilisé dans 2 blocs\s*:\s*ils seront retirés\. Action définitive\./)).toBeVisible()

        await deleteDialog(page, "phare.png").getByRole("button", { name: "Annuler", exact: true }).click()

        await expect(page.getByText(/Supprimer\s*«\s*phare\.png\s*»\s*\?/)).toHaveCount(0)
        await expect(rowOf(page, "phare.png")).toBeVisible()
        expect((await mediaList(page.request, slug)).map((m) => m.name)).toContain("phare.png")
        expect(blocksAt("p1")(await storedFull(page.request, slug)).map((b) => b.id)).toEqual(["t1", "b1", "b2"])
    })

    test("confirmer la suppression retire le média, son fichier et tous ses blocs (pages et fins) ; le reste est intact", async ({ page }) => {
        const { slug, ids } = await openWith(page, usedTwice)
        await railButton(page, "Médias").click()
        await rowOf(page, "phare.png").getByRole("button", { name: "Supprimer le média" }).click()

        await deleteDialog(page, "phare.png").getByRole("button", { name: "Supprimer", exact: true }).click()

        await expect(rowOf(page, "phare.png")).toHaveCount(0)
        await expect(panelOf(page).getByText("Médias (2)")).toBeVisible()
        await expect(rowOf(page, "vagues.mp3")).toBeVisible()
        await stored(page, slug, (g) => blocksAt("p1")(g).map((b) => b.id)).toEqual(["t1", "b2"])
        await stored(page, slug, blocksAt("e1")).toEqual([])
        expect((await mediaList(page.request, slug)).map((m) => m.name).sort()).toEqual(["tempete.png", "vagues.mp3"])
        expect((await page.request.get(ids.phare.url)).status(), "fichier effacé du stockage").not.toBe(200)

        // Le panneau de la page ne montre plus le bloc image
        await railButton(page, "Élément").click()
        await selectPage(page)
        await expect(field(page, "Texte alternatif")).toHaveCount(0)
    })
})
