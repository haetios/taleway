/**
 * Octets de fichiers de test pour les médias (ADR 0039) : de VRAIS petits fichiers (signatures et en-têtes
 * valides), construits ici pour ne dépendre d'aucune ressource externe. Le serveur contrôle le contenu réel,
 * pas l'extension : ces octets doivent donc être reconnus comme image / son.
 */

const fromBase64 = (b64: string): Uint8Array => new Uint8Array(Buffer.from(b64, "base64"))

/** PNG 1×1 pixel, valide (affichable dans une miniature). */
export const tinyPng = (): Uint8Array =>
  fromBase64("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")

/** GIF 1×1 pixel, valide. */
export const tinyGif = (): Uint8Array => fromBase64("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")

/** MP3 minimal : en-tête ID3v2 vide puis deux trames MPEG-1 couche III (128 kb/s, 44,1 kHz, 417 octets). */
export function tinyMp3(): Uint8Array {
  const id3 = [0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]
  const frame = (): number[] => [0xff, 0xfb, 0x90, 0x00, ...new Array<number>(413).fill(0)]
  return new Uint8Array([...id3, ...frame(), ...frame()])
}

/** OGG minimal : capture « OggS » (version 0, type début de flux) suivie d'octets de remplissage. */
export function tinyOgg(): Uint8Array {
  return new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02, ...new Array<number>(60).fill(0)])
}

/** M4A minimal : boîte `ftyp` (marque « M4A ») — « ftyp » à l'octet 4. */
export function tinyM4a(): Uint8Array {
  return new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, ...new Array<number>(12).fill(0)])
}

/** Du HTML : ni image ni son, quel que soit le type annoncé par le client. */
export const notAMedia = (): Uint8Array => new TextEncoder().encode("<html><body><script>alert(1)</script></body></html>")

/** Tailles limites (octets binaires, docs/API.yml) : utiles pour tester les refus sans envoyer de gros fichiers. */
export const MIB = 1024 * 1024
