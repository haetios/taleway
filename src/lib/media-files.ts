/**
 * Fichiers des médias d'une histoire (ADR 0039, docs/API.yml « Media ») : types acceptés, limites et
 * reconnaissance du contenu réel par ses premiers octets. Module neutre (serveur et studio).
 * Pas de SVG (script possible) ni de WAV (trop lourd).
 */

const MIB = 1024 * 1024

export const MEDIA_LIMITS = {
    imageBytes: 5 * MIB,
    soundBytes: 10 * MIB,
    storyQuotaBytes: 100 * MIB,
} as const

export type MediaKind = 'image' | 'sound'

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const
const SOUND_MIMES = ['audio/mpeg', 'audio/ogg', 'audio/mp4'] as const

/** Octets à lire en tête de fichier pour `detectMime`. */
export const MEDIA_SNIFF_BYTES = 16

/** Type tel que stocké : les navigateurs annoncent parfois un M4A en `audio/x-m4a`. */
export function normalizeMime(mime: string): string {
    return mime === 'audio/x-m4a' ? 'audio/mp4' : mime
}

/** Image, son, ou null si le type n'est pas accepté (le type doit être déjà normalisé). */
export function mediaKind(mime: string): MediaKind | null {
    if ((IMAGE_MIMES as readonly string[]).includes(mime)) return 'image'
    if ((SOUND_MIMES as readonly string[]).includes(mime)) return 'sound'
    return null
}

export function maxBytes(kind: MediaKind): number {
    return kind === 'image' ? MEDIA_LIMITS.imageBytes : MEDIA_LIMITS.soundBytes
}

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
    bytes.length >= offset + signature.length && signature.every((byte, i) => bytes[offset + i] === byte)
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))

/** Type réel d'après les premiers octets (signatures des formats acceptés), sinon null. */
export function detectMime(bytes: Uint8Array): string | null {
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
    if (startsWith(bytes, ascii('GIF8'))) return 'image/gif'
    if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp'
    if (startsWith(bytes, ascii('ID3'))) return 'audio/mpeg'
    // Trame MPEG sans en-tête ID3 : 11 bits de synchronisation (FF Ex / FF Fx)
    if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg'
    if (startsWith(bytes, ascii('OggS'))) return 'audio/ogg'
    if (startsWith(bytes, ascii('ftyp'), 4)) return 'audio/mp4'
    return null
}

/** « 12,3 Mo », « 850 Ko », « 512 o » (base 1024, comme les limites). */
export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} o`
    const unit = bytes < MIB ? 'Ko' : 'Mo'
    const value = bytes / (bytes < MIB ? 1024 : MIB)
    return `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ${unit}`
}
