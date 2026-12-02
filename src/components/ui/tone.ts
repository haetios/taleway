import type { CSSProperties } from "react"

/** Tons sémantiques des badges, alertes et toasts (docs/DESIGN.md §2). */
export type Tone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'info'

const TONE_VAR: Record<Tone, string> = {
    neutral: 'var(--muted)',
    primary: 'var(--primary-text)',
    accent: 'var(--accent)',
    success: 'var(--success)',
    warning: 'var(--warning)',
    danger: 'var(--danger)',
    info: 'var(--info)',
}

/**
 * Pose la variable CSS `--tone`, lue par les classes de teintes dérivées
 * (ex : `bg-[color-mix(in_oklab,var(--tone)_14%,transparent)]`).
 */
export function toneStyle(tone: Tone): CSSProperties {
    return { ['--tone' as string]: TONE_VAR[tone] } as CSSProperties
}
