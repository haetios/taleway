/**
 * Helpers E2E des médias du studio (contrat « Étape médias », docs/DESIGN.md §5, ADR 0039) :
 * fixtures envoyées par l'API (3 étapes : réserver, envoyer sur l'URL signée, valider) et envoi par le navigateur
 * (sélecteur de fichiers déclenché par le bouton « Téléverser »).
 */

import { expect, type APIRequestContext, type APIResponse, type Locator, type Page } from "@playwright/test"

export type MediaFile = { name: string; mime: string; bytes: Uint8Array }
export type SeededMedia = { id: string; name: string; url: string }

/** Statut et `detail` (ou corps brut) d'une réponse : message d'échec parlant quand un envoi de fixture est refusé. */
async function failure(response: APIResponse): Promise<string> {
    const body = await response.text().catch(() => "")
    let detail = body
    try {
        const json = JSON.parse(body) as { detail?: unknown; error?: { detail?: unknown } }
        detail = String(json.detail ?? json.error?.detail ?? body)
    } catch {
        // corps non JSON : texte brut
    }
    return `${response.status()} ${detail.slice(0, 300)}`
}

/** Média de fixture, disponible (validé) dans la médiathèque de l'histoire `slug`. */
export async function seedMedia(request: APIRequestContext, slug: string, file: MediaFile): Promise<SeededMedia> {
    const reserved = await request.post(`/api/story/${slug}/media`, {
        data: { name: file.name, mime: file.mime, size: file.bytes.length },
    })
    expect(reserved.status(), `POST /api/story/${slug}/media « ${file.name} » → ${await failure(reserved)}`).toBe(201)
    const { id, uploadUrl, mime } = (await reserved.json()).data as { id: string; uploadUrl: string; mime: string }

    const sent = await request.put(uploadUrl, { headers: { "Content-Type": mime }, data: Buffer.from(file.bytes) })
    expect(sent.ok(), `PUT ${uploadUrl} → ${await failure(sent)}`).toBe(true)

    const ready = await request.put(`/api/story/${slug}/media/${id}`, { data: { status: "ready" } })
    expect(ready.status(), `PUT /api/story/${slug}/media/${id} → ${await failure(ready)}`).toBe(200)
    return { id, name: file.name, url: (await ready.json()).data.url as string }
}

/** Médiathèque telle que l'API la renvoie (plus récents d'abord). */
export async function mediaList(request: APIRequestContext, slug: string) {
    const res = await request.get(`/api/story/${slug}/media`)
    expect(res.status(), `GET /api/story/${slug}/media`).toBe(200)
    return (await res.json()).data as { id: string; kind: "image" | "sound"; name: string; mime: string; size: number; url: string }[]
}

/** Clique le bouton « Téléverser » de `scope` (panneau ou fenêtre) et choisit `file` dans le sélecteur de fichiers. */
export async function uploadWith(page: Page, scope: Locator, file: { name: string; mimeType: string; buffer: Buffer }) {
    const chooser = page.waitForEvent("filechooser")
    await scope.getByRole("button", { name: "Téléverser", exact: true }).click()
    await (await chooser).setFiles(file)
}
