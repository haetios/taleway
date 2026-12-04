import Link from "next/link"
import type { CSSProperties } from "react"
import { THEMES, themeToCssVars } from "./_lib/themes"

const LAYOUT_LABELS: Record<string, Record<string, string>> = {
    header: { bar: 'Barre pleine largeur', floating: 'Flottant arrondi' },
    panel: { right: 'Ancré à droite', floating: 'Flottant' },
    panelNav: { tabs: 'Onglets', rail: 'Rail d’icônes' },
    node: { card: 'Carte', pill: 'Pilule' },
    edge: { bezier: 'Courbes', step: 'Orthogonales' },
    flow: { vertical: 'Haut → bas', horizontal: 'Gauche → droite' },
    toolbar: { left: 'Verticale à gauche', bottom: 'Horizontale en bas' },
}

export default function LabIndex() {
    return (
        <div style={{ minHeight: '100%', background: '#f6f6f7', color: '#18181b', fontFamily: 'system-ui, sans-serif' }}>
            <div style={{ maxWidth: 1280, margin: '0 auto', padding: '56px 28px 80px' }}>
                <p style={{ fontSize: 12, letterSpacing: '.1em', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Taleway · Lab (temporaire)</p>
                <Link href="/lab/story" style={{ display: 'inline-block', margin: '8px 0 16px', padding: '8px 14px', borderRadius: 8, background: '#4F46E5', color: '#fff', fontWeight: 600, fontSize: 14 }}>
                    Nouveau : lab du studio et du lecteur →
                </Link>
                <h1 style={{ fontSize: 38, fontWeight: 700, letterSpacing: '-0.02em', margin: '8px 0 10px' }}>Choisir le style</h1>
                <p style={{ color: '#52525b', maxWidth: 760, lineHeight: 1.6 }}>
                    Style retenu, conservé pour référence (spécification : docs/DESIGN.md). Chaque page contient le même contenu (header, accueil, <strong>studio interactif</strong>, lecteur + debug,
                    page paramètres, connexion OTP, composants, tokens, footer) : seuls les couleurs, formes, typographies et la <strong>disposition</strong> changent.
                    
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))', gap: 20, marginTop: 36 }}>
                    {THEMES.map((t, i) => (
                        <Link key={t.slug} href={`/lab/${t.slug}`} style={{ display: 'block', background: '#fff', borderRadius: 14, border: '1px solid #e4e4e7', overflow: 'hidden', boxShadow: '0 1px 2px rgba(0,0,0,.04)' }}>
                            {/* Aperçu thémé */}
                            <div className="lab" style={{ ...(themeToCssVars(t) as CSSProperties), padding: 18, borderBottom: '1px solid #e4e4e7' }} data-node={t.layout.node} data-mode={t.mode}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                                    <span className="logo" style={{ fontSize: 17 }}><span className="logo-mark" style={{ width: 24, height: 24 }}>T</span>Taleway</span>
                                    <span className="badge" style={{ marginLeft: 'auto' }}>{t.mode === 'dark' ? 'Sombre' : 'Clair'}</span>
                                </div>
                                <div className="display" style={{ fontSize: 24, lineHeight: 1.15, marginBottom: 12 }}>Vos choix écrivent <span className="text-primary">la suite</span>.</div>
                                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                                    <span className="btn btn-primary btn-sm">Lire</span>
                                    <span className="btn btn-secondary btn-sm">Studio</span>
                                    <span className="chip is-active" style={{ height: 'calc(var(--control-h) - 8px)' }}>Enquête</span>
                                </div>
                                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                    <input className="input input-sm" placeholder="vous@exemple.fr" readOnly style={{ flex: 1 }} />
                                    <div className="node" data-kind="page" style={{ width: 130, padding: '6px 10px', fontSize: 12, fontWeight: 600 }}>Le gardien</div>
                                </div>
                                <div style={{ display: 'flex', gap: 4, marginTop: 14 }}>
                                    {[t.colors.bg, t.colors.surface, t.colors.text, t.colors.primary, t.colors.accent, t.colors.kStart, t.colors.kPage, t.colors.kEnd].map((c, j) => (
                                        <span key={j} style={{ flex: 1, height: 14, borderRadius: 3, background: c, border: '1px solid rgba(128,128,128,.25)' }} />
                                    ))}
                                </div>
                            </div>
                            {/* Description neutre */}
                            <div style={{ padding: 18 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                    {i === 0
                                        ? <span style={{ background: '#18181b', color: '#fff', fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, alignSelf: 'center' }}>RETENU</span>
                                        : <span style={{ color: '#a1a1aa', fontWeight: 600 }}>{i}.</span>}
                                    <h2 style={{ fontSize: 19, fontWeight: 700 }}>{t.name}</h2>
                                    <span style={{ color: '#71717a', fontSize: 14 }}>— {t.tagline}</span>
                                </div>
                                <p style={{ color: '#52525b', fontSize: 14, lineHeight: 1.55, marginTop: 8 }}>{t.description}</p>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12, fontSize: 13, lineHeight: 1.5 }}>
                                    <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', color: '#166534' }}>{t.pros.map((p) => <li key={p}>+ {p}</li>)}</ul>
                                    <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none', color: '#9f1239' }}>{t.cons.map((p) => <li key={p}>− {p}</li>)}</ul>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>

                <h2 style={{ fontSize: 24, fontWeight: 700, margin: '56px 0 14px' }}>Disposition de chaque proposition</h2>
                <div style={{ overflowX: 'auto', background: '#fff', border: '1px solid #e4e4e7', borderRadius: 12 }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                        <thead>
                            <tr style={{ background: '#fafafa', textAlign: 'left' }}>
                                {['Style', 'Header', 'Panneau studio', 'Nav. panneau', 'Nœuds', 'Arêtes', 'Sens du graphe', 'Barre d’outils'].map((h) => (
                                    <th key={h} style={{ padding: '10px 12px', borderBottom: '1px solid #e4e4e7', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {THEMES.map((t) => (
                                <tr key={t.slug}>
                                    <td style={{ padding: '9px 12px', borderBottom: '1px solid #f0f0f2', fontWeight: 600 }}><Link href={`/lab/${t.slug}`} style={{ textDecoration: 'underline' }}>{t.name}</Link></td>
                                    {(['header', 'panel', 'panelNav', 'node', 'edge', 'flow', 'toolbar'] as const).map((k) => (
                                        <td key={k} style={{ padding: '9px 12px', borderBottom: '1px solid #f0f0f2', color: '#3f3f46', whiteSpace: 'nowrap' }}>{LAYOUT_LABELS[k][t.layout[k]]}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}
