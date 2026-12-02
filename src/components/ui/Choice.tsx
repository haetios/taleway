import Link from "next/link"
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Icon } from "./Icon"

type ChoiceProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'children'> & {
    /** Libellé cliquable à droite (ou à gauche pour l'interrupteur) */
    children?: ReactNode
}

const rowClasses = 'inline-flex items-center gap-2.5 text-sm cursor-pointer has-disabled:cursor-not-allowed has-disabled:opacity-55'

const boxClasses = cn(
    'peer size-4.5 shrink-0 cursor-pointer appearance-none border border-border-strong bg-input transition-colors duration-150',
    'checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    'disabled:cursor-not-allowed',
)

/** Case à cocher 18 px. Ex : <Checkbox defaultChecked>Visible</Checkbox> */
export function Checkbox({ children, className, ...props }: ChoiceProps) {
    return (
        <label className={cn(rowClasses, className)}>
            <span className="relative inline-grid place-items-center">
                <input type="checkbox" {...props} className={cn(boxClasses, 'rounded-sm')} />
                <Icon name="check" size={13} className="pointer-events-none absolute text-on-primary opacity-0 peer-checked:opacity-100 [&_path]:stroke-3" />
            </span>
            {children}
        </label>
    )
}

/** Bouton radio 18 px. Ex : <Radio name="visibility" value="public">Public</Radio> */
export function Radio({ children, className, ...props }: ChoiceProps) {
    return (
        <label className={cn(rowClasses, className)}>
            <input type="radio" {...props} className={cn(boxClasses, 'rounded-full checked:shadow-[inset_0_0_0_3px_var(--input)]')} />
            {children}
        </label>
    )
}

/**
 * Interrupteur 36×20 (role="switch"). Libellé à gauche, interrupteur poussé à droite si `className="justify-between"`.
 * Ex : <Switch checked={autosave} onChange={(e) => setAutosave(e.target.checked)}>Sauvegarde automatique</Switch>
 */
export function Switch({ children, className, ...props }: ChoiceProps) {
    return (
        <label className={cn(rowClasses, className)}>
            {children}
            <input
                type="checkbox"
                role="switch"
                {...props}
                className={cn(
                    'relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-border-strong transition-colors duration-150',
                    "after:absolute after:top-1/2 after:left-0.5 after:size-3.5 after:-translate-y-1/2 after:rounded-full after:bg-surface after:shadow-sm after:transition-[left] after:duration-150 after:content-['']",
                    'checked:bg-primary checked:after:left-[calc(100%-1rem)]',
                    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed',
                )}
            />
        </label>
    )
}

/**
 * Contrôle segmenté (choix exclusif court : Lecture / Édition / Debug).
 * Ex : <Segmented options={[{ value: 'read', label: 'Lecture' }]} value={mode} onChange={setMode} />
 */
export function Segmented<T extends string>(
    {
        options,
        value,
        onChange,
        className,
        label,
    }:
    {
        options: { value: T, label: ReactNode }[]
        value: T
        onChange: (value: T) => void
        className?: string
        /** Nom accessible du groupe */
        label?: string
    }
) {
    return (
        <div role="group" aria-label={label} className={cn('inline-flex gap-0.5 rounded-md border border-border bg-surface-2 p-0.75', className)}>
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                    className={cn(
                        'inline-flex h-7.5 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-small font-medium text-muted transition-colors duration-150 hover:text-foreground',
                        'aria-pressed:bg-surface aria-pressed:text-foreground aria-pressed:shadow-sm',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    )
}

/** Chip de filtre (active = `primary-soft` + bordure primaire). Ex : <Chip active onClick={…}>Horreur</Chip> · <Chip href="/?q=…">Horreur</Chip> */
export function Chip(
    { active = false, href, className, children, ...props }:
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
        active?: boolean
        /** Rend un <Link> (filtre porté par l'URL) : l'état actif est alors `aria-current="page"` */
        href?: string
        children: ReactNode
    }
) {
    const classes = cn(
        'inline-flex h-7.5 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-sm border px-3 text-small transition-colors duration-150',
        active
            ? 'border-primary bg-primary-soft font-semibold text-primary-text'
            : 'border-border-strong bg-surface text-foreground hover:bg-hover',
        className,
    )

    if (href) {
        return <Link href={href} aria-current={active ? 'page' : undefined} className={classes}>{children}</Link>
    }

    return (
        <button type="button" aria-pressed={active} {...props} className={classes}>
            {children}
        </button>
    )
}
