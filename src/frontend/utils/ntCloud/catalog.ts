// NT Cloud: sends the names of this computer's macros (actions), templates and overlays to the cloud,
// so AI agents can choose them when no computer is on (see cloud/src/agent.ts).

import type { Unsubscriber } from "svelte/store"
import { get } from "svelte/store"
import { actions, overlays, templates } from "../../stores"

export interface CatalogEntry {
    id: string
    name: string
    tags?: string[]
}

export interface Catalog {
    actions: CatalogEntry[]
    templates: CatalogEntry[]
    overlays: CatalogEntry[]
}

function entries(map: Record<string, any> | undefined, withTags = false): CatalogEntry[] {
    return Object.entries(map || {})
        .filter(([id, value]) => id && value && typeof value.name === "string" && value.name.trim())
        .map(([id, value]) => {
            const entry: CatalogEntry = { id, name: value.name.trim() }
            if (withTags && Array.isArray(value.tags) && value.tags.length) entry.tags = value.tags.map(String)
            return entry
        })
        .sort((a, b) => a.name.localeCompare(b.name))
}

export function buildCatalog(data: { actions?: Record<string, any>; templates?: Record<string, any>; overlays?: Record<string, any> }): Catalog {
    return { actions: entries(data.actions, true), templates: entries(data.templates), overlays: entries(data.overlays) }
}

let timer: ReturnType<typeof setTimeout> | null = null
let lastSent = ""

/** sends the catalog when it changes; `send` returns false if it could not be sent */
export function watchCatalog(send: (catalog: Catalog) => Promise<boolean>): Unsubscriber {
    const schedule = () => {
        if (timer) clearTimeout(timer)
        timer = setTimeout(async () => {
            timer = null
            const catalog = buildCatalog({ actions: get(actions), templates: get(templates), overlays: get(overlays) })
            const text = JSON.stringify(catalog)
            if (text === lastSent) return
            if (await send(catalog)) lastSent = text
        }, 3000)
    }
    const unsubscribers = [actions, templates, overlays].map((store) => store.subscribe(schedule))
    return () => {
        unsubscribers.forEach((u) => u())
        if (timer) clearTimeout(timer)
        timer = null
    }
}
