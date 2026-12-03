'use client'

import { useState, type ReactNode } from "react"
import { Breadcrumbs, Pagination, Tabs } from "@/components/ui/Navigation"
import { Button, ButtonGroup } from "@/components/ui/Button"
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/Card"
import { Checkbox, Chip, Radio, Segmented, Switch } from "@/components/ui/Choice"
import { Divider } from "@/components/ui/Divider"
import { Alert, Avatar, Badge, Kbd, Progress, Skeleton } from "@/components/ui/Feedback"
import { Field } from "@/components/ui/Field"
import { Input, Select, Textarea } from "@/components/ui/Input"
import { Modal } from "@/components/ui/Modal"
import { OtpInput } from "@/components/ui/OtpInput"
import { Menu, MenuItem, MenuSeparator, Tooltip } from "@/components/ui/Overlay"
import { useToast } from "@/components/ui/Toast"

function Section({ title, children, wide = false }: { title: string, children: ReactNode, wide?: boolean }) {
    return (
        <Card padded className={wide ? 'md:col-span-2' : undefined}>
            <div className="mb-4 text-[11.5px] font-semibold tracking-[.09em] text-muted uppercase">{title}</div>
            <div className="flex flex-col gap-4">{children}</div>
        </Card>
    )
}

const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-2.5">{children}</div>

function Showcase() {
    const toast = useToast()
    const [mode, setMode] = useState<'read' | 'edit' | 'debug'>('read')
    const [tab, setTab] = useState<'stories' | 'drafts' | 'favorites'>('stories')
    const [page, setPage] = useState(4)
    const [code, setCode] = useState('481')
    const [blurb, setBlurb] = useState('Un phare, une tempête, un gardien qui ment.')
    const [modal, setModal] = useState(false)
    const [chips, setChips] = useState(['#enquête'])

    return (
        <div className="mx-auto flex max-w-310 flex-col gap-8 px-7 py-12">
            <div>
                <Breadcrumbs items={[{ label: 'Lab', href: '/lab' }, { label: 'Composants UI' }]} />
                <h1 className="mt-3 text-[clamp(2rem,4vw,3.1rem)]">Composants UI</h1>
                <p className="mt-2 text-muted">
                    Composants réels de <code className="font-mono text-small">src/components/ui</code> — spécification : <code className="font-mono text-small">docs/DESIGN.md</code>.
                </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
                <Section title="Boutons" wide>
                    <Row>
                        <Button icon="plus">Primaire</Button>
                        <Button variant="secondary">Secondaire</Button>
                        <Button variant="soft">Doux</Button>
                        <Button variant="ghost">Fantôme</Button>
                        <Button variant="accent" icon="sparkles">Accent</Button>
                        <Button variant="danger" icon="trash-2">Danger</Button>
                        <Button variant="danger-ghost">Supprimer</Button>
                        <Button disabled>Désactivé</Button>
                        <Button variant="secondary" loading>Chargement</Button>
                    </Row>
                    <Row>
                        <Button size="sm">Petit</Button>
                        <Button>Moyen</Button>
                        <Button size="lg" iconRight="arrow-right">Grand</Button>
                        <Divider vertical className="h-7 self-center" />
                        <Button variant="secondary" icon="heart" aria-label="J'aime" />
                        <Button variant="ghost" icon="bookmark" aria-label="Marque-page" />
                        <Button icon="play" aria-label="Lire" />
                        <Divider vertical className="h-7 self-center" />
                        <ButtonGroup label="Historique">
                            <Button variant="secondary" size="sm" icon="undo-2" aria-label="Annuler" />
                            <Button variant="secondary" size="sm" icon="redo-2" aria-label="Rétablir" />
                            <Button variant="secondary" size="sm" icon="copy" aria-label="Dupliquer" />
                        </ButtonGroup>
                        <Segmented
                            label="Mode"
                            options={[{ value: 'read', label: 'Lecture' }, { value: 'edit', label: 'Édition' }, { value: 'debug', label: 'Debug' }]}
                            value={mode}
                            onChange={setMode}
                        />
                        <Button variant="secondary" href="/lab/taleway" iconRight="external-link">Lien (href)</Button>
                    </Row>
                </Section>

                <Section title="Champs texte">
                    <Field label="Titre de l’histoire" hint="3 à 80 caractères.">
                        <Input placeholder="Ex : Le Phare de Kerros" />
                    </Field>
                    <Field label="Rechercher">
                        <Input icon="search" placeholder="Titre, @auteur, #tag…" suffix={<Kbd>Ctrl K</Kbd>} />
                    </Field>
                    <Field label="Pseudo">
                        <Input addon="@" defaultValue="maelle" />
                    </Field>
                    <Field label="Slug" error="Lettres minuscules, chiffres et tirets uniquement.">
                        <Input defaultValue="le phare" />
                    </Field>
                    <Field label="Désactivé">
                        <Input disabled defaultValue="Non modifiable" />
                    </Field>
                    <Field label="Résumé" counter={`${blurb.length} / 280`}>
                        <Textarea value={blurb} maxLength={280} onChange={(e) => setBlurb(e.target.value)} />
                    </Field>
                </Section>

                <Section title="Sélecteurs & choix">
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Catégorie">
                            <Select defaultValue="Enquête">{['Enquête', 'Horreur', 'Romance', 'Fantasy'].map((o) => <option key={o}>{o}</option>)}</Select>
                        </Field>
                        <Field label="Statut">
                            <Select defaultValue="Brouillon">{['Brouillon', 'Publié', 'Archivé'].map((o) => <option key={o}>{o}</option>)}</Select>
                        </Field>
                    </div>
                    <Field label="Code de vérification" hint="Le code expire dans 9:42.">
                        <OtpInput value={code} onChange={setCode} onComplete={(c) => toast({ title: 'Code complet', description: c })} />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-2.5">
                            <Checkbox defaultChecked>Visible</Checkbox>
                            <Checkbox>Contenu sensible</Checkbox>
                            <Checkbox disabled>Désactivé</Checkbox>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            <Radio name="visibility" defaultChecked>Public</Radio>
                            <Radio name="visibility">Non répertorié</Radio>
                        </div>
                    </div>
                    <Switch defaultChecked className="justify-between">Sauvegarde automatique</Switch>
                    <Row>
                        {['#enquête', '#horreur', '#romance', '#fantasy'].map((c) => (
                            <Chip
                                key={c}
                                active={chips.includes(c)}
                                onClick={() => setChips((list) => list.includes(c) ? list.filter((x) => x !== c) : [...list, c])}
                            >
                                {c}
                            </Chip>
                        ))}
                    </Row>
                </Section>

                <Section title="Feedback">
                    <Alert tone="success" title="Histoire publiée">Elle est maintenant visible dans le catalogue.</Alert>
                    <Alert tone="warning" title="2 pages sans issue">Le lecteur restera bloqué sur « La cave ».</Alert>
                    <Alert tone="danger" title="Échec de l’enregistrement">Vérifiez votre connexion puis réessayez.</Alert>
                    <Alert tone="info">Astuce : <Kbd>Ctrl</Kbd> + <Kbd>S</Kbd> pour sauvegarder.</Alert>
                    <Row>
                        <Badge>Neutre</Badge>
                        <Badge tone="primary">Primaire</Badge>
                        <Badge tone="success" dot>Publié</Badge>
                        <Badge tone="warning">Brouillon</Badge>
                        <Badge tone="danger">Signalé</Badge>
                        <Badge tone="accent" outline>#mystère</Badge>
                    </Row>
                    <div className="flex items-center gap-3">
                        <Progress value={35} label="Progression" className="flex-1" />
                        <span className="text-small text-muted">35 %</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <Skeleton radius="full" className="size-11" />
                        <div className="flex flex-1 flex-col gap-1.5">
                            <Skeleton className="h-3 w-[70%]" />
                            <Skeleton className="h-3 w-[45%]" />
                        </div>
                    </div>
                    <Row>
                        <Avatar name="Maëlle R." size="sm" />
                        <Avatar name="Joss Ferrand" />
                        <Avatar name="Inès Morel" size="lg" />
                        <Button
                            variant="secondary"
                            size="sm"
                            className="ml-auto"
                            onClick={() => toast({ title: 'Enregistré', description: 'Toutes les modifications sont sauvegardées.' })}
                        >
                            Afficher un toast
                        </Button>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => toast({ tone: 'danger', title: 'Erreur', description: 'Impossible de joindre le serveur.' })}
                        >
                            Toast d’erreur
                        </Button>
                    </Row>
                </Section>

                <Section title="Navigation & overlays">
                    <Tabs
                        label="Mes contenus"
                        items={[
                            { value: 'stories', label: 'Histoires', count: 12 },
                            { value: 'drafts', label: 'Brouillons', count: 3 },
                            { value: 'favorites', label: 'Favoris', count: 28 },
                        ]}
                        value={tab}
                        onChange={setTab}
                    />
                    <Breadcrumbs items={[{ label: 'Studio', href: '/studio' }, { label: 'Le Phare de Kerros', href: '/studio' }, { label: 'Réglages' }]} />
                    <Pagination page={page} pageCount={12} onChange={setPage} />
                    <Row>
                        <Tooltip content="Ajouter une page" shortcut="P">
                            <Button variant="secondary" icon="file-text" aria-label="Ajouter une page" />
                        </Tooltip>
                        <Tooltip content="Rechercher" shortcut="Ctrl K" side="right">
                            <Button variant="secondary" icon="search" aria-label="Rechercher" />
                        </Tooltip>
                        <Button variant="danger-ghost" icon="trash-2" className="ml-auto" onClick={() => setModal(true)}>Ouvrir la modale</Button>
                    </Row>
                    <Menu label="Pages" className="max-w-70">
                        <MenuItem icon="play" meta="#1">Prologue</MenuItem>
                        <MenuItem icon="file-text" meta="#2">La tempête</MenuItem>
                        <MenuItem selected meta="#7">Le gardien</MenuItem>
                        <MenuSeparator />
                        <MenuItem icon="plus">Créer une page…</MenuItem>
                        <MenuItem icon="trash-2" danger>Supprimer</MenuItem>
                    </Menu>
                </Section>

                <Card className="md:col-span-2">
                    <CardHeader title="Profil public" description="Ces informations sont visibles sur votre page d’auteur." />
                    <CardBody>
                        <Field label="Bio" counter="0 / 160"><Textarea placeholder="Quelques mots sur vous…" /></Field>
                    </CardBody>
                    <CardFooter>
                        <Button variant="ghost">Annuler</Button>
                        <Button>Enregistrer</Button>
                    </CardFooter>
                </Card>

                <Card danger padded className="md:col-span-2">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h3 className="text-[19px]">Supprimer le compte</h3>
                            <p className="mt-1 text-sm text-muted">Action définitive : vos histoires et marque-pages seront supprimés.</p>
                        </div>
                        <Button variant="danger" onClick={() => setModal(true)}>Supprimer</Button>
                    </div>
                </Card>
            </div>

            <Modal
                open={modal}
                onClose={() => setModal(false)}
                icon="trash-2"
                tone="danger"
                title="Supprimer « La cave inondée » ?"
                description="3 choix pointent vers cette page. Ils seront aussi supprimés."
                actions={(
                    <>
                        <Button variant="ghost" size="sm" onClick={() => setModal(false)}>Annuler</Button>
                        <Button variant="danger" size="sm" onClick={() => { setModal(false); toast({ title: 'Page supprimée' }) }}>Supprimer</Button>
                    </>
                )}
            />
        </div>
    )
}

export default function UiShowcase() {
    return (
        <div className="min-h-full bg-background text-foreground">
            <Showcase />
        </div>
    )
}
