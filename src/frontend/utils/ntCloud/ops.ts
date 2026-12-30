// NT Cloud: document diff/patch helpers shared by the app and the Cloudflare Worker.
// Keep this file free of imports so it can be bundled into the Worker as is.

export type DocKind = "show" | "project" | "folder"
export const DOC_KINDS: DocKind[] = ["show", "project", "folder"]

/** One change: `p` is the path, `v` the new value. A missing `v` deletes the path. */
export interface Op {
    p: string[]
    v?: unknown
}

/**
 * Keys that are maps of independent entries. Each entry is synced on its own,
 * so two people editing different slides of the same song never overwrite each other.
 */
export const MAP_KEYS: Record<DocKind, string[]> = {
    show: ["slides", "layouts", "media", "timestamps"],
    project: [],
    folder: []
}

/** Per-device values that are never synced. */
const IGNORED: Record<DocKind, { top: string[]; nested: Record<string, string[]> }> = {
    show: { top: ["id"], nested: { timestamps: ["used"] } },
    project: { top: ["id", "used"], nested: {} },
    folder: { top: ["id"], nested: {} }
}

/**
 * Standard slide groups. Each device writes their name in its interface language and their
 * colour from its own settings into every song it shows (createGroups in helpers/show.ts).
 * In the cloud they are stored in English and without a colour, so two devices with different
 * languages or colours don't keep changing the same song back and forth.
 */
export const DEFAULT_GROUP_NAMES: Record<string, string> = {
    break: "Break",
    bridge: "Bridge",
    chorus: "Chorus",
    intro: "Intro",
    outro: "Outro",
    pre_chorus: "Pre-Chorus",
    tag: "Tag",
    verse: "Verse"
}

export function isDocKind(kind: unknown): kind is DocKind {
    return typeof kind === "string" && (DOC_KINDS as string[]).includes(kind)
}

export function docKey(kind: DocKind, id: string) {
    return kind + ":" + id
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value)
}

/** JSON.stringify with sorted object keys, so the same data always gives the same text. */
export function stableStringify(value: unknown): string {
    if (value === undefined) return "null"
    if (value === null || typeof value !== "object") return JSON.stringify(value)
    if (Array.isArray(value)) return "[" + value.map((v) => (v === undefined ? "null" : stableStringify(v))).join(",") + "]"
    const keys = Object.keys(value as object)
        .filter((k) => (value as any)[k] !== undefined)
        .sort()
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify((value as any)[k])).join(",") + "}"
}

/** Fast non-cryptographic 53-bit hash (cyrb53), returned as hex. */
export function hashString(str: string, seed = 0): string {
    let h1 = 0xdeadbeef ^ seed
    let h2 = 0x41c6ce57 ^ seed
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i)
        h1 = Math.imul(h1 ^ ch, 2654435761)
        h2 = Math.imul(h2 ^ ch, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/** A deep copy of the document without the values that are never synced. */
export function normalizeDoc(kind: DocKind, doc: unknown): Record<string, unknown> {
    if (!isPlainObject(doc)) return {}
    const copy = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>
    const ignored = IGNORED[kind]
    ignored.top.forEach((key) => delete copy[key])
    Object.entries(ignored.nested).forEach(([key, subKeys]) => {
        const value = copy[key]
        if (isPlainObject(value)) subKeys.forEach((sub) => delete value[sub])
    })
    if (kind === "show" && isPlainObject(copy.slides)) {
        // slide ids are runtime references, the map key is the real id
        Object.values(copy.slides).forEach((slide) => {
            if (!isPlainObject(slide)) return
            delete slide.id
            // standard groups: the same name and no colour on every device
            const globalGroup = slide.globalGroup
            if (typeof globalGroup === "string" && Object.prototype.hasOwnProperty.call(DEFAULT_GROUP_NAMES, globalGroup) && slide.group !== null) {
                slide.group = DEFAULT_GROUP_NAMES[globalGroup]
                delete slide.color
            }
        })
    }
    return copy
}

export function docHash(kind: DocKind, doc: unknown): string {
    return hashString(stableStringify(normalizeDoc(kind, doc)))
}

/** Changes that turn `before` into `after`. Both are normalized first. */
export function diffDoc(kind: DocKind, before: unknown, after: unknown): Op[] {
    const a = normalizeDoc(kind, before)
    const b = normalizeDoc(kind, after)
    const mapKeys = MAP_KEYS[kind]
    const ops: Op[] = []

    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    keys.forEach((key) => {
        const av = a[key]
        const bv = b[key]
        if (bv === undefined) {
            if (av !== undefined) ops.push({ p: [key] })
            return
        }

        if (mapKeys.includes(key) && isPlainObject(av) && isPlainObject(bv)) {
            const subKeys = new Set([...Object.keys(av), ...Object.keys(bv)])
            subKeys.forEach((sub) => {
                const as = av[sub]
                const bs = bv[sub]
                if (bs === undefined) {
                    if (as !== undefined) ops.push({ p: [key, sub] })
                } else if (as === undefined || stableStringify(as) !== stableStringify(bs)) {
                    ops.push({ p: [key, sub], v: bs })
                }
            })
            return
        }

        if (av === undefined || stableStringify(av) !== stableStringify(bv)) ops.push({ p: [key], v: bv })
    })

    return ops
}

/** Applies changes in place and returns the same object. Paths are one or two keys deep. */
export function applyOps<T extends Record<string, any>>(doc: T, ops: Op[]): T {
    ops.forEach((op) => {
        if (!Array.isArray(op?.p) || !op.p.length || op.p.length > 2) return
        const [key, sub] = op.p
        if (key === "__proto__" || sub === "__proto__" || key === "constructor" || sub === "constructor") return
        const hasValue = Object.prototype.hasOwnProperty.call(op, "v") && op.v !== undefined

        if (op.p.length === 1) {
            if (hasValue) (doc as any)[key] = clone(op.v)
            else delete (doc as any)[key]
            return
        }

        if (!isPlainObject(doc[key])) {
            if (!hasValue) return
            ;(doc as any)[key] = {}
        }
        if (hasValue) doc[key][sub] = clone(op.v)
        else delete doc[key][sub]
    })
    return doc
}

export function pathId(p: string[]) {
    return p.join("/")
}

function clone<V>(value: V): V {
    if (value === null || typeof value !== "object") return value
    return JSON.parse(JSON.stringify(value))
}

// MESSAGES (WebSocket, JSON)

export interface DocMeta {
    kind: DocKind
    id: string
    version: number
    hash: string
    name?: string
    deleted?: boolean
    updatedAt: number
    updatedBy?: string
}

export interface PresenceUser {
    sessionId: string
    memberId: string
    name: string
    deviceName?: string
    color?: string
    role?: string
    activeShow?: string
    activePage?: string
    /** index of the slide that is open in the editor */
    activeSlide?: number
    live?: boolean
}

export type ClientMessage = { type: "patch"; reqId?: string; kind: DocKind; id: string; base: number; ops: Op[] } | { type: "put"; reqId?: string; kind: DocKind; id: string; base: number; doc: Record<string, unknown> } | { type: "delete"; reqId?: string; kind: DocKind; id: string; base?: number } | { type: "presence"; deviceName?: string; color?: string; activeShow?: string; activePage?: string; activeSlide?: number; live?: boolean } | { type: "ping" }

/** a media file of the church (GET /api/media) */
export interface LibraryFile {
    sha: string
    name: string
    size: number
    /** ms since it was sent */
    age: number
    /** "show": only songs and presentations use it */
    usedIn: "show" | "project" | null
}

export type ServerMessage =
    | { type: "hello"; sessionId: string; memberId: string; role: string; churchName: string; users: PresenceUser[] }
    | { type: "ack"; reqId?: string; kind: DocKind; id: string; version: number; hash: string; conflicts?: string[] }
    | { type: "patch"; kind: DocKind; id: string; version: number; hash: string; ops: Op[]; fetch?: boolean; by: string; byName?: string }
    | { type: "deleted"; kind: DocKind; id: string; version: number; by: string; byName?: string }
    | { type: "presence"; users: PresenceUser[] }
    | { type: "error"; reqId?: string; message: string; code?: string }
    | { type: "pong" }
    /** a file waits in the inbox to be imported by NT Show (see cloud/src/inbox.ts) */
    | { type: "inbox" }
    /** an AI agent or the Telegram bot added a media file (see library.ts) */
    | { type: "media" }
