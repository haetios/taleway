'use client'

import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react"
import { cn } from "@/lib/cn"
import { controlClasses, useField } from "./Field"
import { Icon, type IconName } from "./Icon"

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
    /** Icône à gauche (ex : "search", "mail") */
    icon?: IconName
    /** Élément à droite, dans le champ (ex : <Kbd>Ctrl K</Kbd>, bouton effacer) */
    suffix?: ReactNode
    /** Préfixe accolé à gauche, hors du champ (ex : "@") */
    addon?: ReactNode
    /** Force l'état invalide (sinon déduit du <Field error>) */
    invalid?: boolean
    controlSize?: 'sm' | 'md'
    ref?: Ref<HTMLInputElement>
}

/**
 * Champ texte. Dans un <Field>, l'id et les messages sont reliés automatiquement.
 * Ex : <Input icon="search" placeholder="Titre, @auteur, #tag…" suffix={<Kbd>Ctrl K</Kbd>} />
 */
export function Input({ icon, suffix, addon, invalid, controlSize = 'md', className, id, ...props }: InputProps) {
    const field = useField()
    const isInvalid = invalid ?? field?.invalid ?? false

    const input = (
        <input
            id={id ?? field?.id}
            aria-invalid={isInvalid || undefined}
            aria-describedby={field?.describedBy}
            {...props}
            className={cn(
                controlClasses(isInvalid, controlSize),
                // Padding gauche/droit ajouté seulement si icône/suffixe (px-* de base remplacé par pl/pr, plus spécifiques)
                icon && (controlSize === 'sm' ? 'pl-8' : 'pl-9'),
                Boolean(suffix) && 'pr-10',
                Boolean(addon) && 'rounded-l-none',
                !icon && !suffix && !addon && className,
            )}
        />
    )

    if (!icon && !suffix && !addon) return input

    return (
        <div className={cn('relative flex', className)}>
            {addon && (
                <span className="flex items-center rounded-l-md border border-r-0 border-border-strong bg-surface-2 px-3 text-sm text-muted">
                    {addon}
                </span>
            )}
            <div className="relative flex-1">
                {icon && <Icon name={icon} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />}
                {input}
                {suffix && <span className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center">{suffix}</span>}
            </div>
        </div>
    )
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
    invalid?: boolean
    ref?: Ref<HTMLTextAreaElement>
}

/** Zone de texte (min. 92 px, redimensionnable verticalement). Compteur : <Field counter="86 / 280">. */
export function Textarea({ invalid, className, id, ...props }: TextareaProps) {
    const field = useField()
    const isInvalid = invalid ?? field?.invalid ?? false
    return (
        <textarea
            id={id ?? field?.id}
            aria-invalid={isInvalid || undefined}
            aria-describedby={field?.describedBy}
            {...props}
            className={cn(controlClasses(isInvalid, null), 'min-h-23 w-full resize-y px-3 py-2.5 text-sm leading-[1.55]', className)}
        />
    )
}

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & {
    invalid?: boolean
    controlSize?: 'sm' | 'md'
    ref?: Ref<HTMLSelectElement>
}

/**
 * Select natif stylé (chevron à droite). Options en enfants.
 * Ex : <Select defaultValue="draft"><option value="draft">Brouillon</option>…</Select>
 */
export function Select({ invalid, controlSize = 'md', className, id, children, ...props }: SelectProps) {
    const field = useField()
    const isInvalid = invalid ?? field?.invalid ?? false
    return (
        <div className={cn('relative', className)}>
            <select
                id={id ?? field?.id}
                aria-invalid={isInvalid || undefined}
                aria-describedby={field?.describedBy}
                {...props}
                className={cn(controlClasses(isInvalid, controlSize), 'cursor-pointer appearance-none pr-8')}
            >
                {children}
            </select>
            <Icon name="chevron-down" size={15} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted" />
        </div>
    )
}
