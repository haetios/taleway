import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

/**
 * Jeton d'état de lecture des lecteurs sans compte (ADR 0040) : l'état (nœud, valeurs, choix uniques pris) et
 * l'histoire, **chiffrés et authentifiés** par le serveur (AES-256-GCM, clé tirée de `READER_STATE_SECRET`).
 * Gardé par le navigateur : illisible (les variables cachées le restent) et infalsifiable (on ne peut pas sauter
 * à une page). Forme : base64url(iv 12 octets | données chiffrées | étiquette 16 octets). Serveur uniquement.
 */

type TokenState = { nodeId: string, variables: unknown, taken: unknown }

const IV_BYTES = 12
const TAG_BYTES = 16

function key(): Buffer {
    const secret = process.env.READER_STATE_SECRET
    if (!secret) throw new Error('READER_STATE_SECRET manquant')
    return createHash('sha256').update(secret).digest()
}

export function sealReadingState(storyId: number, state: TokenState): string {
    const iv = randomBytes(IV_BYTES)
    const cipher = createCipheriv('aes-256-gcm', key(), iv)
    const plain = JSON.stringify({ s: storyId, n: state.nodeId, v: state.variables, t: state.taken })
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
    return Buffer.concat([iv, data, cipher.getAuthTag()]).toString('base64url')
}

/** État de ce jeton pour cette histoire ; `null` s'il est illisible, falsifié ou d'une autre histoire. */
export function openReadingState(storyId: number, token: string): TokenState | null {
    const raw = Buffer.from(token, 'base64url')
    if (raw.length <= IV_BYTES + TAG_BYTES) return null
    try {
        const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, IV_BYTES))
        decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES))
        const plain = Buffer.concat([decipher.update(raw.subarray(IV_BYTES, raw.length - TAG_BYTES)), decipher.final()]).toString('utf8')
        const data = JSON.parse(plain)
        if (data?.s !== storyId) return null
        return { nodeId: data.n, variables: data.v, taken: data.t }
    } catch {
        return null // étiquette fausse (jeton altéré) ou contenu illisible
    }
}
