import Link from "next/link"
import { Fragment, type ReactNode } from "react"
import { cn } from "@/lib/cn"
import { Icon } from "./Icon"

/**
 * Onglets (soulignement 2 px `primary-text` + compteur). Contrôlés ; le contenu est rendu par le parent.
 * Ex : <Tabs items={[{ value: 'stories', label: 'Histoires', count: 12 }]} value={tab} onChange={setTab} />
 */
export function Tabs<T extends string>(
    { items, value, onChange, className, label }:
    {
        items: { value: T, label: ReactNode, count?: number }[]
        value: T
        onChange: (value: T) => void
        className?: string
        label?: string
    }
) {
    return (
        <div role="tablist" aria-label={label} className={cn('flex gap-0.5 border-b border-border', className)}>
            {items.map((item) => (
                <button
                    key={item.value}
                    type="button"
                    role="tab"
                    aria-selected={item.value === value}
                    tabIndex={item.value === value ? 0 : -1}
                    onClick={() => onChange(item.value)}
                    onKeyDown={(event) => {
                        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
                        const index = items.findIndex((i) => i.value === value)
                        const next = items[(index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]
                        onChange(next.value)
                        const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
                        tabs?.[items.indexOf(next)]?.focus()
                    }}
                    className={cn(
                        '-mb-px inline-flex cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-foreground',
                        'aria-selected:border-primary-text aria-selected:text-foreground',
                    )}
                >
                    {item.label}
                    {item.count !== undefined && (
                        <span className="rounded-full bg-surface-2 px-1.5 text-[11px] text-muted tabular-nums">{item.count}</span>
                    )}
                </button>
            ))}
        </div>
    )
}

/** Fil d'Ariane ; le dernier élément est la page courante. Ex : <Breadcrumbs items={[{ label: 'Studio', href: '/studio' }, { label: 'Réglages' }]} /> */
export function Breadcrumbs({ items, className }: { items: { label: ReactNode, href?: string }[], className?: string }) {
    return (
        <nav aria-label="Fil d'Ariane" className={cn('flex items-center gap-1.5 text-small text-muted', className)}>
            {items.map((item, i) => {
                const last = i === items.length - 1
                return (
                    <Fragment key={i}>
                        {i > 0 && <Icon name="chevron-right" size={13} />}
                        {last || !item.href
                            ? <span aria-current={last ? 'page' : undefined} className={cn(last && 'font-medium text-foreground')}>{item.label}</span>
                            : <Link href={item.href} className="transition-colors duration-150 hover:text-foreground">{item.label}</Link>}
                    </Fragment>
                )
            })}
        </nav>
    )
}

/** Pages affichées : 1 … (courante ± 1) … dernière. */
export function paginationRange(page: number, pageCount: number): (number | 'gap')[] {
    const pages = new Set([1, pageCount, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pageCount))
    const sorted = [...pages].sort((a, b) => a - b)
    const range: (number | 'gap')[] = []
    sorted.forEach((p, i) => {
        if (i > 0 && p - sorted[i - 1] > 1) range.push(p - sorted[i - 1] === 2 ? p - 1 : 'gap')
        range.push(p)
    })
    return range
}

/** Pagination (pages 1-indexées). Ex : <Pagination page={page} pageCount={12} onChange={setPage} /> */
export function Pagination(
    { page, pageCount, onChange, className }:
    { page: number, pageCount: number, onChange: (page: number) => void, className?: string }
) {
    if (pageCount <= 1) return null
    const base = 'inline-flex h-8.5 min-w-8.5 cursor-pointer items-center justify-center rounded-md border border-transparent px-2 text-sm text-muted transition-colors duration-150 hover:bg-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-45'
    return (
        <nav aria-label="Pagination" className={cn('flex gap-1', className)}>
            <button type="button" className={base} disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Page précédente">
                <Icon name="chevron-left" />
            </button>
            {paginationRange(page, pageCount).map((p, i) => p === 'gap'
                ? <span key={`gap-${i}`} className="inline-flex min-w-8.5 items-center justify-center text-muted">…</span>
                : (
                    <button
                        key={p}
                        type="button"
                        aria-current={p === page ? 'page' : undefined}
                        onClick={() => onChange(p)}
                        className={cn(base, 'aria-[current=page]:border-border-strong aria-[current=page]:bg-surface aria-[current=page]:font-semibold aria-[current=page]:text-foreground')}
                    >
                        {p}
                    </button>
                ))}
            <button type="button" className={base} disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label="Page suivante">
                <Icon name="chevron-right" />
            </button>
        </nav>
    )
}
