import Link from "next/link"
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react"
import { cn } from "@/lib/cn"
import { Icon, Spinner, type IconName } from "./Icon"

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'accent' | 'danger' | 'danger-ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANTS: Record<ButtonVariant, string> = {
    primary: 'border-transparent bg-primary text-on-primary hover:bg-primary-hover',
    secondary: 'border-border-strong bg-surface text-foreground hover:bg-hover',
    soft: 'border-transparent bg-primary-soft text-primary-text hover:bg-primary/22',
    ghost: 'border-transparent bg-transparent text-foreground hover:bg-hover',
    accent: 'border-transparent bg-accent text-on-accent hover:bg-accent/90',
    danger: 'border-transparent bg-danger text-on-primary hover:bg-danger/90',
    'danger-ghost': 'border-transparent bg-transparent text-danger hover:bg-danger/10',
}

// Classes sans recouvrement (pas de tailwind-merge) : hauteur/texte, puis largeur OU padding
const SIZES: Record<ButtonSize, string> = {
    sm: 'h-control-sm gap-1.5 text-small',
    md: 'h-control gap-2 text-sm',
    lg: 'h-control-lg gap-2 text-ui',
}

const PADDING: Record<ButtonSize, string> = { sm: 'px-3', md: 'px-4', lg: 'px-5.5' }

const SQUARE: Record<ButtonSize, string> = { sm: 'w-control-sm', md: 'w-control', lg: 'w-control-lg' }

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    variant?: ButtonVariant
    size?: ButtonSize
    /** Icône avant le libellé (seule = bouton icône carré : fournir `aria-label`) */
    icon?: IconName
    /** Icône après le libellé */
    iconRight?: IconName
    /** Remplace l'icône par un spinner et désactive le bouton */
    loading?: boolean
    /** Pleine largeur */
    block?: boolean
    /** Rend un <Link> (navigation) au lieu d'un <button> */
    href?: string
    /** Réf. du <button> (ignorée avec `href`) */
    ref?: Ref<HTMLButtonElement>
    children?: ReactNode
}

/**
 * Bouton Taleway (docs/DESIGN.md §5 « Boutons »).
 * Ex : <Button icon="plus">Créer</Button> · <Button variant="secondary" href="/auth">Se connecter</Button>
 *      <Button variant="ghost" icon="bookmark" aria-label="Marque-page" />
 */
export function Button(
    {
        variant = 'primary',
        size = 'md',
        icon,
        iconRight,
        loading = false,
        block = false,
        href,
        className,
        children,
        type = 'button',
        disabled,
        ...props
    }: ButtonProps
) {
    const square = !children && !iconRight
    const iconSize = size === 'lg' ? 18 : 16
    const classes = cn(
        'inline-flex items-center justify-center shrink-0 whitespace-nowrap select-none rounded-md border',
        'font-semibold leading-none cursor-pointer transition-[background-color,border-color,color,transform] duration-150',
        'active:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        square ? SQUARE[size] : PADDING[size],
        block && 'w-full',
        className,
    )

    const content = (
        <>
            {loading ? <Spinner size={iconSize} /> : icon && <Icon name={icon} size={iconSize} />}
            {children}
            {iconRight && <Icon name={iconRight} size={iconSize} />}
        </>
    )

    if (href) {
        return (
            <Link href={href} className={classes} aria-disabled={disabled || loading || undefined} {...linkAttributes(props)}>
                {content}
            </Link>
        )
    }

    return (
        <button
            type={type}
            className={classes}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            {...props}
        >
            {content}
        </button>
    )
}

/**
 * Attributs de `props` transmis au <Link> (variante `href`) : accessibilité (`aria-*`, ex. le nom
 * d'un bouton icône), `data-*`, `id`, `title`. Les attributs propres à <button> (type, form, ref…) sont ignorés.
 */
function linkAttributes(props: object): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(props).filter(([key]) => key.startsWith('aria-') || key.startsWith('data-') || key === 'id' || key === 'title'),
    )
}

/** Boutons accolés (ex : annuler / rétablir). Les enfants sont des <Button>. */
export function ButtonGroup({ children, className, label }: { children: ReactNode, className?: string, label?: string }) {
    return (
        <div
            role="group"
            aria-label={label}
            className={cn(
                'inline-flex *:rounded-none [&>*:first-child]:rounded-l-md [&>*:last-child]:rounded-r-md [&>*+*]:-ml-px',
                className,
            )}
        >
            {children}
        </div>
    )
}
