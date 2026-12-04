'use client'

import { useEffect, useRef } from "react"
import type { ReaderBlock } from "@/services/reading"

/** Durée des fondus de l'ambiance (remplacement, « Arrêter l'ambiance »). */
const FADE_MS = 800

function fade(audio: HTMLAudioElement, to: number, then?: () => void) {
    const from = audio.volume
    const started = performance.now()
    const step = (now: number) => {
        const progress = Math.min(1, (now - started) / FADE_MS)
        audio.volume = from + (to - from) * progress
        if (progress < 1) requestAnimationFrame(step)
        else then?.()
    }
    requestAnimationFrame(step)
}

/** Le navigateur refuse le son tant que le lecteur n'a pas interagi avec la page : on ignore ce refus. */
const play = (audio: HTMLAudioElement) => { audio.play().catch(() => { }) }

function stop(audio: HTMLAudioElement) {
    fade(audio, 0, () => {
        audio.pause()
        audio.src = ''
    })
}

/**
 * Sons d'une page du lecteur (docs/DESIGN.md « Médias ») : Effet = joue sur la page, coupé en la quittant ;
 * Ambiance = continue sur les pages suivantes, une seule à la fois, remplacée en fondu ; « Arrêter
 * l'ambiance » = fondu vers le silence ; quitter le lecteur coupe tout. `pageKey` change à chaque page affichée
 * (même nœud revisité compris) ; `muted` coupe le son sans oublier l'ambiance en cours.
 */
export function useReaderSound(blocks: ReaderBlock[] | null, pageKey: number, muted: boolean) {
    const ambience = useRef<{ url: string, audio: HTMLAudioElement } | null>(null)
    const effects = useRef<HTMLAudioElement[]>([])
    const mutedRef = useRef(muted)

    useEffect(() => {
        if (!blocks) return
        for (const sound of blocks) {
            if (sound.type === 'sound' && sound.mode === 'effect') {
                const audio = new Audio(sound.url)
                audio.loop = sound.loop
                audio.muted = mutedRef.current
                effects.current.push(audio)
                play(audio)
            } else if (sound.type === 'sound') {
                if (ambience.current?.url === sound.url) continue
                if (ambience.current) stop(ambience.current.audio)
                const audio = new Audio(sound.url)
                audio.loop = sound.loop
                audio.muted = mutedRef.current
                audio.volume = 0
                ambience.current = { url: sound.url, audio }
                play(audio)
                fade(audio, 1)
            } else if (sound.type === 'stop-ambience' && ambience.current) {
                stop(ambience.current.audio)
                ambience.current = null
            }
        }
        return () => {
            // Effets : coupés en quittant la page
            for (const audio of effects.current) {
                audio.pause()
                audio.src = ''
            }
            effects.current = []
        }
        // pageKey : une nouvelle page (même avec les mêmes blocs) rejoue ses sons
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pageKey])

    useEffect(() => {
        mutedRef.current = muted
        for (const audio of [...effects.current, ...(ambience.current ? [ambience.current.audio] : [])]) {
            audio.muted = muted
            // Son réactivé (un clic : le navigateur l'autorise) : un son refusé au départ démarre ; un son déjà
            // fini (effet sans boucle) ne rejoue pas
            if (!muted && audio.paused && !audio.ended && audio.src) play(audio)
        }
    }, [muted])

    // Sortie du lecteur : tout s'arrête (une fin coupe l'ambiance à la sortie de l'histoire)
    useEffect(() => () => {
        if (ambience.current) {
            ambience.current.audio.pause()
            ambience.current.audio.src = ''
            ambience.current = null
        }
    }, [])
}
