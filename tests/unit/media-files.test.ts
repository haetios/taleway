/**
 * `@/lib/media-files` (ADR 0039, docs/API.yml) : limites, types acceptés et reconnaissance du contenu réel
 * d'un fichier par ses premiers octets (jamais par l'extension ni le type annoncé par le client).
 */

import { describe, expect, it } from "vitest"
import { MEDIA_LIMITS, detectMime, mediaKind, normalizeMime } from "@/lib/media-files"
import { MIB, notAMedia, tinyGif, tinyM4a, tinyMp3, tinyOgg, tinyPng } from "../helpers/media-files"

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0))

describe("MEDIA_LIMITS", () => {
  it("image ≤ 5 Mio, son ≤ 10 Mio, quota de 100 Mio par histoire (octets binaires)", () => {
    expect(MEDIA_LIMITS.imageBytes).toBe(5 * MIB)
    expect(MEDIA_LIMITS.imageBytes).toBe(5_242_880)
    expect(MEDIA_LIMITS.soundBytes).toBe(10_485_760)
    expect(MEDIA_LIMITS.storyQuotaBytes).toBe(104_857_600)
  })
})

describe("normalizeMime", () => {
  it("ramène audio/x-m4a à audio/mp4", () => {
    expect(normalizeMime("audio/x-m4a")).toBe("audio/mp4")
  })

  it.each(["image/png", "audio/mpeg", "audio/mp4", "image/svg+xml"])("laisse %s inchangé", (mime) => {
    expect(normalizeMime(mime)).toBe(mime)
  })
})

describe("mediaKind", () => {
  it.each(["image/jpeg", "image/png", "image/webp", "image/gif"])("%s est une image", (mime) => {
    expect(mediaKind(mime)).toBe("image")
  })

  it.each(["audio/mpeg", "audio/ogg", "audio/mp4"])("%s est un son", (mime) => {
    expect(mediaKind(mime)).toBe("sound")
  })

  it("audio/x-m4a est un son une fois normalisé", () => {
    expect(mediaKind(normalizeMime("audio/x-m4a"))).toBe("sound")
  })

  it.each(["image/svg+xml", "audio/wav", "video/mp4", "text/html", "application/pdf", ""])(
    "%s n'est pas accepté (SVG : script possible ; WAV : trop lourd)",
    (mime) => {
      expect(mediaKind(mime)).toBeNull()
    },
  )
})

describe("detectMime", () => {
  it("reconnaît un PNG, un GIF, un MP3 (ID3), un OGG et un M4A réels", () => {
    expect(detectMime(tinyPng())).toBe("image/png")
    expect(detectMime(tinyGif())).toBe("image/gif")
    expect(detectMime(tinyMp3())).toBe("audio/mpeg")
    expect(detectMime(tinyOgg())).toBe("audio/ogg")
    expect(detectMime(tinyM4a())).toBe("audio/mp4")
  })

  it("reconnaît un JPEG (FF D8 FF)", () => {
    expect(detectMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]))).toBe("image/jpeg")
  })

  it("reconnaît un WebP (« RIFF » … « WEBP »)", () => {
    const webp = new Uint8Array([...ascii("RIFF"), 0x1a, 0x00, 0x00, 0x00, ...ascii("WEBP"), ...ascii("VP8 ")])
    expect(detectMime(webp)).toBe("image/webp")
  })

  it("reconnaît un MP3 sans ID3 : trame FF Ex / FF Fx", () => {
    expect(detectMime(new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x00, 0x00]))).toBe("audio/mpeg")
    expect(detectMime(new Uint8Array([0xff, 0xe3, 0x90, 0x00, 0x00, 0x00]))).toBe("audio/mpeg")
  })

  it("un WAV (RIFF … WAVE) n'est pas un WebP : null", () => {
    const wav = new Uint8Array([...ascii("RIFF"), 0x24, 0x00, 0x00, 0x00, ...ascii("WAVE"), ...ascii("fmt ")])
    expect(detectMime(wav)).toBeNull()
  })

  it("du HTML, du SVG, des octets quelconques, un fichier vide ou trop court : null", () => {
    expect(detectMime(notAMedia())).toBeNull()
    expect(detectMime(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(detectMime(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBeNull()
    expect(detectMime(new Uint8Array([]))).toBeNull()
    expect(detectMime(new Uint8Array([0x89, 0x50]))).toBeNull()
  })
})
