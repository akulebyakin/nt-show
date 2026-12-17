// NT Cloud: the list of latest changes ("who changed what"), shown on the NT Cloud page

import type { DocKind, DocMeta, Op } from "./ops"

export type FeedAction = "created" | "deleted" | "renamed" | "slide" | "slides" | "layout" | "changed"

export interface FeedEntry {
    by: string
    at: number
    kind: DocKind
    /** id and name of the song, playlist or folder */
    id: string
    name: string
    action: FeedAction
    /** number of the slide, when one slide was changed */
    slide?: number
}

const MAX_ENTRIES = 50
/** several edits of the same thing in a row are one entry */
const MERGE_TIME = 10 * 60 * 1000

/** values that change by themselves with every edit */
const AUTOMATIC = ["timestamps", "modified", "created", "used"]

/** What a set of changes means to a person, or null if nothing they would notice changed. `slideIds` is the order of slides in the song. */
export function describeOps(kind: DocKind, ops: Op[], slideIds: string[] = []): Pick<FeedEntry, "action" | "slide"> | null {
    const changes = ops.filter((op) => !AUTOMATIC.includes(op.p[0]))
    if (!changes.length) return null
    // a file of the song was sent to the cloud after the song itself: not an edit
    if (changes.every((op) => op.p[0] === "media" && JSON.stringify(op.v)?.includes("ntcloud://"))) return null
    if (changes.some((op) => op.p[0] === "name")) return { action: "renamed" }
    if (kind !== "show") return { action: "changed" }

    const slideOps = changes.filter((op) => op.p[0] === "slides")
    if (slideOps.length) {
        const ids = new Set(slideOps.map((op) => op.p[1]))
        const index = ids.size === 1 && slideOps[0].v !== undefined ? slideIds.indexOf(slideOps[0].p[1]) : -1
        return index < 0 ? { action: "slides" } : { action: "slide", slide: index + 1 }
    }
    if (changes.some((op) => op.p[0] === "layouts")) return { action: "layout" }
    return { action: "changed" }
}

export function addEntry(feed: FeedEntry[], entry: FeedEntry): FeedEntry[] {
    const isSame = (a: FeedEntry) => a.by === entry.by && a.kind === entry.kind && a.id === entry.id && a.action === entry.action && a.slide === entry.slide && entry.at - a.at < MERGE_TIME
    return [entry, ...feed.filter((a) => !isSame(a))].sort((a, b) => b.at - a.at).slice(0, MAX_ENTRIES)
}

/** Adds what others changed while this device was not connected. The server only tells who changed a document last, and when. */
export function addMissed(feed: FeedEntry[], docs: DocMeta[]): FeedEntry[] {
    const latest = new Map<string, number>()
    feed.forEach((a) => latest.set(a.kind + a.id, Math.max(a.at, latest.get(a.kind + a.id) || 0)))

    const missed = docs
        // the clocks of this device and the server may differ a little
        .filter((doc) => doc.updatedBy && doc.name && doc.updatedAt > (latest.get(doc.kind + doc.id) || 0) + 60000)
        .map((doc): FeedEntry => ({
            by: doc.updatedBy!,
            at: doc.updatedAt,
            kind: doc.kind,
            id: doc.id,
            name: doc.name!,
            action: doc.deleted ? "deleted" : doc.version === 1 ? "created" : "changed"
        }))

    return [...feed, ...missed].sort((a, b) => b.at - a.at).slice(0, MAX_ENTRIES)
}
