'use client'

import Link from "next/link"
import { useState, type CSSProperties, type ReactNode } from "react"
import type { IconMap } from "../_lib/icons"
import { type LabTheme, themeToCssVars } from "../_lib/themes"
import { Ic, IconsProvider } from "./Ic"
import StudioDemo from "./StudioDemo"

const tone = (v: string) => ({ ['--tone' as string]: v }) as CSSProperties

const STORIES = [
    { title: 'Le Phare de Kerros', author: 'Maëlle R.', genre: 'Enquête', icon: 'search-check', g1: '#22324d', g2: '#5f7fa8', reads: '12,4 k', likes: '1,2 k', endings: 6, minutes: 45, badge: 'Nouveau' },
    { title: 'Sous la peau', author: 'Joss Ferrand', genre: 'Horreur', icon: 'ghost', g1: '#2a0f16', g2: '#8b2f3c', reads: '8,1 k', likes: '930', endings: 9, minutes: 60 },
    { title: 'Deux étés à Lisbonne', author: 'Inès Morel', genre: 'Romance', icon: 'heart', g1: '#c25b7a', g2: '#f0b39b', reads: '21 k', likes: '3,4 k', endings: 4, minutes: 35, badge: 'Populaire' },
    { title: 'La Couronne de sel', author: 'T. Aubrac', genre: 'Fantasy', icon: 'swords', g1: '#24493f', g2: '#9bbf7f', reads: '5,6 k', likes: '610', endings: 12, minutes: 90, premium: true },
]

function Cover({ s }: { s: typeof STORIES[number] }) {
    return (
        <div className="cover" style={{ ['--g1' as string]: s.g1, ['--g2' as string]: s.g2 } as CSSProperties}>
            <span className="cover-ico"><Ic n={s.icon} size={20} /></span>
            <span className="cover-title">{s.title}</span>
        </div>
    )
}

function Section({ id, eyebrow, title, desc, children, right }: { id: string, eyebrow: string, title: string, desc?: string, children: ReactNode, right?: ReactNode }) {
    return (
        <section id={id} className="lab-section">
            <div className="container">
                <div className="section-head">
                    <div>
                        <div className="eyebrow" style={{ marginBottom: 8 }}>{eyebrow}</div>
                        <h2>{title}</h2>
                        {desc && <p className="muted" style={{ marginTop: 8 }}>{desc}</p>}
                    </div>
                    {right}
                </div>
                {children}
            </div>
        </section>
    )
}

function Sel({ value, options, className = '' }: { value: string, options: string[], className?: string }) {
    return (
        <span className="select-wrap">
            <select className={`select ${className}`} defaultValue={value}>
                {options.map((o) => <option key={o}>{o}</option>)}
            </select>
            <Ic n="chevron-down" size={15} />
        </span>
    )
}

export default function Showcase({ theme, icons, index, total, prev, next }: {
    theme: LabTheme, icons: IconMap, index: number, total: number,
    prev: { slug: string, name: string }, next: { slug: string, name: string }
}) {
    const L = theme.layout
    return (
        <IconsProvider icons={icons}>
            <div
                className="lab"
                style={themeToCssVars(theme) as CSSProperties}
                data-mode={theme.mode}
                data-header={L.header}
                data-panel={L.panel}
                data-node={L.node}
                data-texture={L.texture}
                data-toolbar={L.toolbar}
            >
                <SiteHeader />
                <Home />

                <Section id="studio" eyebrow="Studio" title="Éditeur de graphe" right={<p className="muted" style={{ fontSize: 13, maxWidth: 360, textAlign: 'right' }}>Interactif : cliquez un nœud ou un libellé de choix, glissez les nœuds, zoomez. Le panneau suit la sélection.</p>}>
                    <StudioDemo theme={theme} />
                </Section>

                <Section id="lecteur" eyebrow="Lecteur" title="Lecture d’une page + mode debug">
                    <Reader />
                </Section>

                <Section id="page" eyebrow="Page standard" title="Profil & paramètres">
                    <SettingsPage />
                </Section>

                <Section id="auth" eyebrow="Page standard" title="Connexion / inscription">
                    <AuthDemo />
                </Section>

                <Section id="composants" eyebrow="Composants" title="Boutons, champs, feedback, navigation">
                    <Components />
                </Section>

                <Section id="tokens" eyebrow="Fondations" title="Couleurs, typographie, formes">
                    <Tokens theme={theme} />
                </Section>

                <SiteFooter />
                <div style={{ height: 70 }} />
            </div>

            {/* Navigation du lab (neutre) */}
            <nav className="lab-nav">
                <Link href="/lab"><Ic n="layout-grid" size={14} /> Tous</Link>
                <span className="sep" />
                {total > 1 && <Link href={`/lab/${prev.slug}`} title={prev.name}><Ic n="chevron-left" size={14} /></Link>}
                <span className="cur">{total > 1 ? `${index + 1}/${total} · ` : ''}{theme.name}</span>
                {total > 1 && <Link href={`/lab/${next.slug}`} title={next.name}><Ic n="chevron-right" size={14} /></Link>}
                <span className="sep" />
                <span className="anchors">
                    {[['studio', 'Studio'], ['lecteur', 'Lecteur'], ['page', 'Page'], ['auth', 'Auth'], ['composants', 'Composants'], ['tokens', 'Tokens']].map(([id, l]) => (
                        <a key={id} href={`#${id}`}>{l}</a>
                    ))}
                </span>
            </nav>
        </IconsProvider>
    )
}

// ================================================================== Header

function SiteHeader() {
    const nav = [['compass', 'Explorer', true], ['library', 'Bibliothèque', false], ['pen-tool', 'Studio', false]] as const
    const logo = (
        <span className="logo">
            <span className="logo-mark"><Ic n="feather" size={16} /></span>
            Taleway
        </span>
    )
    return (
        <header className="site-header">
            <div className="header-inner">
                {logo}
                <nav style={{ display: 'flex', gap: 4 }}>
                    {nav.map(([icon, label, active]) => (
                        <a key={label} className={`nav-link ${active ? 'is-active' : ''}`}><Ic n={icon} size={15} /> {label}</a>
                    ))}
                </nav>
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div className="input-wrap" style={{ width: 260 }}>
                        <Ic n="search" />
                        <input className="input input-sm" placeholder="Titre, @auteur, #tag…" />
                        <span className="suffix"><kbd>Ctrl K</kbd></span>
                    </div>
                    <button className="btn btn-ghost btn-sm btn-icon"><Ic n="bell" /></button>
                    <button className="btn btn-secondary btn-sm">Se connecter</button>
                    <button className="btn btn-primary btn-sm">Créer une histoire</button>
                </div>
            </div>
        </header>
    )
}

// ================================================================== Home

function Home() {
    const [genre, setGenre] = useState('Tous')
    const [view, setView] = useState<'grid' | 'list'>('grid')
    return (
        <>
            <section className="container" style={{ padding: '72px 28px 56px', display: 'grid', gridTemplateColumns: '1.15fr .85fr', gap: 56, alignItems: 'center' }}>
                <div>
                    <span className="badge" style={{ ...tone('var(--c-primary-text)'), marginBottom: 18 }}><Ic n="sparkles" size={12} /> Nouveau : le mode debug du studio</span>
                    <h1 style={{ marginTop: 16 }}>Des histoires où <span className="text-primary">vos choix</span> écrivent la suite.</h1>
                    <p className="muted" style={{ fontSize: 18, marginTop: 18, maxWidth: 520 }}>
                        Lisez des romans interactifs gratuits, ou créez le vôtre avec un studio visuel : pages, choix, variables et conditions, sans une ligne de code.
                    </p>
                    <div style={{ display: 'flex', gap: 10, marginTop: 28 }}>
                        <button className="btn btn-primary btn-lg"><Ic n="book-open" /> Commencer à lire</button>
                        <button className="btn btn-secondary btn-lg"><Ic n="pen-tool" /> Ouvrir le studio</button>
                    </div>
                    <div className="muted" style={{ display: 'flex', gap: 22, marginTop: 28, fontSize: 13 }}>
                        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Ic n="book-open" size={14} /> 240 histoires</span>
                        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Ic n="pen-tool" size={14} /> 85 auteurs</span>
                        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><Ic n="git-branch" size={14} /> 1 900 fins possibles</span>
                    </div>
                </div>
                <div style={{ position: 'relative' }}>
                    <div className="card" style={{ padding: 14, boxShadow: 'var(--shadow-lg)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: 16 }}>
                            <Cover s={STORIES[0]} />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
                                <span className="eyebrow">À la une</span>
                                <h3>{STORIES[0].title}</h3>
                                <p className="muted" style={{ fontSize: 13.5 }}>Le phare de l’île s’est éteint la nuit où votre frère a disparu. Six fins, une seule vérité.</p>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                    <span className="badge">#mystère</span><span className="badge">#bretagne</span><span className="badge">#huis-clos</span>
                                </div>
                                <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                                    <button className="btn btn-primary btn-sm"><Ic n="play" /> Lire</button>
                                    <button className="btn btn-ghost btn-sm btn-icon"><Ic n="bookmark" /></button>
                                </div>
                            </div>
                        </div>
                        <div className="divider" style={{ margin: '14px 0 10px' }} />
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                            <span className="muted">Votre progression</span>
                            <div className="progress" style={{ flex: 1 }}><span style={{ width: '62%' }} /></div>
                            <span style={{ fontWeight: 600 }}>62 %</span>
                        </div>
                    </div>
                    <div className="toast" style={{ position: 'absolute', bottom: -64, left: -40, width: 280 }}>
                        <span className="avatar" style={{ width: 28, height: 28, fontSize: 11 }}>IM</span>
                        <div style={{ fontSize: 13 }}>
                            <strong>Inès</strong> a débloqué la fin <em>« La lumière revient »</em>
                            <div className="muted" style={{ fontSize: 12 }}>il y a 2 min</div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="lab-section" id="accueil" style={{ paddingTop: 56 }}>
                <div className="container">
                    <div className="section-head" style={{ alignItems: 'center' }}>
                        <div>
                            <div className="eyebrow" style={{ marginBottom: 8 }}>Accueil · Catalogue</div>
                            <h2>Histoires à découvrir</h2>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <Sel value="Les plus lues" options={['Les plus lues', 'Récentes', 'Mieux notées']} className="input-sm" />
                            <div className="seg">
                                <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}><Ic n="layout-grid" size={14} /></button>
                                <button aria-pressed={view === 'list'} onClick={() => setView('list')}><Ic n="list" size={14} /></button>
                            </div>
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
                        {['Tous', 'Enquête', 'Horreur', 'Romance', 'Fantasy', 'Science-fiction', 'Gratuit'].map((g) => (
                            <button key={g} className={`chip ${genre === g ? 'is-active' : ''}`} onClick={() => setGenre(g)}>{g}</button>
                        ))}
                    </div>
                    <div className="story-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
                        {STORIES.map((s) => (
                            <article key={s.title} className="story-card">
                                <Cover s={s} />
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
                                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                        <span className="badge">{s.genre}</span>
                                        {s.badge && <span className="badge" style={tone('var(--c-accent)')}>{s.badge}</span>}
                                        {s.premium && <span className="badge" style={tone('var(--c-warning)')}><Ic n="star" size={10} /> Premium</span>}
                                    </div>
                                    <h4 style={{ fontSize: 16 }}>{s.title}</h4>
                                    <span className="muted" style={{ fontSize: 13 }}>par <a className="link">@{s.author.replace(/\s|\./g, '').toLowerCase()}</a></span>
                                    <div className="meta">
                                        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Ic n="eye" size={13} /> {s.reads}</span>
                                        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Ic n="heart" size={13} /> {s.likes}</span>
                                        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Ic n="flag" size={13} /> {s.endings} fins</span>
                                        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Ic n="clock" size={13} /> {s.minutes} min</span>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'center', marginTop: 32 }}>
                        <nav className="pagination">
                            <button><Ic n="chevron-left" size={15} /></button>
                            <button aria-current="page">1</button><button>2</button><button>3</button><button>…</button><button>12</button>
                            <button><Ic n="chevron-right" size={15} /></button>
                        </nav>
                    </div>
                </div>
            </section>
        </>
    )
}

// ================================================================== Reader

function Reader() {
    const [debug, setDebug] = useState(true)
    return (
        <div style={{ display: 'grid', gridTemplateColumns: debug ? '1fr 320px' : '1fr', gap: 20, alignItems: 'start' }}>
            <article className="reader">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: '1px solid var(--c-border)' }}>
                    <button className="btn btn-ghost btn-sm btn-icon"><Ic n="arrow-left" /></button>
                    <div style={{ fontSize: 13 }}>
                        <div style={{ fontWeight: 600 }}>Le Phare de Kerros</div>
                        <div className="muted" style={{ fontSize: 12 }}>Page 7 · Le gardien</div>
                    </div>
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="badge" style={tone('var(--c-accent)')}><Ic n="heart" size={10} /> courage 2</span>
                        <span className="badge" style={tone('var(--c-warning)')}><Ic n="flame" size={10} /> huile 1</span>
                        <button className="btn btn-ghost btn-sm btn-icon" title="Taille du texte"><Ic n="type" /></button>
                        <button className="btn btn-ghost btn-sm btn-icon" title="Marque-page"><Ic n="bookmark" /></button>
                        <label className="choice-row" style={{ fontSize: 12, marginLeft: 6 }}>
                            <Ic n="bug" size={14} /> Debug <input type="checkbox" className="switch" checked={debug} onChange={(e) => setDebug(e.target.checked)} />
                        </label>
                    </div>
                </div>
                <div className="progress" style={{ borderRadius: 0, height: 3 }}><span style={{ width: '58%', borderRadius: 0 }} /></div>
                <div style={{ maxWidth: 660, margin: '0 auto', padding: '44px 28px 36px' }}>
                    <div className="eyebrow" style={{ marginBottom: 10 }}>Chapitre 3</div>
                    <h2 style={{ marginBottom: 22 }}>Le gardien</h2>
                    <div className="reader-text">
                        <p>Le vieil homme se tient au sommet de l’escalier, une lampe éteinte à la main. La pluie fouette les vitres de la lanterne, et chaque éclair découpe son visage en ombres dures.</p>
                        <p>« Vous n’auriez pas dû venir, Maël », murmure-t-il. Il connaît votre nom. Derrière lui, la grande lentille du phare attend, froide, couverte de sel.</p>
                        <p className="muted" style={{ fontStyle: 'italic' }}>Votre lampe tempête vacille. Il vous reste un peu d’huile.</p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 34 }}>
                        <button className="choice"><span className="key">1</span> Lui demander ce qu’il sait de votre frère <Ic n="arrow-right" className="go" /></button>
                        <button className="choice"><span className="key">2</span> Fuir dans la tempête <Ic n="arrow-right" className="go" /></button>
                        <button className="choice is-locked" disabled title="Nécessite : huile ≥ 2">
                            <span className="key"><Ic n="lock" size={12} /></span>
                            <span>Rallumer la lanterne <span className="muted" style={{ fontSize: 13 }}>· nécessite 2 huile</span></span>
                        </button>
                    </div>
                </div>
            </article>

            {debug && (
                <aside className="card" style={{ position: 'sticky', top: 90, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', borderBottom: '1px solid var(--c-border)' }}>
                        <Ic n="bug" className="text-primary" />
                        <strong style={{ fontSize: 14 }}>Mode debug</strong>
                        <span className="badge" style={{ ...tone('var(--c-success)'), marginLeft: 'auto' }}><span className="dot" /> Brouillon</span>
                    </div>
                    <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div>
                            <div className="eyebrow" style={{ marginBottom: 8 }}>Variables</div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {[['courage', '2', 'nombre'], ['huile', '1', 'nombre'], ['lanterne', 'vrai', 'booléen'], ['nom', '"Maël"', 'texte']].map(([k, v, t]) => (
                                    <div key={k} style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8, alignItems: 'center' }}>
                                        <span className="mono" style={{ fontSize: 13 }}>{k} <span className="muted" style={{ fontSize: 11 }}>{t}</span></span>
                                        <input className="input input-sm mono" defaultValue={v} />
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="field">
                            <span className="eyebrow">Aller à la page</span>
                            <Sel value="7 · Le gardien" options={['1 · Prologue', '2 · La tempête', '7 · Le gardien', '8 · La lumière revient']} className="input-sm" />
                        </div>
                        <div>
                            <div className="eyebrow" style={{ marginBottom: 8 }}>Historique</div>
                            <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                                {['Prologue', 'La tempête', 'La porte du phare', 'L’escalier en colimaçon', 'Le gardien'].map((p, i, a) => (
                                    <li key={p} style={{ display: 'flex', gap: 8, alignItems: 'center', color: i === a.length - 1 ? 'var(--c-text)' : 'var(--c-muted)', fontWeight: i === a.length - 1 ? 600 : 400 }}>
                                        <span className="mono" style={{ fontSize: 11, width: 16 }}>{i + 1}</span>{p}
                                    </li>
                                ))}
                            </ol>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button className="btn btn-secondary btn-sm" style={{ flex: 1 }}><Ic n="history" /> Recommencer</button>
                            <button className="btn btn-soft btn-sm" style={{ flex: 1 }}><Ic n="pen-tool" /> Éditer</button>
                        </div>
                    </div>
                </aside>
            )}
        </div>
    )
}

// ================================================================== Settings (page standard)

function SettingsPage() {
    return (
        <div>
            <nav className="breadcrumbs" style={{ marginBottom: 16 }}>
                <a>Accueil</a><Ic n="chevron-right" size={13} /><a>Mon compte</a><Ic n="chevron-right" size={13} /><span aria-current="page">Profil</span>
            </nav>
            <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 32 }}>
                <nav className="subnav" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {[['user', 'Profil', true], ['at-sign', 'Compte', false], ['bell', 'Notifications', false], ['credit-card', 'Abonnement', false], ['shield', 'Confidentialité', false]].map(([i, l, a]) => (
                        <a key={l as string} className={a ? 'is-active' : ''}><Ic n={i as string} size={16} /> {l as string}</a>
                    ))}
                </nav>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 720 }}>
                    <div className="card">
                        <div className="card-pad" style={{ borderBottom: '1px solid var(--c-border)' }}>
                            <h3>Profil public</h3>
                            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Ces informations sont visibles sur vos histoires et vos commentaires.</p>
                        </div>
                        <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                                <span className="avatar avatar-lg">MR</span>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button className="btn btn-secondary btn-sm"><Ic n="upload" /> Changer l’avatar</button>
                                    <button className="btn btn-ghost btn-sm">Retirer</button>
                                </div>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                                <div className="field">
                                    <label className="label">Nom d’utilisateur</label>
                                    <div className="input-group"><span className="addon">@</span><input className="input" defaultValue="maelle.r" /></div>
                                    <span className="hint">taleway.co/@maelle.r</span>
                                </div>
                                <div className="field">
                                    <label className="label">Langue</label>
                                    <Sel value="Français" options={['Français', 'English', 'Español']} />
                                </div>
                            </div>
                            <div className="field">
                                <label className="label" style={{ display: 'flex', justifyContent: 'space-between' }}>Bio <span className="muted" style={{ fontWeight: 400 }}>86 / 280</span></label>
                                <textarea className="textarea" defaultValue="Autrice de récits interactifs bretons. Je préfère les fins ouvertes et les phares abandonnés." />
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <label className="label">Préférences</label>
                                <label className="choice-row"><input type="checkbox" className="check" defaultChecked /> Afficher mes histoires terminées sur mon profil</label>
                                <label className="choice-row"><input type="checkbox" className="check" /> Masquer le contenu sensible (horreur, violence)</label>
                                <label className="choice-row" style={{ justifyContent: 'space-between' }}>Recevoir un e-mail quand un auteur suivi publie <input type="checkbox" className="switch" defaultChecked /></label>
                            </div>
                        </div>
                        <div className="card-pad" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid var(--c-border)', background: 'var(--c-surface-2)', borderRadius: '0 0 var(--r-lg) var(--r-lg)' }}>
                            <button className="btn btn-ghost">Annuler</button>
                            <button className="btn btn-primary"><Ic n="check" /> Enregistrer</button>
                        </div>
                    </div>
                    <div className="card card-pad" style={{ borderColor: 'color-mix(in oklab, var(--c-danger) 45%, var(--c-border))', display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div style={{ flex: 1 }}>
                            <h4 style={{ color: 'var(--c-danger)' }}>Supprimer mon compte</h4>
                            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Vos histoires et marque-pages seront définitivement supprimés.</p>
                        </div>
                        <button className="btn btn-danger"><Ic n="trash-2" /> Supprimer</button>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ================================================================== Auth

function AuthDemo() {
    return (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            <div className="card" style={{ padding: 32, maxWidth: 440, width: '100%', justifySelf: 'center' }}>
                <span className="logo-mark" style={{ marginBottom: 18 }}><Ic n="feather" size={16} /></span>
                <h3 style={{ fontSize: 24 }}>Prêt pour l’aventure ?</h3>
                <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>Connectez-vous ou créez un compte, sans mot de passe.</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 24 }}>
                    <button className="btn btn-secondary btn-block"><Ic n="logos:google-icon" /> Continuer avec Google</button>
                    <button className="btn btn-secondary btn-block"><Ic n="logos:discord-icon" /> Continuer avec Discord</button>
                </div>
                <div className="divider-label" style={{ margin: '20px 0' }}>ou par e-mail</div>
                <div className="field">
                    <label className="label">Adresse e-mail</label>
                    <div className="input-wrap"><Ic n="mail" /><input className="input" placeholder="vous@exemple.fr" defaultValue="maelle@exemple" /></div>
                    <span className="hint is-error" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Ic n="circle-x" size={13} /> Adresse e-mail invalide</span>
                </div>
                <button className="btn btn-primary btn-block" style={{ marginTop: 14 }}>Recevoir mon code <Ic n="arrow-right" /></button>
                <p className="muted" style={{ fontSize: 12, marginTop: 16, textAlign: 'center' }}>En continuant, vous acceptez les <a className="link">CGU</a> et la <a className="link">politique de confidentialité</a>.</p>
            </div>
            <div className="card" style={{ padding: 32, maxWidth: 440, width: '100%', justifySelf: 'center' }}>
                <button className="btn btn-ghost btn-sm" style={{ marginLeft: -10, marginBottom: 14 }}><Ic n="arrow-left" /> Changer d’e-mail</button>
                <h3 style={{ fontSize: 24 }}>Vérifiez vos e-mails</h3>
                <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>Code à 6 chiffres envoyé à <strong style={{ color: 'var(--c-text)' }}>maelle@exemple.fr</strong>.</p>
                <div className="otp" style={{ margin: '24px 0 10px' }}>
                    {['4', '8', '1'].map((d, i) => <input key={i} className="input" defaultValue={d} maxLength={1} />)}
                    <span className="sep">–</span>
                    {['2', '', ''].map((d, i) => <input key={i} className="input" defaultValue={d} maxLength={1} />)}
                </div>
                <span className="hint">Le code expire dans 9:42.</span>
                <button className="btn btn-primary btn-block" style={{ marginTop: 18 }} disabled><Ic n="loader-circle" className="spin" /> Vérification…</button>
                <p className="muted" style={{ fontSize: 13, marginTop: 14, textAlign: 'center' }}>Rien reçu ? <a className="link">Renvoyer le code</a> (dans 42 s)</p>
            </div>
        </div>
    )
}

// ================================================================== Components

function Components() {
    const [seg, setSeg] = useState('Lecture')
    const [tab, setTab] = useState('Histoires')
    return (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            {/* Boutons */}
            <div className="card card-pad" style={{ gridColumn: '1 / -1' }}>
                <div className="eyebrow" style={{ marginBottom: 14 }}>Boutons</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                    <button className="btn btn-primary"><Ic n="plus" /> Primaire</button>
                    <button className="btn btn-secondary">Secondaire</button>
                    <button className="btn btn-soft">Doux</button>
                    <button className="btn btn-ghost">Fantôme</button>
                    <button className="btn btn-accent"><Ic n="sparkles" /> Accent</button>
                    <button className="btn btn-danger"><Ic n="trash-2" /> Danger</button>
                    <button className="btn btn-danger-ghost">Supprimer</button>
                    <button className="btn btn-primary" disabled>Désactivé</button>
                    <button className="btn btn-secondary" disabled><Ic n="loader-circle" className="spin" /> Chargement</button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 14 }}>
                    <button className="btn btn-primary btn-sm">Petit</button>
                    <button className="btn btn-primary">Moyen</button>
                    <button className="btn btn-primary btn-lg">Grand</button>
                    <span className="divider" style={{ width: 1, height: 28 }} />
                    <button className="btn btn-secondary btn-icon"><Ic n="heart" /></button>
                    <button className="btn btn-ghost btn-icon"><Ic n="bookmark" /></button>
                    <button className="btn btn-primary btn-icon"><Ic n="play" /></button>
                    <span className="divider" style={{ width: 1, height: 28 }} />
                    <div className="btn-group">
                        <button className="btn btn-secondary btn-sm"><Ic n="undo-2" /></button>
                        <button className="btn btn-secondary btn-sm"><Ic n="redo-2" /></button>
                        <button className="btn btn-secondary btn-sm"><Ic n="copy" /></button>
                    </div>
                    <div className="seg">
                        {['Lecture', 'Édition', 'Debug'].map((s) => <button key={s} aria-pressed={seg === s} onClick={() => setSeg(s)}>{s}</button>)}
                    </div>
                </div>
            </div>

            {/* Champs */}
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="eyebrow">Champs texte</div>
                <div className="field">
                    <label className="label">Titre de l’histoire</label>
                    <input className="input" placeholder="Ex : Le Phare de Kerros" />
                    <span className="hint">3 à 80 caractères.</span>
                </div>
                <div className="field">
                    <label className="label">Rechercher</label>
                    <div className="input-wrap"><Ic n="search" /><input className="input" defaultValue="#horreur" /><span className="suffix"><button className="btn btn-ghost btn-sm btn-icon"><Ic n="x" /></button></span></div>
                </div>
                <div className="field">
                    <label className="label">Slug</label>
                    <input className="input is-error" defaultValue="le phare" />
                    <span className="hint is-error">Lettres minuscules, chiffres et tirets uniquement.</span>
                </div>
                <div className="field">
                    <label className="label">Désactivé</label>
                    <input className="input" disabled defaultValue="Non modifiable" />
                </div>
                <div className="field">
                    <label className="label">Résumé</label>
                    <textarea className="textarea" placeholder="Quelques lignes pour donner envie…" />
                </div>
            </div>

            {/* Sélecteurs */}
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="eyebrow">Sélecteurs & choix</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="field"><label className="label">Catégorie</label><Sel value="Enquête" options={['Enquête', 'Horreur', 'Romance', 'Fantasy']} /></div>
                    <div className="field"><label className="label">Statut</label><Sel value="Brouillon" options={['Brouillon', 'Publié', 'Archivé']} /></div>
                </div>
                <div className="field">
                    <label className="label">Menu déroulant (custom)</label>
                    <div style={{ position: 'relative' }}>
                        <button className="input" style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left', borderColor: 'var(--c-focus)', boxShadow: '0 0 0 3px var(--c-ring)' }}>
                            <Ic n="file-text" /> Le gardien <span className="muted mono" style={{ fontSize: 12 }}>#7</span> <Ic n="chevron-down" className="muted" size={15} />
                        </button>
                        <div className="menu" style={{ marginTop: 6 }}>
                            <div className="input-wrap" style={{ marginBottom: 6 }}><Ic n="search" /><input className="input input-sm" placeholder="Filtrer les pages…" /></div>
                            <button className="menu-item"><Ic n="play" /> Prologue <span className="kbd-right muted mono" style={{ fontSize: 12 }}>#1</span></button>
                            <button className="menu-item is-hover"><Ic n="file-text" /> La tempête <span className="kbd-right muted mono" style={{ fontSize: 12 }}>#2</span></button>
                            <button className="menu-item" style={{ color: 'var(--c-primary-text)', fontWeight: 600 }}><Ic n="check" /> Le gardien <span className="kbd-right muted mono" style={{ fontSize: 12 }}>#7</span></button>
                            <div className="menu-sep" />
                            <button className="menu-item"><Ic n="plus" /> Créer une page…</button>
                        </div>
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <label className="choice-row"><input type="checkbox" className="check" defaultChecked /> Visible</label>
                        <label className="choice-row"><input type="checkbox" className="check" /> Contenu sensible</label>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <label className="choice-row"><input type="radio" name="vis" className="radio" defaultChecked /> Public</label>
                        <label className="choice-row"><input type="radio" name="vis" className="radio" /> Non répertorié</label>
                    </div>
                </div>
                <label className="choice-row" style={{ justifyContent: 'space-between' }}>Sauvegarde automatique <input type="checkbox" className="switch" defaultChecked /></label>
                <div className="field"><label className="label">Taille du texte</label><input type="range" className="range" defaultValue={60} /></div>
            </div>

            {/* Feedback */}
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="eyebrow">Feedback</div>
                <div className="alert" style={tone('var(--c-success)')}><Ic n="circle-check" className="ico" /><div><strong>Histoire publiée</strong>Elle est maintenant visible dans le catalogue.</div></div>
                <div className="alert" style={tone('var(--c-warning)')}><Ic n="triangle-alert" className="ico" /><div><strong>2 pages sans issue</strong>Le lecteur restera bloqué sur « La cave ».</div></div>
                <div className="alert" style={tone('var(--c-danger)')}><Ic n="circle-x" className="ico" /><div><strong>Échec de l’enregistrement</strong>Vérifiez votre connexion puis réessayez.</div></div>
                <div className="alert" style={tone('var(--c-info)')}><Ic n="info" className="ico" /><div>Astuce : <kbd>Ctrl</kbd> + <kbd>S</kbd> pour sauvegarder.</div></div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <span className="badge">Neutre</span>
                    <span className="badge" style={tone('var(--c-primary-text)')}>Primaire</span>
                    <span className="badge" style={tone('var(--c-success)')}><span className="dot" /> Publié</span>
                    <span className="badge" style={tone('var(--c-warning)')}>Brouillon</span>
                    <span className="badge" style={tone('var(--c-danger)')}>Signalé</span>
                    <span className="badge badge-outline" style={tone('var(--c-accent)')}>#mystère</span>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div className="progress" style={{ flex: 1 }}><span style={{ width: '35%' }} /></div>
                    <span className="muted" style={{ fontSize: 13 }}>35 %</span>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                    <div className="skeleton" style={{ width: 44, height: 44, borderRadius: '50%' }} />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div className="skeleton" style={{ height: 12, width: '70%' }} />
                        <div className="skeleton" style={{ height: 12, width: '45%' }} />
                    </div>
                </div>
            </div>

            {/* Navigation & overlays */}
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="eyebrow">Navigation & overlays</div>
                <div className="tabs">
                    {[['Histoires', 12], ['Brouillons', 3], ['Favoris', 28]].map(([t, c]) => (
                        <button key={t} role="tab" className="tab" aria-selected={tab === t} onClick={() => setTab(t as string)}>{t} <span className="count">{c}</span></button>
                    ))}
                </div>
                <nav className="breadcrumbs"><a>Studio</a><Ic n="chevron-right" size={13} /><a>Le Phare de Kerros</a><Ic n="chevron-right" size={13} /><span aria-current="page">Réglages</span></nav>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="tooltip">Ajouter une page <kbd>P</kbd></span>
                    <div className="toast" style={{ width: 'auto', flex: 1, minWidth: 240 }}>
                        <Ic n="circle-check" className="ico" />
                        <div style={{ fontSize: 13, flex: 1 }}><strong>Enregistré</strong><div className="muted">Toutes les modifications sont sauvegardées.</div></div>
                        <button className="btn btn-ghost btn-sm btn-icon"><Ic n="x" /></button>
                    </div>
                </div>
                <div className="modal-stage">
                    <div className="modal">
                        <div style={{ padding: '18px 20px 0', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                            <span className="node-icon" style={{ ['--kc' as string]: 'var(--c-danger)', width: 36, height: 36 }}><Ic n="trash-2" /></span>
                            <div style={{ flex: 1 }}>
                                <h4>Supprimer « La cave inondée » ?</h4>
                                <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>3 choix pointent vers cette page. Ils seront aussi supprimés.</p>
                            </div>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: 16 }}>
                            <button className="btn btn-ghost btn-sm">Annuler</button>
                            <button className="btn btn-danger btn-sm">Supprimer</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

// ================================================================== Tokens

function Tokens({ theme }: { theme: LabTheme }) {
    const c = theme.colors
    const sw: [string, string][] = [
        ['Fond', c.bg], ['Surface', c.surface], ['Surface 2', c.surface2], ['Bordure', c.border], ['Texte', c.text], ['Texte secondaire', c.muted],
        ['Primaire', c.primary], ['Accent', c.accent], ['Succès', c.success], ['Alerte', c.warning], ['Danger', c.danger], ['Info', c.info],
        ['Nœud début', c.kStart], ['Nœud page', c.kPage], ['Nœud fin', c.kEnd], ['Canvas', c.canvas],
    ]
    const fontName = (v: string) => v.replace('var(--font-', '').replace(')', '').replace(/-/g, ' ')
    return (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div className="card card-pad">
                <div className="eyebrow" style={{ marginBottom: 14 }}>Palette</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                    {sw.map(([n, v]) => (
                        <div key={n}>
                            <div className="swatch" style={{ background: v }} />
                            <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>{n}</div>
                            <div className="mono muted" style={{ fontSize: 11.5 }}>{v}</div>
                        </div>
                    ))}
                </div>
            </div>
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="eyebrow">Typographie</div>
                <div className="display" style={{ fontSize: 40 }}>Display Aa</div>
                <h2>Titre H2 — Le Phare</h2>
                <h3>Titre H3 — Chapitre trois</h3>
                <p>Texte d’interface : boutons, formulaires, menus. Lisible à 14–15 px.</p>
                <p className="muted" style={{ fontSize: 13 }}>Texte secondaire, légendes et métadonnées.</p>
                <p className="reading" style={{ fontSize: 18, lineHeight: 1.7 }}>Texte de lecture : « Le vieil homme se tient au sommet de l’escalier, une lampe éteinte à la main. »</p>
                <p className="mono" style={{ fontSize: 13 }}>courage += 1 · huile ≥ 2</p>
                <div className="divider" />
                <div className="muted" style={{ fontSize: 12.5, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 14px' }}>
                    <span>Titres</span><strong style={{ color: 'var(--c-text)', textTransform: 'capitalize' }}>{fontName(theme.fonts.display)}</strong>
                    <span>Interface</span><strong style={{ color: 'var(--c-text)', textTransform: 'capitalize' }}>{fontName(theme.fonts.ui)}</strong>
                    <span>Lecture</span><strong style={{ color: 'var(--c-text)', textTransform: 'capitalize' }}>{fontName(theme.fonts.reading)}</strong>
                    <span>Code</span><strong style={{ color: 'var(--c-text)', textTransform: 'capitalize' }}>{fontName(theme.fonts.mono)}</strong>
                </div>
            </div>
            <div className="card card-pad" style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16 }}>
                {[['Petit', 'var(--r-sm)', 'var(--shadow-sm)'], ['Moyen', 'var(--r-md)', 'var(--shadow-md)'], ['Grand', 'var(--r-lg)', 'var(--shadow-lg)'], ['Bouton', 'var(--r-btn)', 'var(--btn-shadow)'], ['Nœud', 'var(--r-node)', 'var(--shadow-sm)']].map(([n, r, s]) => (
                    <div key={n} style={{ textAlign: 'center' }}>
                        <div style={{ height: 70, borderRadius: r, boxShadow: s, background: 'var(--c-surface)', border: 'var(--bw) solid var(--c-border-strong)' }} />
                        <div style={{ fontSize: 12.5, marginTop: 8 }}>{n}</div>
                    </div>
                ))}
            </div>
        </div>
    )
}

// ================================================================== Footer

function SiteFooter() {
    return (
        <footer className="site-footer">
            <div className="container" style={{ padding: '48px 28px 28px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 1fr 1fr', gap: 32 }}>
                    <div>
                        <span className="logo"><span className="logo-mark"><Ic n="feather" size={16} /></span>Taleway</span>
                        <p className="muted" style={{ fontSize: 14, marginTop: 12, maxWidth: 300 }}>Romans interactifs à lire et à écrire. Chaque choix compte.</p>
                        <div style={{ display: 'flex', gap: 6, marginTop: 16 }}>
                            <button className="btn btn-ghost btn-sm btn-icon"><Ic n="logos:discord-icon" /></button>
                            <button className="btn btn-ghost btn-sm btn-icon"><Ic n="message-circle" /></button>
                            <button className="btn btn-ghost btn-sm btn-icon"><Ic n="globe" /></button>
                        </div>
                    </div>
                    {[
                        ['Lire', ['Explorer', 'Nouveautés', 'Les plus lues', 'Ma bibliothèque']],
                        ['Créer', ['Ouvrir le studio', 'Guide de l’auteur', 'Importer (Twine, Ink)', 'Tarifs']],
                        ['Taleway', ['À propos', 'Mentions légales', 'Confidentialité', 'CGU']],
                    ].map(([t, links]) => (
                        <div key={t as string}>
                            <div className="eyebrow" style={{ marginBottom: 12 }}>{t as string}</div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {(links as string[]).map((l) => <a key={l} className="footer-link">{l}</a>)}
                            </div>
                        </div>
                    ))}
                </div>
                <div className="divider" style={{ margin: '32px 0 18px' }} />
                <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                    <span>© 2026 Taleway</span>
                    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><Ic n="globe" size={14} /> Français</span>
                </div>
            </div>
        </footer>
    )
}
