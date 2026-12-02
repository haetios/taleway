'use client'

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react"
import { cn } from "@/lib/cn"
import { controlClasses, useField } from "./Field"

/**
 * Saisie du code OTP : cases d'un chiffre (46×52 px, mono 20 px), séparateur après la moitié.
 * Valeur contiguë (pas de trou) : le focus va toujours à la première case vide.
 * Gère le collage et l'auto-remplissage (`one-time-code`) d'un code entier.
 * Ex : <OtpInput value={code} onChange={setCode} onComplete={verify} />
 */
export function OtpInput(
    {
        value,
        onChange,
        onComplete,
        length = 6,
        invalid,
        disabled,
        autoFocus,
        className,
        label = 'Code de vérification',
    }:
    {
        value: string
        onChange: (value: string) => void
        /** Appelé quand toutes les cases sont remplies */
        onComplete?: (value: string) => void
        length?: number
        invalid?: boolean
        disabled?: boolean
        autoFocus?: boolean
        className?: string
        /** Nom accessible du groupe */
        label?: string
    }
) {
    const field = useField()
    const isInvalid = invalid ?? field?.invalid ?? false
    const refs = useRef<(HTMLInputElement | null)[]>([])
    const half = Math.ceil(length / 2)
    // Focus déplacé par le composant (≠ clic/Tab) : onFocus ne doit pas le rediriger,
    // car `value` y est encore l'ancienne valeur (re-rendu pas encore fait)
    const movingFocus = useRef(false)

    const focusBox = (index: number) => {
        const box = refs.current[Math.max(0, Math.min(index, length - 1))]
        movingFocus.current = true
        box?.focus()
        movingFocus.current = false
        box?.select()
    }

    const commit = (next: string) => {
        const clean = next.replace(/\D/g, '').slice(0, length)
        onChange(clean)
        if (clean.length === length) onComplete?.(clean)
        return clean
    }

    // Saisie dans la case `index` : un chiffre remplace, plusieurs (auto-remplissage) se répartissent
    const handleInput = (index: number, raw: string) => {
        let digits = raw.replace(/\D/g, '')
        if (!digits) return
        // Case déjà remplie sans sélection (curseur placé au clic) : garder le chiffre ajouté
        if (value[index] && digits.length === 2) digits = digits[0] === value[index] ? digits[1] : digits[0]
        const next = commit(value.slice(0, index) + digits + value.slice(index + digits.length))
        focusBox(Math.min(index + digits.length, next.length))
    }

    const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Backspace') {
            event.preventDefault()
            // Case remplie : on l'efface ; case vide : on efface la précédente
            const target = value[index] ? index : index - 1
            if (target < 0) return
            commit(value.slice(0, target) + value.slice(target + 1))
            focusBox(target)
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault()
            focusBox(index - 1)
        } else if (event.key === 'ArrowRight') {
            event.preventDefault()
            focusBox(Math.min(index + 1, value.length))
        }
    }

    const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
        event.preventDefault()
        const next = commit(event.clipboardData.getData('text'))
        focusBox(next.length)
    }

    return (
        <div
            role="group"
            aria-label={label}
            aria-describedby={field?.describedBy}
            className={cn('flex items-center gap-2', className)}
        >
            {Array.from({ length }, (_, i) => (
                <div key={i} className="contents">
                    {i === half && <span aria-hidden="true" className="text-muted">–</span>}
                    <input
                        ref={(el) => { refs.current[i] = el }}
                        id={i === 0 ? field?.id : undefined}
                        type="text"
                        inputMode="numeric"
                        autoComplete={i === 0 ? 'one-time-code' : 'off'}
                        pattern="[0-9]*"
                        aria-label={`Chiffre ${i + 1} sur ${length}`}
                        aria-invalid={isInvalid || undefined}
                        autoFocus={autoFocus && i === 0}
                        disabled={disabled}
                        value={value[i] ?? ''}
                        onChange={(e) => handleInput(i, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(i, e)}
                        onPaste={handlePaste}
                        // Pas de trou : une case au-delà de la saisie renvoie à la première case vide
                        onFocus={(e) => (!movingFocus.current && i > value.length ? focusBox(value.length) : e.target.select())}
                        className={cn(controlClasses(isInvalid, null), 'h-13 w-11.5 text-center font-mono text-xl font-semibold')}
                    />
                </div>
            ))}
        </div>
    )
}
