'use client'

import { useEffect, useRef, useState, type FormEvent, type Ref } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/Input"
import { Kbd } from "@/components/ui/Feedback"
import { searchHref } from "@/lib/search-query"

/**
 * Formulaire de recherche : Entrée → catalogue filtré (/?q=…).
 * Syntaxe (src/lib/search-query.ts) : "@auteur", ":catégorie", le reste = titre.
 * Utilisé dans la barre (HeaderSearch, avec raccourci) et dans le menu mobile (sans raccourci).
 */
export function SearchForm(
    { className, shortcut, onSearch, inputRef }:
    {
        className?: string
        /** Affiche le rappel « Ctrl K » (le raccourci lui-même est géré par HeaderSearch) */
        shortcut?: boolean
        /** Appelé après la navigation (ex : fermer le menu mobile) */
        onSearch?: () => void
        inputRef?: Ref<HTMLInputElement>
    }
) {
    const router = useRouter()
    const [query, setQuery] = useState('')

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        router.push(searchHref(query))
        event.currentTarget.querySelector('input')?.blur()
        onSearch?.()
    }

    return (
        <form role="search" onSubmit={submit} className={className}>
            <Input
                ref={inputRef}
                type="text"
                enterKeyHint="search"
                controlSize="sm"
                icon="search"
                aria-label="Rechercher une histoire"
                placeholder="Titre, @auteur, :catégorie…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') e.currentTarget.blur() }}
                suffix={shortcut ? <Kbd>Ctrl K</Kbd> : undefined}
            />
        </form>
    )
}

/** Recherche de la barre (≥ 1024 px) : Ctrl/⌘ K place le curseur dans le champ. */
export function HeaderSearch() {
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        // Champ visible seulement ≥ 1024 px (cf. `lg:block`) : en dessous, le raccourci navigateur est laissé intact
        const desktop = window.matchMedia('(min-width: 1024px)')
        const onKeyDown = (event: KeyboardEvent) => {
            if (desktop.matches && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault()
                inputRef.current?.focus()
                inputRef.current?.select()
            }
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [])

    return <SearchForm shortcut inputRef={inputRef} className="hidden w-65 lg:block" />
}
