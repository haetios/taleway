/**
 * Génère src/components/ui/icons.generated.ts : sous-ensemble d'icônes Iconify embarqué (SVG inline).
 * Pas d'appel réseau à l'API Iconify au runtime, rendu SSR immédiat, noms typés (`IconName`).
 *
 * Ajouter une icône : l'ajouter à ICONS (préfixe "lucide:" implicite) puis `pnpm icons:gen`.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const ICONS = [
    // Navigation & actions
    'plus', 'minus', 'search', 'bell', 'chevron-down', 'chevron-up', 'chevron-right', 'chevron-left', 'arrow-right', 'arrow-left',
    'x', 'check', 'ellipsis', 'filter', 'copy', 'link', 'external-link', 'undo-2', 'redo-2', 'save', 'upload', 'trash-2',
    'house', 'menu', 'log-out', 'settings', 'user', 'mail', 'at-sign', 'globe', 'shield', 'credit-card', 'keyboard', 'circle-help',
    // Lecture & catalogue
    'book-open', 'library', 'compass', 'heart', 'bookmark', 'eye', 'star', 'clock', 'message-circle', 'flame', 'feather',
    'swords', 'ghost', 'search-check', 'layout-grid', 'list', 'sliders-horizontal', 'moon', 'sun',
    // Studio
    'pen-tool', 'play', 'flag', 'file-text', 'git-branch', 'variable', 'zap', 'image', 'music', 'type', 'grip-vertical',
    'lock', 'unlock', 'cloud-check', 'bug', 'mouse-pointer-2', 'hand', 'sticky-note', 'panel-right-close', 'repeat',
    'volume-2', 'volume-x', 'sparkles', 'maximize-2', 'scan', 'route', 'history', 'map-pin', 'layers', 'palette', 'ruler',
    'square-mouse-pointer', 'braces',
    // Feedback
    'info', 'triangle-alert', 'circle-check', 'circle-x', 'loader-circle',
    // Marques (OAuth)
    'logos:google-icon', 'logos:discord-icon',
] as const

type IconifyJSON = {
    width?: number, height?: number
    icons: Record<string, { body: string, width?: number, height?: number }>
    aliases?: Record<string, { parent: string }>
}

const sets = new Map<string, IconifyJSON>()

function loadSet(prefix: string): IconifyJSON {
    let set = sets.get(prefix)
    if (!set) {
        const file = join(process.cwd(), "node_modules/@iconify/json/json", `${prefix}.json`)
        set = JSON.parse(readFileSync(file, "utf8")) as IconifyJSON
        sets.set(prefix, set)
    }
    return set
}

const out: Record<string, { body: string, width: number, height: number }> = {}
const missing: string[] = []

for (const full of ICONS) {
    const [prefix, name] = full.includes(':') ? full.split(':') : ['lucide', full]
    const set = loadSet(prefix)
    let key = name
    // Résolution des alias (ancien nom → nouveau)
    for (let i = 0; i < 5 && !set.icons[key] && set.aliases?.[key]; i++) key = set.aliases[key].parent
    const icon = set.icons[key]
    if (!icon) {
        missing.push(full)
        continue
    }
    out[full] = { body: icon.body, width: icon.width ?? set.width ?? 24, height: icon.height ?? set.height ?? 24 }
}

if (missing.length) {
    console.error(`Icônes introuvables : ${missing.join(', ')}`)
    process.exit(1)
}

const target = join(process.cwd(), "src/components/ui/icons.generated.ts")
writeFileSync(target, `// FICHIER GÉNÉRÉ par scripts/gen-icons.ts — ne pas modifier à la main (\`pnpm icons:gen\`).
// Sources : Lucide (ISC), Logos (CC0) via @iconify/json.

export const ICONS = ${JSON.stringify(out, null, 4)} as const

export type IconName = keyof typeof ICONS
`)

console.log(`${Object.keys(out).length} icônes → ${target}`)
