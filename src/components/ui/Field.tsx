'use client'

import { createContext, useContext, useId, type ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Icon } from "./Icon"

type FieldContextValue = {
    id: string
    describedBy?: string
    invalid: boolean
}

const FieldContext = createContext<FieldContextValue | null>(null)

/** Lit le contexte du <Field> parent (id, aria-describedby, état d'erreur) ; null hors d'un Field. */
export function useField(): FieldContextValue | null {
    return useContext(FieldContext)
}

/**
 * Champ de formulaire : label 13 px 600, aide 12 px `muted`, erreur 12 px `danger`.
 * Relie automatiquement le contrôle enfant (Input, Textarea, Select) au label et aux messages.
 * Ex : <Field label="Titre" hint="3 à 80 caractères." error={errors.title}><Input /></Field>
 */
export function Field(
    {
        label,
        hint,
        error,
        counter,
        className,
        children,
    }:
    {
        label?: ReactNode
        hint?: ReactNode
        /** Message d'erreur : passe le contrôle en état invalide (bordure `danger`) */
        error?: ReactNode
        /** Compteur affiché à droite du label (ex : "86 / 280") */
        counter?: ReactNode
        className?: string
        children: ReactNode
    }
) {
    const id = useId()
    const hintId = `${id}-hint`
    const errorId = `${id}-error`
    const describedBy = cn(error ? errorId : '', hint ? hintId : '') || undefined

    return (
        <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error) }}>
            <div className={cn('flex flex-col gap-1.5', className)}>
                {(label || counter) && (
                    <div className="flex items-baseline justify-between gap-3">
                        {label && <label htmlFor={id} className="text-small font-semibold text-foreground">{label}</label>}
                        {counter && <span className="ml-auto text-xs text-muted tabular-nums">{counter}</span>}
                    </div>
                )}
                {children}
                {error && (
                    <span id={errorId} className="inline-flex items-center gap-1 text-xs text-danger">
                        <Icon name="circle-x" size={13} /> {error}
                    </span>
                )}
                {hint && <span id={hintId} className="text-xs text-muted">{hint}</span>}
            </div>
        </FieldContext.Provider>
    )
}

/**
 * Classes communes aux contrôles texte (Input, Textarea, Select, OTP).
 * `size` = dimensions par défaut (largeur pleine, hauteur, padding) ; `null` = l'appelant les fournit
 * (pas de tailwind-merge : deux utilitaires concurrents, ex. w-full + w-11, ne se résolvent pas par l'ordre).
 */
export function controlClasses(invalid: boolean, size: 'sm' | 'md' | null = 'md'): string {
    return cn(
        'rounded-md border bg-input text-foreground placeholder:text-muted/75 transition-[border-color,box-shadow] duration-150',
        'focus:outline-none focus-visible:outline-none',
        size === 'sm' && 'h-control-sm w-full px-2.5 text-small',
        size === 'md' && 'h-control w-full px-3 text-sm',
        invalid
            ? 'border-danger focus:ring-3 focus:ring-danger/25'
            : 'border-border-strong hover:border-muted/60 focus:border-focus focus:ring-3 focus:ring-ring',
        'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-55',
    )
}
