/**
 * LAB — propositions de styles (temporaire, à supprimer une fois le style figé).
 * Chaque thème = tokens (couleurs, formes, typo) + variantes de disposition.
 * Seul le style retenu ("taleway") est conservé, pour référence. Spécification : docs/DESIGN.md.
 */

export type LabTheme = {
    slug: string
    name: string
    tagline: string
    description: string
    keywords: string[]
    pros: string[]
    cons: string[]
    mode: 'light' | 'dark'
    fonts: { display: string, ui: string, reading: string, mono: string }
    colors: {
        bg: string, surface: string, surface2: string, input: string, hover: string
        text: string, muted: string, border: string, borderStrong: string
        primary: string, primaryHover: string, onPrimary: string, primaryText: string
        accent: string, onAccent: string
        success: string, warning: string, danger: string, info: string, focus: string
        canvas: string, canvasPattern: string, edge: string
        kStart: string, kPage: string, kEnd: string
    }
    shape: {
        rSm: string, rMd: string, rLg: string, rBtn: string, rInput: string, rChip: string, rNode: string
        bw: string
        shadowSm: string, shadowMd: string, shadowLg: string
        btnShadow: string, btnShadowHover: string, btnShadowActive: string
        btnHover: string, btnActive: string
        controlH: string
    }
    type: {
        headingWeight: number, headingTracking: string, headingTransform: 'none' | 'uppercase'
        btnWeight: number, btnTransform: 'none' | 'uppercase', btnTracking: string
        baseSize: string
    }
    layout: {
        header: 'bar' | 'floating'
        panel: 'right' | 'floating'
        panelNav: 'tabs' | 'rail'
        node: 'card' | 'pill'
        edge: 'bezier' | 'step'
        texture: 'none' | 'paper'
        toolbar: 'left' | 'bottom'
        flow: 'vertical' | 'horizontal'
    }
}

const noBtnFx = {
    btnShadow: 'none', btnShadowHover: 'none', btnShadowActive: 'none',
    btnHover: 'none', btnActive: 'translateY(1px)',
}

// Couleurs & polices "Atelier"
const ATELIER_FONTS: LabTheme['fonts'] = { display: 'var(--font-inter)', ui: 'var(--font-inter)', reading: 'var(--font-source-serif)', mono: 'var(--font-jetbrains-mono)' }
const ATELIER_COLORS: LabTheme['colors'] = {
    bg: '#F7F8FA', surface: '#FFFFFF', surface2: '#F1F3F6', input: '#FFFFFF', hover: '#EEF0F4',
    text: '#0F1729', muted: '#5E6778', border: '#E4E7EC', borderStrong: '#D0D5DD',
    primary: '#4F46E5', primaryHover: '#4338CA', onPrimary: '#FFFFFF', primaryText: '#4338CA',
    accent: '#0EA5E9', onAccent: '#FFFFFF',
    success: '#16A34A', warning: '#D97706', danger: '#DC2626', info: '#0284C7', focus: '#6366F1',
    canvas: '#F7F8FA', canvasPattern: '#CDD3DC', edge: '#98A2B3',
    kStart: '#16A34A', kPage: '#4F46E5', kEnd: '#E11D48',
}
// Éditeur de graphe "Atelier"
const ATELIER_STUDIO = { panel: 'right', panelNav: 'rail', node: 'card', edge: 'step', toolbar: 'left', flow: 'horizontal' } as const

export const THEMES: LabTheme[] = [
    // Style retenu ─────────────────────────────────────────────────────────
    {
        slug: 'taleway',
        name: 'Taleway',
        tagline: 'Mix retenu',
        description: "Éditeur de graphe, polices et couleurs « Atelier » ; formes et style des composants « Encre & Papier » (angles doux 4–10 px, contrôles 40 px, boutons 600) ; header flottant « Sauge ».",
        keywords: ['clair', 'Inter', 'indigo', 'header flottant'],
        pros: ['Studio dense et efficace (Atelier)', 'Composants un peu plus généreux et lisibles (Encre)', 'Header flottant moderne sans excès (Sauge)'],
        cons: ['Identité « roman » portée surtout par la police de lecture', 'À valider : mode sombre du studio'],
        mode: 'light',
        fonts: ATELIER_FONTS,
        colors: ATELIER_COLORS,
        shape: {
            // formes Encre & Papier, sauf les nœuds (éditeur Atelier)
            rSm: '4px', rMd: '6px', rLg: '10px', rBtn: '6px', rInput: '6px', rChip: '4px', rNode: '10px',
            bw: '1px',
            // ombres Encre, teinte neutre (la teinte chaude détonnerait sur la palette froide)
            shadowSm: '0 1px 2px rgba(16,24,40,.06)', shadowMd: '0 4px 14px rgba(16,24,40,.08)', shadowLg: '0 18px 44px -10px rgba(16,24,40,.22)',
            ...noBtnFx, controlH: '40px',
        },
        type: { headingWeight: 600, headingTracking: '-0.02em', headingTransform: 'none', btnWeight: 600, btnTransform: 'none', btnTracking: '0', baseSize: '15px' },
        layout: { header: 'floating', texture: 'none', ...ATELIER_STUDIO },
    },
]

export function getTheme(slug: string) {
    return THEMES.find((t) => t.slug === slug)
}

/** Transforme un thème en variables CSS appliquées sur la racine `.lab`. */
export function themeToCssVars(t: LabTheme): Record<string, string> {
    const c = t.colors, s = t.shape, ty = t.type
    return {
        '--c-bg': c.bg, '--c-surface': c.surface, '--c-surface-2': c.surface2, '--c-input': c.input, '--c-hover': c.hover,
        '--c-text': c.text, '--c-muted': c.muted, '--c-border': c.border, '--c-border-strong': c.borderStrong,
        '--c-primary': c.primary, '--c-primary-hover': c.primaryHover, '--c-on-primary': c.onPrimary, '--c-primary-text': c.primaryText,
        '--c-accent': c.accent, '--c-on-accent': c.onAccent,
        '--c-success': c.success, '--c-warning': c.warning, '--c-danger': c.danger, '--c-info': c.info, '--c-focus': c.focus,
        '--c-canvas': c.canvas, '--c-canvas-pattern': c.canvasPattern, '--c-edge': c.edge,
        '--k-start': c.kStart, '--k-page': c.kPage, '--k-end': c.kEnd,
        '--r-sm': s.rSm, '--r-md': s.rMd, '--r-lg': s.rLg, '--r-btn': s.rBtn, '--r-input': s.rInput, '--r-chip': s.rChip, '--r-node': s.rNode,
        '--bw': s.bw,
        '--shadow-sm': s.shadowSm, '--shadow-md': s.shadowMd, '--shadow-lg': s.shadowLg,
        '--btn-shadow': s.btnShadow, '--btn-shadow-hover': s.btnShadowHover, '--btn-shadow-active': s.btnShadowActive,
        '--btn-hover': s.btnHover, '--btn-active': s.btnActive,
        '--control-h': s.controlH,
        '--f-display': t.fonts.display, '--f-ui': t.fonts.ui, '--f-reading': t.fonts.reading, '--f-mono': t.fonts.mono,
        '--heading-weight': String(ty.headingWeight), '--heading-tracking': ty.headingTracking, '--heading-transform': ty.headingTransform,
        '--btn-weight': String(ty.btnWeight), '--btn-transform': ty.btnTransform, '--btn-tracking': ty.btnTracking,
        '--base-size': ty.baseSize,
        '--btn-border': 'transparent',
        'colorScheme': t.mode,
    }
}
