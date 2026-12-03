import type { CSSProperties, ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Icon, type IconName } from "./Icon"
import { toneStyle, type Tone } from "./tone"

/** Badge (fond = ton à 14 %, texte = ton mêlé à 78 % au texte). Ex : <Badge tone="success" dot>Publié</Badge> */
export function Badge(
    { tone = 'neutral', outline = false, dot = false, className, children }:
    { tone?: Tone, outline?: boolean, dot?: boolean, className?: string, children: ReactNode }
) {
    return (
        <span
            style={toneStyle(tone)}
            className={cn(
                'inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-sm px-1.75 text-[11.5px] font-semibold',
                'text-[color-mix(in_oklab,var(--tone)_78%,var(--foreground))]',
                outline
                    ? 'border border-[color-mix(in_oklab,var(--tone)_45%,transparent)]'
                    : 'bg-[color-mix(in_oklab,var(--tone)_14%,transparent)]',
                className,
            )}
        >
            {dot && <span aria-hidden="true" className="size-2 rounded-full bg-(--tone)" />}
            {children}
        </span>
    )
}

export type AlertTone = Extract<Tone, 'success' | 'warning' | 'danger' | 'info'>

export const ALERT_ICONS: Record<AlertTone, IconName> = {
    success: 'circle-check',
    warning: 'triangle-alert',
    danger: 'circle-x',
    info: 'info',
}

/**
 * Alerte en ligne (fond 9 % sur `surface`, bordure 38 %).
 * Ex : <Alert tone="danger" title="Échec de l'enregistrement">Vérifiez votre connexion.</Alert>
 */
export function Alert(
    { tone = 'info', title, icon, className, children }:
    { tone?: AlertTone, title?: ReactNode, icon?: IconName, className?: string, children?: ReactNode }
) {
    return (
        <div
            role={tone === 'danger' ? 'alert' : 'status'}
            style={toneStyle(tone)}
            className={cn(
                'flex items-start gap-3 rounded-md border px-3.5 py-3 text-sm',
                'border-[color-mix(in_oklab,var(--tone)_38%,transparent)] bg-[color-mix(in_oklab,var(--tone)_9%,var(--surface))]',
                className,
            )}
        >
            <Icon name={icon ?? ALERT_ICONS[tone]} className="mt-0.5 text-(--tone)" />
            <div>
                {title && <strong className="mb-0.5 block font-semibold">{title}</strong>}
                {children}
            </div>
        </div>
    )
}

/** Barre de progression (6 px, ou 3 px avec `thin` pour le lecteur). `value` de 0 à 100. */
export function Progress(
    { value, thin = false, className, label }:
    { value: number, thin?: boolean, className?: string, label?: string }
) {
    const clamped = Math.max(0, Math.min(100, value))
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(clamped)}
            className={cn('overflow-hidden rounded-full bg-surface-2', thin ? 'h-0.75' : 'h-1.5', className)}
        >
            <span className="block h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${clamped}%` }} />
        </div>
    )
}

const SKELETON_RADIUS = { sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', full: 'rounded-full' } as const

/**
 * Bloc de chargement animé ; dimensions via className ou style, arrondi via `radius` (jamais un
 * `rounded-*` dans className : deux utilitaires concurrents, erreur n°23).
 * Ex : <Skeleton className="h-3 w-2/3" /> · <Skeleton radius="full" className="size-16" />
 */
export function Skeleton(
    { radius = 'sm', className, style }:
    { radius?: keyof typeof SKELETON_RADIUS, className?: string, style?: CSSProperties }
) {
    return (
        <div
            aria-hidden="true"
            style={style}
            className={cn(
                'animate-shimmer bg-size-[200%_100%]',
                SKELETON_RADIUS[radius],
                'bg-[linear-gradient(90deg,var(--surface-2)_25%,var(--hover)_50%,var(--surface-2)_75%)]',
                className,
            )}
        />
    )
}

const AVATAR_SIZES = { sm: 'size-6 text-[10px]', md: 'size-8 text-xs', lg: 'size-16 text-[22px]' } as const

/** Avatar à initiales (fond `accent`). Ex : <Avatar name="Maëlle R." /> */
export function Avatar(
    { name, size = 'md', className }:
    { name: string, size?: keyof typeof AVATAR_SIZES, className?: string }
) {
    const initials = name
        .split(/[\s._-]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]!.toUpperCase())
        .join('')
    return (
        <span
            role="img"
            aria-label={name}
            className={cn('inline-grid shrink-0 place-items-center rounded-full bg-accent font-bold text-on-accent', AVATAR_SIZES[size], className)}
        >
            {initials}
        </span>
    )
}

/** Touche de clavier (raccourcis). Ex : <Kbd>Ctrl K</Kbd> */
export function Kbd({ children, className }: { children: ReactNode, className?: string }) {
    return (
        <kbd className={cn('rounded-sm border border-border-strong bg-surface-2 px-1.25 py-px font-mono text-[11px] text-muted', className)}>
            {children}
        </kbd>
    )
}
