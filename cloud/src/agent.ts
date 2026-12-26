// Tools for AI agents (served over MCP by mcp.ts). They run inside the church's Durable Object, next to the
// documents, so every change is one atomic step and reaches all connected devices right away. NT Show
// does not need to be running: a computer that opens later gets the changes when it syncs.
//
// Documents use the app's own formats (see src/types/Show.ts and src/types/Projects.ts):
// - song (show): slides (map of slides; a group is a parent slide with child slides), layouts (arrangements)
// - playlist (project): ordered `shows` items: songs, sections, media
// - folder: folders of playlists

import type { DocKind, Op } from "../../src/frontend/utils/ntCloud/ops"
import { directLink } from "./links"
import { countdownSlide, describeCountdown, makeTimerItem, parseClock, parseDuration, placeTimer, setAutoStart, timerItem, TITLE_STYLE, updateSlideRefs, type CountdownTime } from "./countdown"
import type { ImportStatus, InboxItem } from "./inbox"
import { MediaEmpty, MediaTooBig, type StoredMedia } from "./media"
import { uploadCommand, type FinishedUpload, type StartedUpload } from "./uploads"

export interface AgentMember {
    memberId: string
    memberName: string
    role: "owner" | "editor" | "viewer"
}

export interface Catalog {
    actions?: { id: string; name: string; tags?: string[] }[]
    templates?: { id: string; name: string }[]
    overlays?: { id: string; name: string }[]
    device?: string
    updatedAt?: number
}

/** What the tools need from the Durable Object. */
export interface AgentStore {
    churchName: string
    list(kind: DocKind): { id: string; name: string; version: number; updatedAt: number; doc: () => any }[]
    get(kind: DocKind, id: string): { version: number; doc: any } | null
    change(kind: DocKind, id: string, ops: Op[], base: number): { ok: boolean; error?: string; version?: number }
    catalog(): Catalog | null
    online(): { name: string; device?: string; live?: boolean; activeShow?: string }[]
    mediaExists(sha: string): Promise<boolean>
    /** media files in the church's R2 folder, also those no song or playlist uses yet */
    mediaFiles(): Promise<CloudMedia[]>
    /** stores a file in R2 by its SHA-256 (nothing is written when it is there already), streaming it (see media.ts) */
    putMedia(source: ReadableStream<Uint8Array> | ArrayBuffer, name: string, contentType: string, max: number): Promise<StoredMedia>
    /** a big file in parts (see uploads.ts); `url` + "/1", "/2"... is where the parts go */
    startUpload(name: string, contentType: string, size: number): Promise<StartedUpload & { url: string }>
    finishUpload(id: string): Promise<FinishedUpload>
    /** gives a file to the computers with NT Show to import (see inbox.ts); `computers`: how many can do it right now */
    queueImport(item: InboxItem): Promise<{ id: string; computers: number }>
    /** the newest imports, also those from the Telegram bot */
    imports(limit: number): Promise<ImportStatus[]>
}

export interface CloudMedia {
    sha: string
    name: string
    size: number
    uploaded: number
}

export interface ToolResult {
    text: string
    isError?: boolean
}

interface ToolDef {
    name: string
    title: string
    description: string
    inputSchema: Record<string, unknown>
    write?: boolean
    run(args: any, ctx: Ctx): Promise<unknown> | unknown
}

interface Ctx {
    store: AgentStore
    member: AgentMember
    /** R2 files, after loadMedia() */
    cloudFiles?: CloudMedia[]
}

class ToolError extends Error {}

// HELPERS

const str = { type: "string" } as const
const int = { type: "integer" } as const
const bool = { type: "boolean" } as const

function obj(properties: Record<string, unknown>, required: string[] = []) {
    return { type: "object", properties, required, additionalProperties: false }
}

function uid(length = 11) {
    const chars = "abcdefghijklmnopqrstuvwxyz0123456789"
    const bytes = crypto.getRandomValues(new Uint8Array(length))
    return Array.from(bytes, (b) => chars[b % chars.length]).join("")
}

function norm(value: unknown) {
    return String(value ?? "")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
}

function clone<T>(value: T): T {
    return value === undefined ? value : JSON.parse(JSON.stringify(value))
}

/** finds one document by id or name: exact id, exact name, then a name that contains the text */
function findDoc(ctx: Ctx, kind: DocKind, ref: unknown, label: string) {
    const text = String(ref ?? "").trim()
    if (!text) throw new ToolError(`Missing ${label}`)
    const byId = ctx.store.get(kind, text)
    if (byId?.doc) return { id: text, version: byId.version, doc: byId.doc }

    const all = ctx.store.list(kind)
    const wanted = norm(text)
    let matches = all.filter((d) => norm(d.name) === wanted)
    if (!matches.length) matches = all.filter((d) => norm(d.name).includes(wanted))
    if (!matches.length) throw new ToolError(`No ${label} found for "${text}"`)
    if (matches.length > 1) {
        const exactNewest = matches.sort((a, b) => b.updatedAt - a.updatedAt)
        throw new ToolError(
            `"${text}" matches ${matches.length} ${label}s, use an id: ` +
                exactNewest
                    .slice(0, 10)
                    .map((d) => `${d.name} (${d.id})`)
                    .join("; ")
        )
    }
    const found = ctx.store.get(kind, matches[0].id)!
    return { id: matches[0].id, version: found.version, doc: found.doc }
}

function save(ctx: Ctx, kind: DocKind, id: string, base: number, ops: Op[]) {
    if (!ops.length) return
    const result = ctx.store.change(kind, id, ops, base)
    if (!result.ok) throw new ToolError(result.error || "The change was not saved")
}

function folderPath(ctx: Ctx, parent: string | undefined) {
    const names: string[] = []
    let current = parent
    for (let i = 0; current && current !== "/" && i < 20; i++) {
        const folder = ctx.store.get("folder", current)?.doc
        if (!folder) break
        names.unshift(folder.name)
        current = folder.parent
    }
    return names.join(" / ")
}

// SONGS

const GROUP_WORDS: [RegExp, string, string][] = [
    [/^(pre[- ]?chorus|пред[- ]?припев|пре[- ]?припев)/i, "Pre-Chorus", "#25d2f5"],
    [/^(verse|куплет|стих)/i, "Verse", "#5825f5"],
    [/^(chorus|refrain|припев)/i, "Chorus", "#f525d2"],
    [/^(bridge|бридж|мост)/i, "Bridge", "#f52598"],
    [/^(intro|вступление|интро)/i, "Intro", "#f5a525"],
    [/^(outro|ending|концовка|окончание|кода|аутро|финал)/i, "Outro", "#f5a525"],
    [/^(tag|тэг|тег)/i, "Tag", "#a3f525"],
    [/^(instrumental|interlude|break|проигрыш|инструментал)/i, "Break", "#f05151"]
]

function groupColor(label: string) {
    return GROUP_WORDS.find(([re]) => re.test(label.trim()))?.[2] || "#5825f5"
}

function isHeader(line: string): string | null {
    const trimmed = line.trim()
    const bracket = trimmed.match(/^\[(.{1,40})\]$/)
    if (bracket) return bracket[1].trim()
    const word = trimmed.match(/^([\p{L}][\p{L} -]{0,25}?)\s*(\d{0,2})\s*:?$/u)
    if (word && word[1].trim().split(/\s+/).length <= 2 && GROUP_WORDS.some(([re]) => re.test(word[1]))) return trimmed.replace(/:$/, "").trim()
    return null
}

function slideText(slide: any): string {
    return (slide?.items || [])
        .filter((item: any) => (!item.type || item.type === "text") && Array.isArray(item.lines))
        .map((item: any) => item.lines.map((line: any) => (line.text || []).map((t: any) => t.value || "").join("")).join("\n"))
        .filter((t: string) => t.trim())
        .join("\n---\n")
}

interface Group {
    id: string
    label: string
    slideIds: string[]
}

/** groups (parent slides) of a song, in the order of the active arrangement, then the rest */
function songGroups(show: any): Group[] {
    const slides = show.slides || {}
    const childIds = new Set<string>()
    Object.values<any>(slides).forEach((s) => (s?.children || []).forEach((c: string) => childIds.add(c)))
    const parents = Object.keys(slides).filter((id) => !childIds.has(id))

    const order: string[] = []
    const layoutOrder = [show.layouts?.[show.settings?.activeLayout], ...Object.values<any>(show.layouts || {})]
    layoutOrder.forEach((layout) => (layout?.slides || []).forEach((ref: any) => parents.includes(ref.id) && !order.includes(ref.id) && order.push(ref.id)))
    parents.forEach((id) => !order.includes(id) && order.push(id))

    const seen: Record<string, number> = {}
    return order.map((id) => {
        const slide = slides[id]
        let label = String(slide.group || slide.globalGroup || "Slide").trim()
        const key = norm(label)
        seen[key] = (seen[key] || 0) + 1
        if (seen[key] > 1) label += ` (${seen[key]})`
        return { id, label, slideIds: [id, ...(slide.children || []).filter((c: string) => slides[c])] }
    })
}

function findGroup(groups: Group[], ref: unknown): Group {
    const text = String(ref ?? "").trim()
    const byId = groups.find((g) => g.id === text)
    if (byId) return byId
    const wanted = norm(text)
    const byLabel = groups.find((g) => norm(g.label) === wanted)
    if (byLabel) return byLabel
    throw new ToolError(`No group "${text}" in this song. Groups: ${groups.map((g) => g.label).join(", ")}`)
}

function layoutList(show: any) {
    const groups = songGroups(show)
    return Object.entries<any>(show.layouts || {}).map(([id, layout]) => ({
        id,
        name: layout.name,
        default: id === show.settings?.activeLayout || undefined,
        sequence: (layout.slides || []).map((ref: any) => groups.find((g) => g.id === ref.id)?.label || "?")
    }))
}

function findLayout(show: any, ref: unknown): string | null {
    const text = String(ref ?? "").trim()
    if (!text) return null
    if (show.layouts?.[text]) return text
    const wanted = norm(text)
    const found = Object.entries<any>(show.layouts || {}).find(([, l]) => norm(l.name) === wanted)
    if (!found)
        throw new ToolError(
            `No arrangement "${text}". Arrangements: ${Object.values<any>(show.layouts || {})
                .map((l) => l.name)
                .join(", ")}`
        )
    return found[0]
}

function songSummary(id: string, show: any) {
    return {
        id,
        name: show.name,
        artist: show.meta?.artist || show.meta?.author || undefined,
        key: show.meta?.key || undefined,
        ccli: show.meta?.CCLI || undefined,
        arrangements: Object.values<any>(show.layouts || {}).map((l) => l.name)
    }
}

/** split lyrics into slides: blank lines separate slides */
function splitSlides(text: string): string[][] {
    const slides: string[][] = []
    let current: string[] = []
    String(text)
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .forEach((line) => {
            if (!line.trim()) {
                if (current.length) slides.push(current)
                current = []
            } else current.push(line.trim())
        })
    if (current.length) slides.push(current)
    return slides
}

/** the look of new slides: copied from a text slide of this song, or of the newest song of the church */
function textLook(ctx: Ctx, show?: any) {
    const fromShow = (s: any) => {
        for (const slide of Object.values<any>(s?.slides || {})) {
            // the text of a countdown is a small line above the timer, not a look for lyrics
            if (timerItem(slide)) continue
            const item = (slide?.items || []).find((i: any) => (!i.type || i.type === "text") && i.lines?.length)
            if (item) return { item, template: s.settings?.template ?? null }
        }
        return null
    }
    let found = show && fromShow(show)
    if (!found) {
        const newest = ctx.store
            .list("show")
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, 20)
        for (const s of newest) {
            found = fromShow(s.doc())
            if (found) break
        }
    }
    const item = found?.item
    return {
        template: found?.template ?? null,
        style: item?.style || "top:120px;left:50px;height:840px;width:1820px;",
        align: item?.align,
        lineAlign: item?.lines?.[0]?.align || "",
        textStyle: item?.lines?.[0]?.text?.[0]?.style || "",
        extra: item ? Object.fromEntries(Object.entries(item).filter(([k]) => ["textFit", "specialStyle", "auto"].includes(k))) : {}
    }
}

function makeItem(look: ReturnType<typeof textLook>, lines: string[], base?: any) {
    const item: any = base ? clone(base) : { style: look.style, ...clone(look.extra) }
    if (!base && look.align) item.align = look.align
    const firstLine = base?.lines?.[0]
    const lineAlign = firstLine?.align ?? look.lineAlign
    const textStyle = firstLine?.text?.[0]?.style ?? look.textStyle
    item.lines = lines.map((value) => ({ align: lineAlign, text: [{ value, style: textStyle }] }))
    delete item.autoFontSize
    return item
}

function makeSlide(look: ReturnType<typeof textLook>, lines: string[], group: string | null, color: string | null) {
    return { group, color, settings: {}, notes: "", items: [makeItem(look, lines)] }
}

/** replaces the text of a group, keeping the look of its slides; returns the slide ops */
function groupTextOps(ctx: Ctx, show: any, group: Group, text: string): Op[] {
    const parts = splitSlides(text)
    if (!parts.length) throw new ToolError("The text is empty")
    const look = textLook(ctx, show)
    const parent = clone(show.slides[group.id])
    const ops: Op[] = []
    const children: string[] = []

    parts.forEach((lines, index) => {
        const slideId = group.slideIds[index] || uid()
        const existing = show.slides[slideId] || (index === 0 ? parent : null)
        let slide: any
        if (existing) {
            slide = clone(existing)
            const items: any[] = slide.items || []
            const textIndex = items.findIndex((i) => (!i.type || i.type === "text") && Array.isArray(i.lines))
            if (textIndex >= 0) {
                items[textIndex] = makeItem(look, lines, items[textIndex])
                // other text boxes (e.g. a translation) are replaced by the one new text
                slide.items = items.filter((i, n) => n === textIndex || i.type || !Array.isArray(i.lines))
            } else slide.items = [...items, makeItem(look, lines)]
        } else {
            const firstText = (parent.items || []).find((i: any) => (!i.type || i.type === "text") && Array.isArray(i.lines))
            slide = { group: null, color: null, settings: {}, notes: "", items: [makeItem(look, lines, firstText)] }
        }
        delete slide.children
        if (index === 0) slide.group = parent.group ?? group.label
        else {
            slide.group = null
            children.push(slideId)
        }
        ops.push({ p: ["slides", slideId], v: slide })
    })

    // the parent slide keeps the list of its children
    if (children.length) (ops[0].v as any).children = children

    group.slideIds.slice(parts.length).forEach((slideId) => ops.push({ p: ["slides", slideId] }))
    return ops
}

function touchShow(): Op {
    return { p: ["timestamps", "modified"], v: Date.now() }
}

// PLAYLISTS

function playlistItems(ctx: Ctx, project: any) {
    const catalog = ctx.store.catalog()
    const actionName = (id: string) => catalog?.actions?.find((a) => a.id === id)?.name || id
    return (project.shows || []).map((item: any, index: number) => {
        const type = item.type || "show"
        const result: Record<string, unknown> = { index, type: type === "show" ? "song" : type }
        if (type === "show") {
            const show = ctx.store.get("show", item.id)?.doc
            result.song = show?.name || "(missing song)"
            result.songId = item.id
            if (show) {
                const layoutId = item.layout && show.layouts?.[item.layout] ? item.layout : show.settings?.activeLayout
                result.arrangement = show.layouts?.[layoutId]?.name
                if (show.meta?.key) result.key = show.meta.key
                const countdown = describeCountdown(show.slides?.[countdownSlide(show) || ""])
                if (countdown) result.countdown = countdown
            }
        } else if (type === "section") {
            result.name = item.name || ""
            const macro = item.data?.settings?.triggerAction
            if (macro) result.macro = actionName(macro)
        } else {
            result.name = item.name || mediaName(item.id)
            result.path = item.id
            if (item.loop) result.loop = true
            if (item.muted) result.muted = true
        }
        if (item.notes) result.notes = item.notes
        if (item.color) result.color = item.color
        return result
    })
}

const CLOUD_FILE = /ntcloud:\/\/([a-f0-9]{64})\/([^"\s/]+)/g
const VIDEO = ["mp4", "mov", "m4v", "webm", "mkv", "avi", "wmv", "mpg", "mpeg", "ogv"]
const AUDIO = ["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "wma", "aiff"]
const IMAGE = ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "heic", "tif", "tiff", "avif"]

function mediaName(path: string) {
    const last =
        String(path || "")
            .split(/[/\\]/)
            .pop() || ""
    try {
        return decodeURIComponent(last)
    } catch {
        return last
    }
}

export function mediaType(path: string): "video" | "image" | "audio" | null {
    const ext = path.split(".").pop()?.toLowerCase() || ""
    if (VIDEO.includes(ext)) return "video"
    if (IMAGE.includes(ext)) return "image"
    if (AUDIO.includes(ext)) return "audio"
    return null
}

/** reads the list of files in R2 once, so allMedia() also finds files that nothing uses yet */
async function loadMedia(ctx: Ctx, items?: any[]) {
    if (ctx.cloudFiles) return
    if (items && !items.some((i) => i?.type === "media" || (!i?.type && i?.media))) return
    ctx.cloudFiles = await ctx.store.mediaFiles()
}

export function cloudPath(sha: string, name: string) {
    return `ntcloud://${sha}/${encodeURIComponent(name)}`
}

/** a file name that is fine on every system (same rules as safeName() in ntCloud/mediaPaths.ts) */
export function safeFileName(name: string) {
    const clean = [...name]
        .map((char) => (char < " " || '/\\:*?"<>|'.includes(char) ? "_" : char))
        .join("")
        .replace(/^\.+/, "_")
        .trim()
    if (clean.length <= 100) return clean
    const dot = clean.lastIndexOf(".")
    const extension = dot > clean.length - 10 ? clean.slice(dot) : ""
    return clean.slice(0, 100 - extension.length) + extension
}

function allMedia(ctx: Ctx) {
    const files = new Map<string, { path: string; name: string; type: string | null; usedIn: Set<string>; size?: number }>()
    ;(["show", "project"] as DocKind[]).forEach((kind) =>
        ctx.store.list(kind).forEach((entry) => {
            const text = JSON.stringify(entry.doc())
            for (const match of text.matchAll(CLOUD_FILE)) {
                const path = `ntcloud://${match[1]}/${match[2]}`
                const name = mediaName(match[2])
                const file = files.get(match[1]) || { path, name, type: mediaType(name), usedIn: new Set<string>() }
                file.usedIn.add((kind === "show" ? "song: " : "playlist: ") + entry.name)
                files.set(match[1], file)
            }
        })
    )
    ;(ctx.cloudFiles || []).forEach((f) => {
        const known = files.get(f.sha)
        if (known) known.size = f.size
        else if (f.name) files.set(f.sha, { path: cloudPath(f.sha, f.name), name: f.name, type: mediaType(f.name), usedIn: new Set(), size: f.size })
    })
    return [...files.values()]
}

function findMedia(ctx: Ctx, ref: unknown) {
    const text = String(ref ?? "").trim()
    if (!text) throw new ToolError("Missing media")
    const files = allMedia(ctx)
    const exact = files.find((f) => f.path === text || text.includes(f.path.slice(10, 74)))
    if (exact) return exact
    const wanted = norm(text)
    let matches = files.filter((f) => norm(f.name) === wanted)
    if (!matches.length) matches = files.filter((f) => norm(f.name).includes(wanted))
    if (!matches.length) throw new ToolError(`No media file "${text}" in NT Cloud. Use list_media to see the files.`)
    if (matches.length > 1)
        throw new ToolError(
            `"${text}" matches several files: ${matches
                .slice(0, 10)
                .map((f) => f.name)
                .join(", ")}`
        )
    return matches[0]
}

function findMacro(ctx: Ctx, ref: unknown) {
    const text = String(ref ?? "").trim()
    const actions = ctx.store.catalog()?.actions || []
    if (!actions.length) throw new ToolError("No macros known yet: open NT Show on a Mac connected to NT Cloud once, it sends its list of macros.")
    const found = actions.find((a) => a.id === text) || actions.find((a) => norm(a.name) === norm(text)) || actions.filter((a) => norm(a.name).includes(norm(text)))[0]
    if (!found) throw new ToolError(`No macro "${text}". Macros: ${actions.map((a) => a.name).join(", ")}`)
    return found
}

function buildItem(ctx: Ctx, input: any) {
    const type = String(input?.type || (input?.song ? "song" : input?.media ? "media" : "section"))
    if (type === "song") {
        const song = findDoc(ctx, "show", input.song, "song")
        const item: any = { id: song.id }
        if (input.arrangement) item.layout = findLayout(song.doc, input.arrangement)
        if (input.notes) item.notes = String(input.notes)
        return item
    }
    if (type === "section") {
        const item: any = { id: uid(5), type: "section", name: String(input.name || ""), notes: String(input.notes || "") }
        if (input.color) item.color = String(input.color)
        if (input.macro) item.data = { settings: { triggerAction: findMacro(ctx, input.macro).id } }
        return item
    }
    if (type === "media") {
        const file = findMedia(ctx, input.media)
        const item: any = { id: file.path, type: file.type || "video", name: file.name }
        if (input.loop) item.loop = true
        if (input.muted) item.muted = true
        if (input.notes) item.notes = String(input.notes)
        return item
    }
    throw new ToolError(`Unknown item type "${type}" (use song, section or media)`)
}

function checkIndex(project: any, index: unknown) {
    const n = Number(index)
    if (!Number.isInteger(n) || n < 0 || n >= (project.shows || []).length) throw new ToolError(`No item ${index} in this playlist (it has ${(project.shows || []).length} items, counted from 0)`)
    return n
}

// COUNTDOWNS

function countdownTime(args: any): CountdownTime | null {
    if (args.duration && args.until) throw new ToolError("Give duration or until, not both")
    if (args.until) {
        const time = parseClock(args.until)
        if (!time) throw new ToolError(`"${args.until}" is not a time of day: use 24 hours, like 10:30 or 18:00`)
        return { type: "clock", time }
    }
    if (args.duration) {
        const start = parseDuration(args.duration)
        if (!start) throw new ToolError(`"${args.duration}" is not a duration: use minutes (10), minutes and seconds (5:30) or hours (1:15:00), up to 24 hours`)
        return { type: "counter", start, end: 0 }
    }
    return null
}

function countdownBackground(ctx: Ctx, ref: unknown) {
    const file = findMedia(ctx, ref)
    if (file.type !== "video" && file.type !== "image") throw new ToolError(`"${file.name}" is not a picture or video`)
    return { path: file.path, name: file.name, type: file.type, ...(file.type === "video" ? { repeat: true } : {}) }
}

function countdownResult(id: string, show: any) {
    const slideId = countdownSlide(show)!
    const countdown = describeCountdown(show.slides[slideId])
    return {
        id,
        name: show.name,
        ...countdown,
        text: slideText(show.slides[slideId]) || undefined,
        note: countdown?.until ? "Counts to this time by the clock of the computer that shows it, every day; after that it shows 00:00." : "Starts when the slide is shown and stops at 00:00."
    }
}

// CHECKS

const LATIN_LOOKALIKE = /[aceopxyABCEHKMOPTXy]/
const CYRILLIC = /[а-яёА-ЯЁ]/

function checkSong(id: string, show: any, layoutRef: string | undefined, limits: { lines: number; chars: number }) {
    const issues: string[] = []
    const layoutId = layoutRef && show.layouts?.[layoutRef] ? layoutRef : show.settings?.activeLayout
    const layout = show.layouts?.[layoutId]
    const groups = songGroups(show)
    const slides: { group: string; n: number; text: string }[] = []

    if (!layout) issues.push("no arrangement")
    else if (!(layout.slides || []).length) issues.push(`arrangement "${layout.name}" is empty`)

    let previous = ""
    ;(layout?.slides || []).forEach((ref: any, position: number) => {
        const group = groups.find((g) => g.id === ref.id)
        if (!group) return issues.push(`arrangement position ${position + 1} points to a missing slide`)
        if (ref.disabled) return
        group.slideIds.forEach((slideId, n) => {
            const text = slideText(show.slides[slideId])
            const where = `${group.label}${group.slideIds.length > 1 ? " slide " + (n + 1) : ""}`
            slides.push({ group: group.label, n: n + 1, text })
            const lines = text.split("\n").filter((l) => l.trim())
            if (!text.trim() && !timerItem(show.slides[slideId])) issues.push(`${where}: empty slide`)
            if (lines.length > limits.lines) issues.push(`${where}: ${lines.length} lines (more than ${limits.lines})`)
            lines.forEach((line) => {
                if (line.length > limits.chars) issues.push(`${where}: long line (${line.length} chars): "${line}"`)
                if (/ {2,}/.test(line) || line !== line.trim()) issues.push(`${where}: extra spaces: "${line}"`)
                line.split(/[^\p{L}]+/u).forEach((word) => {
                    if (word.length > 1 && CYRILLIC.test(word) && LATIN_LOOKALIKE.test(word)) issues.push(`${where}: word mixes Latin and Cyrillic letters: "${word}"`)
                })
            })
            if (text.trim() && text === previous && n > 0) issues.push(`${where}: same text as the slide before`)
            previous = text
        })
    })

    const used = new Set((layout?.slides || []).map((r: any) => r.id))
    const unused = groups.filter((g) => !used.has(g.id)).map((g) => g.label)
    if (unused.length && layout) issues.push(`groups not in arrangement "${layout.name}": ${unused.join(", ")}`)

    return { songId: id, song: show.name, arrangement: layout?.name, issues, slides }
}

async function checkMediaPaths(ctx: Ctx, doc: any, where: string, issues: string[]) {
    const text = JSON.stringify(doc)
    const seen = new Set<string>()
    for (const match of text.matchAll(CLOUD_FILE)) {
        if (seen.has(match[1])) continue
        seen.add(match[1])
        if (!(await ctx.store.mediaExists(match[1]))) issues.push(`${where}: media "${mediaName(match[2])}" is not uploaded to NT Cloud yet`)
    }
    const local = text.match(/"(\/(?:Users|Volumes|home)\/[^"]+\.[a-zA-Z0-9]{2,5})"/g) || []
    new Set(local).forEach((path) => issues.push(`${where}: media ${mediaName(path.replace(/"/g, ""))} is only on one computer (not in NT Cloud)`))
}

// UPLOADS

const MAX_UPLOAD_MB = 1000
const MAX_POWERPOINT_MB = 90
const MAX_BASE64_MB = 8

/** which files a tool takes (by the file name) and what it says about the others */
interface Accept {
    /** biggest file by link */
    maxMB: number
    test(name: string): boolean
    error(name: string): string
}

const MEDIA_FILE: Accept = {
    maxMB: MAX_UPLOAD_MB,
    test: (name) => !!mediaType(name),
    error: (name) => `"${name}" is not a picture, video or audio file (by its extension). Give a name with the right extension.`
}
const POWERPOINT_FILE: Accept = {
    maxMB: MAX_POWERPOINT_MB,
    test: (name) => /\.pptx$/i.test(name),
    error: (name) => (/\.ppt$/i.test(name) ? `"${name}" is the old PowerPoint format: save it as .pptx and send it again.` : `"${name}" is not a PowerPoint file (.pptx). Save the presentation as .pptx, or give a name that ends in .pptx if it is one.`)
}

async function readUpload(args: any, accept = MEDIA_FILE): Promise<{ source: ReadableStream<Uint8Array> | ArrayBuffer; max: number; name: string; contentType: string }> {
    let source: ReadableStream<Uint8Array> | ArrayBuffer
    let max = MAX_BASE64_MB * 1e6
    let name = String(args.name || "").trim()
    let contentType = ""

    if (args.data_base64) {
        const text = String(args.data_base64)
            .replace(/^data:[^,]*,/, "")
            .replace(/\s+/g, "")
        if (text.length > (MAX_BASE64_MB * 1e6 * 4) / 3 + 4) throw new ToolError(`The file is bigger than ${MAX_BASE64_MB} MB: send a link instead`)
        try {
            const binary = atob(text)
            const bytes = new Uint8Array(binary.length)
            for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
            source = bytes.buffer
        } catch {
            throw new ToolError("data_base64 is not valid base64")
        }
        if (!name) throw new ToolError("Give a file name with an extension (name)")
    } else if (args.url) {
        let url: URL
        try {
            url = directLink(new URL(String(args.url)))
        } catch {
            throw new ToolError("Not a valid link")
        }
        if (url.protocol !== "https:") throw new ToolError("Only https links are supported")
        const res = await fetch(url.toString(), { redirect: "follow" })
        if (!res.ok || !res.body) throw new ToolError(`Could not download the file (HTTP ${res.status})`)
        contentType = (res.headers.get("content-type") || "").split(";")[0].trim()
        if (contentType.startsWith("text/html")) throw new ToolError("The link opens a web page, not a file: use a direct link to the file. A Google Drive file must be open to anyone with the link.")
        const declared = Number(res.headers.get("content-length") || 0)
        if (declared > accept.maxMB * 1e6) throw new ToolError(`The file is bigger than ${accept.maxMB} MB: add it in NT Show on a computer`)
        // not read into memory here: the file streams into R2 (see media.ts)
        source = res.body
        max = accept.maxMB * 1e6
        if (!name) name = nameFromResponse(res, url)
    } else {
        throw new ToolError("Give url or data_base64")
    }

    name = safeFileName(name)
    if (!name || !accept.test(name)) {
        const ext = EXTENSION_BY_TYPE[contentType]
        if (ext && name && !name.includes(".")) name += "." + ext
        else if (ext && !name) name = "file." + ext
    }
    if (!accept.test(name)) {
        if (source instanceof ReadableStream) await source.cancel()
        throw new ToolError(accept.error(name))
    }
    return { source, max, name, contentType: contentType && contentType !== "application/octet-stream" ? contentType : typeByName(name) }
}

const EXTENSION_BY_TYPE: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/wav": "wav", "audio/x-wav": "wav", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx" }

/** reads the file of an upload tool and stores it in R2 */
async function storeUpload(ctx: Ctx, args: any, accept?: Accept) {
    const file = await readUpload(args, accept)
    try {
        return { name: file.name, stored: await ctx.store.putMedia(file.source, file.name, file.contentType, file.max) }
    } catch (err) {
        if (err instanceof MediaTooBig) throw new ToolError(`The file is bigger than ${Math.round(file.max / 1e6)} MB: ${file.source instanceof ArrayBuffer ? "send a link instead" : "add it in NT Show on a computer"}`)
        if (err instanceof MediaEmpty) throw new ToolError("The file is empty")
        throw err
    }
}

const IMPORT_ERRORS: Record<string, string> = {
    download: "the computer could not download the file from NT Cloud",
    nothing: "no slides were found, or NT Show could not read the file",
    media_off: "sending pictures and videos to NT Cloud is off on this computer (Settings, NT Cloud), so other computers would not see the slides: turn it on and send the file again"
}

function typeByName(name: string) {
    const ext = name.split(".").pop()?.toLowerCase()
    return Object.keys(EXTENSION_BY_TYPE).find((type) => EXTENSION_BY_TYPE[type] === ext) || "application/octet-stream"
}

/** the answer about a stored file, after adding it to the playlist if asked */
function mediaResult(ctx: Ctx, args: any, name: string, stored: StoredMedia, repeated = false) {
    const path = cloudPath(stored.sha, name)
    const result: any = { name, type: mediaType(name), path, sizeMB: Math.round(stored.size / 1e5) / 10, alreadyInCloud: stored.existed || undefined }

    if (args.playlist) {
        const p = findDoc(ctx, "project", args.playlist, "playlist")
        const there = repeated ? (p.doc.shows || []).findIndex((i: any) => i.id === path) : -1
        if (there >= 0) return { ...result, playlist: { id: p.id, name: p.doc.name, index: there } }
        const item: any = { id: path, type: mediaType(name), name }
        if (args.loop) item.loop = true
        if (args.muted) item.muted = true
        save(ctx, "project", p.id, p.version, [
            { p: ["shows"], v: [...(p.doc.shows || []), item] },
            { p: ["modified"], v: Date.now() }
        ])
        result.playlist = { id: p.id, name: p.doc.name, index: (p.doc.shows || []).length }
    } else {
        result.note = "Not used anywhere yet: add it with add_to_playlist (type media) or it only stays in list_media."
    }
    return result
}

function nameFromResponse(res: Response, url: URL) {
    const disposition = res.headers.get("content-disposition") || ""
    const star = disposition.match(/filename\*=(?:UTF-8'')?([^;]+)/i)
    const plain = disposition.match(/filename="?([^";]+)"?/i)
    const raw = star?.[1] || plain?.[1] || url.pathname.split("/").pop() || ""
    try {
        return decodeURIComponent(raw.trim())
    } catch {
        return raw.trim()
    }
}

// TOOLS

const SONG_ITEM = obj(
    {
        type: { type: "string", enum: ["song", "section", "media"], description: "song (a song from the library), section (a heading that can start a macro), media (a video, picture or audio file from list_media)" },
        song: { type: "string", description: "song id or name (type song)" },
        arrangement: { type: "string", description: "arrangement name or id (type song). Default: the song's default arrangement" },
        name: { type: "string", description: "section title (type section)" },
        macro: { type: "string", description: "macro name or id to run when the section starts (type section)" },
        media: { type: "string", description: "media file name or ntcloud:// path (type media)" },
        loop: bool,
        muted: bool,
        color: { type: "string", description: "section color, like #ff9f0a" },
        notes: { type: "string", description: "notes for the operator" }
    },
    ["type"]
)

export const TOOLS: ToolDef[] = [
    {
        name: "church_overview",
        title: "Church overview",
        description: "NT Cloud church: name, number of songs and playlists, the newest playlists, and which NT Show computers are online right now (and whether one is live). Start here.",
        inputSchema: obj({}),
        run: (_args, ctx) => {
            const playlists = ctx.store.list("project").sort((a, b) => b.updatedAt - a.updatedAt)
            return {
                church: ctx.store.churchName,
                you: { name: ctx.member.memberName, role: ctx.member.role },
                songs: ctx.store.list("show").length,
                playlists: playlists.length,
                newestPlaylists: playlists.slice(0, 8).map((p) => ({ id: p.id, name: p.name, updated: new Date(p.updatedAt).toISOString() })),
                online: ctx.store.online(),
                macrosKnown: (ctx.store.catalog()?.actions || []).length
            }
        }
    },
    {
        name: "list_playlists",
        title: "List playlists",
        description: "Playlists (service plans) of the church, newest first. A playlist holds songs, section headings and media in the order of the service.",
        inputSchema: obj({ query: { type: "string", description: "text in the name or folder" }, limit: { ...int, description: "default 30" } }),
        run: (args, ctx) => {
            const wanted = norm(args.query)
            return ctx.store
                .list("project")
                .map((p) => {
                    const doc = p.doc()
                    return { id: p.id, name: p.name, folder: folderPath(ctx, doc.parent) || undefined, items: (doc.shows || []).length, updated: new Date(p.updatedAt).toISOString(), archived: doc.archived || undefined, updatedAt: p.updatedAt }
                })
                .filter((p) => !wanted || norm(p.name + " " + (p.folder || "")).includes(wanted))
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .slice(0, Math.min(Number(args.limit) || 30, 200))
                .map(({ updatedAt: _u, ...p }) => p)
        }
    },
    {
        name: "get_playlist",
        title: "Show playlist",
        description: "Items of a playlist in order (index from 0): songs with their arrangement and key, sections with their macro, media files, notes.",
        inputSchema: obj({ playlist: { type: "string", description: "playlist id or name" } }, ["playlist"]),
        run: (args, ctx) => {
            const p = findDoc(ctx, "project", args.playlist, "playlist")
            return { id: p.id, name: p.doc.name, folder: folderPath(ctx, p.doc.parent) || undefined, items: playlistItems(ctx, p.doc) }
        }
    },
    {
        name: "create_playlist",
        title: "Create playlist",
        description: "Creates a playlist (service plan), optionally in a folder and with items. Returns the new playlist.",
        write: true,
        inputSchema: obj({ name: str, folder: { type: "string", description: "folder name or id (optional)" }, items: { type: "array", items: SONG_ITEM } }, ["name"]),
        run: async (args, ctx) => {
            await loadMedia(ctx, args.items)
            const name = String(args.name || "").trim()
            if (!name) throw new ToolError("Missing name")
            const parent = args.folder ? findDoc(ctx, "folder", args.folder, "folder").id : "/"
            const items = (args.items || []).map((i: any) => buildItem(ctx, i))
            const id = uid()
            const now = Date.now()
            save(ctx, "project", id, 0, [
                { p: ["name"], v: name },
                { p: ["created"], v: now },
                { p: ["modified"], v: now },
                { p: ["parent"], v: parent },
                { p: ["shows"], v: items }
            ])
            const doc = ctx.store.get("project", id)!.doc
            return { id, name, items: playlistItems(ctx, doc) }
        }
    },
    {
        name: "update_playlist",
        title: "Rename or move playlist",
        description: "Renames a playlist, moves it to a folder, or archives it.",
        write: true,
        inputSchema: obj({ playlist: str, name: str, folder: { type: "string", description: "folder name or id, or / for the top" }, archived: bool }, ["playlist"]),
        run: (args, ctx) => {
            const p = findDoc(ctx, "project", args.playlist, "playlist")
            const ops: Op[] = []
            if (args.name) ops.push({ p: ["name"], v: String(args.name).trim() })
            if (args.folder) ops.push({ p: ["parent"], v: args.folder === "/" ? "/" : findDoc(ctx, "folder", args.folder, "folder").id })
            if (typeof args.archived === "boolean") ops.push({ p: ["archived"], v: args.archived || undefined })
            if (!ops.length) throw new ToolError("Nothing to change")
            ops.push({ p: ["modified"], v: Date.now() })
            save(ctx, "project", p.id, p.version, ops)
            return { ok: true, id: p.id }
        }
    },
    {
        name: "add_to_playlist",
        title: "Add to playlist",
        description: "Adds songs, sections or media to a playlist, at the end or at a position (index from 0).",
        write: true,
        inputSchema: obj({ playlist: str, items: { type: "array", items: SONG_ITEM, minItems: 1 }, position: { ...int, description: "insert before this index; default: at the end" } }, ["playlist", "items"]),
        run: async (args, ctx) => {
            await loadMedia(ctx, args.items)
            const p = findDoc(ctx, "project", args.playlist, "playlist")
            const items = (args.items || []).map((i: any) => buildItem(ctx, i))
            const list = [...(p.doc.shows || [])]
            const at = args.position === undefined ? list.length : Math.max(0, Math.min(Number(args.position) || 0, list.length))
            list.splice(at, 0, ...items)
            save(ctx, "project", p.id, p.version, [
                { p: ["shows"], v: list },
                { p: ["modified"], v: Date.now() }
            ])
            return { id: p.id, items: playlistItems(ctx, ctx.store.get("project", p.id)!.doc) }
        }
    },
    {
        name: "update_playlist_item",
        title: "Change playlist item",
        description: "Changes one playlist item: the arrangement of a song, notes, a section's title, color or macro (empty macro removes it), loop/mute of media.",
        write: true,
        inputSchema: obj({ playlist: str, index: int, arrangement: str, notes: str, name: str, color: str, macro: str, loop: bool, muted: bool }, ["playlist", "index"]),
        run: (args, ctx) => {
            const p = findDoc(ctx, "project", args.playlist, "playlist")
            const index = checkIndex(p.doc, args.index)
            const list = clone(p.doc.shows)
            const item = list[index]
            const type = item.type || "show"
            if (args.arrangement !== undefined) {
                if (type !== "show") throw new ToolError("Only songs have arrangements")
                const show = ctx.store.get("show", item.id)?.doc
                if (!show) throw new ToolError("The song of this item is missing")
                item.layout = findLayout(show, args.arrangement) || undefined
            }
            if (args.notes !== undefined) item.notes = String(args.notes)
            if (args.name !== undefined) item.name = String(args.name)
            if (args.color !== undefined) item.color = String(args.color) || undefined
            if (args.loop !== undefined) item.loop = !!args.loop || undefined
            if (args.muted !== undefined) item.muted = !!args.muted || undefined
            if (args.macro !== undefined) {
                if (type !== "section") throw new ToolError("Macros can be set on sections; for slides use set_slide_macro")
                const settings = { ...(item.data?.settings || {}) }
                if (args.macro) settings.triggerAction = findMacro(ctx, args.macro).id
                else delete settings.triggerAction
                item.data = { ...(item.data || {}), settings }
            }
            save(ctx, "project", p.id, p.version, [
                { p: ["shows"], v: list },
                { p: ["modified"], v: Date.now() }
            ])
            return playlistItems(ctx, ctx.store.get("project", p.id)!.doc)[index]
        }
    },
    {
        name: "move_playlist_item",
        title: "Move playlist item",
        description: "Moves a playlist item from one position to another (indexes from 0).",
        write: true,
        inputSchema: obj({ playlist: str, from: int, to: int }, ["playlist", "from", "to"]),
        run: (args, ctx) => {
            const p = findDoc(ctx, "project", args.playlist, "playlist")
            const from = checkIndex(p.doc, args.from)
            const list = [...p.doc.shows]
            const [item] = list.splice(from, 1)
            const to = Math.max(0, Math.min(Number(args.to) || 0, list.length))
            list.splice(to, 0, item)
            save(ctx, "project", p.id, p.version, [
                { p: ["shows"], v: list },
                { p: ["modified"], v: Date.now() }
            ])
            return playlistItems(ctx, ctx.store.get("project", p.id)!.doc)
        }
    },
    {
        name: "remove_playlist_item",
        title: "Remove playlist item",
        description: "Removes one item from a playlist (the song itself stays in the library).",
        write: true,
        inputSchema: obj({ playlist: str, index: int }, ["playlist", "index"]),
        run: (args, ctx) => {
            const p = findDoc(ctx, "project", args.playlist, "playlist")
            const index = checkIndex(p.doc, args.index)
            const list = [...p.doc.shows]
            const [removed] = list.splice(index, 1)
            save(ctx, "project", p.id, p.version, [
                { p: ["shows"], v: list },
                { p: ["modified"], v: Date.now() }
            ])
            return { removed: removed.type === "section" ? removed.name : ctx.store.get("show", removed.id)?.doc?.name || mediaName(removed.id), items: playlistItems(ctx, ctx.store.get("project", p.id)!.doc) }
        }
    },
    {
        name: "search_songs",
        title: "Search songs",
        description: "Finds songs in the library by name, artist, CCLI number or a phrase from the lyrics.",
        inputSchema: obj({ query: str, limit: { ...int, description: "default 20" } }, ["query"]),
        run: (args, ctx) => {
            const wanted = norm(args.query)
            if (!wanted) throw new ToolError("Missing query")
            const results: { score: number; value: any }[] = []
            ctx.store.list("show").forEach((entry) => {
                const name = norm(entry.name)
                let score = name === wanted ? 100 : name.startsWith(wanted) ? 80 : name.includes(wanted) ? 60 : 0
                const show = entry.doc()
                if (!score && norm([show.meta?.artist, show.meta?.author, show.meta?.CCLI, show.meta?.number].join(" ")).includes(wanted)) score = 40
                let match: string | undefined
                if (!score) {
                    for (const slide of Object.values<any>(show.slides || {})) {
                        const text = slideText(slide)
                        if (norm(text).includes(wanted)) {
                            score = 20
                            match = text.split("\n").find((l) => norm(l).includes(wanted.split(" ")[0])) || text.split("\n")[0]
                            break
                        }
                    }
                }
                if (score) results.push({ score: score + entry.updatedAt / 1e14, value: { ...songSummary(entry.id, show), match } })
            })
            return results
                .sort((a, b) => b.score - a.score)
                .slice(0, Math.min(Number(args.limit) || 20, 100))
                .map((r) => r.value)
        }
    },
    {
        name: "get_song",
        title: "Show song",
        description: "A song with its info, groups (verse, chorus, ...) with the text of every slide, and its arrangements (the order of groups). Use the group labels in set_arrangement and set_group_text.",
        inputSchema: obj({ song: { type: "string", description: "song id or name" } }, ["song"]),
        run: (args, ctx) => {
            const s = findDoc(ctx, "show", args.song, "song")
            const show = s.doc
            return {
                ...songSummary(s.id, show),
                info: Object.fromEntries(Object.entries(show.meta || {}).filter(([, v]) => v)),
                countdown: describeCountdown(show.slides?.[countdownSlide(show) || ""]) || undefined,
                groups: songGroups(show).map((g) => ({ label: g.label, id: g.id, slides: g.slideIds.map((id) => slideText(show.slides[id])) })),
                arrangements: layoutList(show)
            }
        }
    },
    {
        name: "create_song",
        title: "Create song",
        description: "Adds a song to the library from lyrics. Put each group under a header line like [Verse 1], [Chorus], [Bridge] (or Куплет 1:, Припев:). A blank line starts a new slide inside a group. A header repeated with no text (or the same text) reuses that group. The arrangement follows the order of the headers. New slides look like the church's other songs.",
        write: true,
        inputSchema: obj({ name: str, lyrics: str, artist: str, author: str, key: str, ccli: str, copyright: str, arrangement_name: { type: "string", description: "default: Default" } }, ["name", "lyrics"]),
        run: (args, ctx) => {
            const name = String(args.name || "").trim()
            if (!name) throw new ToolError("Missing name")
            const look = textLook(ctx)
            const slides: Record<string, any> = {}
            const groupsByLabel = new Map<string, { id: string; text: string }>()
            const sequence: string[] = []
            let current: { label: string; lines: string[] } | null = null
            const blocks: { label: string; text: string }[] = []
            const flush = () => current && blocks.push({ label: current.label, text: current.lines.join("\n") })

            String(args.lyrics || "")
                .replace(/\r\n?/g, "\n")
                .split("\n")
                .forEach((line) => {
                    const header = isHeader(line)
                    if (header) {
                        flush()
                        current = { label: header, lines: [] }
                    } else {
                        if (!current) current = { label: "", lines: [] }
                        current.lines.push(line)
                    }
                })
            flush()
            if (!blocks.some((b) => b.text.trim())) throw new ToolError("The lyrics are empty")

            // no headers: every block of text is its own group
            if (blocks.length === 1 && !blocks[0].label) {
                const parts = blocks[0].text.split(/\n\s*\n/).filter((t) => t.trim())
                blocks.splice(0, 1, ...parts.map((text, i) => ({ label: `Slide ${i + 1}`, text })))
            }

            blocks.forEach((block, n) => {
                const label = block.label || `Part ${n + 1}`
                const key = norm(label)
                const existing = groupsByLabel.get(key)
                const parts = splitSlides(block.text)
                if (existing && (!parts.length || norm(existing.text) === norm(block.text))) return sequence.push(existing.id)
                if (!parts.length) return
                const id = uid()
                const children = parts.slice(1).map((lines) => {
                    const childId = uid()
                    slides[childId] = makeSlide(look, lines, null, null)
                    return childId
                })
                slides[id] = makeSlide(look, parts[0], label, groupColor(label))
                if (children.length) slides[id].children = children
                groupsByLabel.set(existing ? key + "#" + n : key, { id, text: block.text })
                sequence.push(id)
            })

            const layoutId = uid()
            const now = Date.now()
            const meta = Object.fromEntries(
                Object.entries({ title: name, artist: args.artist, author: args.author, key: args.key, CCLI: args.ccli, copyright: args.copyright })
                    .filter(([, v]) => v)
                    .map(([k, v]) => [k, String(v)])
            )
            const id = uid()
            save(ctx, "show", id, 0, [
                { p: ["name"], v: name },
                { p: ["category"], v: null },
                { p: ["settings"], v: { activeLayout: layoutId, template: look.template } },
                { p: ["timestamps"], v: { created: now, modified: now, used: null } },
                { p: ["quickAccess"], v: {} },
                { p: ["meta"], v: meta },
                { p: ["slides"], v: slides },
                { p: ["layouts"], v: { [layoutId]: { name: String(args.arrangement_name || "Default"), notes: "", slides: sequence.map((sid) => ({ id: sid })) } } },
                { p: ["media"], v: {} }
            ])
            const show = ctx.store.get("show", id)!.doc
            return { ...songSummary(id, show), groups: songGroups(show).map((g) => g.label), arrangements: layoutList(show) }
        }
    },
    {
        name: "update_song_info",
        title: "Change song info",
        description: "Changes a song's name or info (artist, author, key, CCLI, copyright, year, number).",
        write: true,
        inputSchema: obj({ song: str, name: str, artist: str, author: str, key: str, ccli: str, copyright: str, year: str, number: str }, ["song"]),
        run: (args, ctx) => {
            const s = findDoc(ctx, "show", args.song, "song")
            const ops: Op[] = []
            if (args.name) ops.push({ p: ["name"], v: String(args.name).trim() })
            const meta = { ...(s.doc.meta || {}) }
            const fields: Record<string, string> = { artist: "artist", author: "author", key: "key", ccli: "CCLI", copyright: "copyright", year: "year", number: "number" }
            let metaChanged = false
            Object.entries(fields).forEach(([arg, key]) => {
                if (args[arg] === undefined) return
                metaChanged = true
                if (args[arg]) meta[key] = String(args[arg])
                else delete meta[key]
            })
            if (metaChanged) ops.push({ p: ["meta"], v: meta })
            if (!ops.length) throw new ToolError("Nothing to change")
            ops.push(touchShow())
            save(ctx, "show", s.id, s.version, ops)
            return songSummary(s.id, ctx.store.get("show", s.id)!.doc)
        }
    },
    {
        name: "set_group_text",
        title: "Change group text",
        description: "Replaces the text of one group of a song (e.g. fix a typo or a line break). A blank line starts a new slide; slides are added or removed to match. The look (font, position) stays the same. Shows the change on screens only when that slide is not live.",
        write: true,
        inputSchema: obj({ song: str, group: { type: "string", description: "group label from get_song (e.g. Verse 1) or its id" }, text: str }, ["song", "group", "text"]),
        run: (args, ctx) => {
            const s = findDoc(ctx, "show", args.song, "song")
            const group = findGroup(songGroups(s.doc), args.group)
            save(ctx, "show", s.id, s.version, [...groupTextOps(ctx, s.doc, group, String(args.text || "")), touchShow()])
            const show = ctx.store.get("show", s.id)!.doc
            const updated = songGroups(show).find((g) => g.id === group.id)!
            return { song: show.name, group: updated.label, slides: updated.slideIds.map((id) => slideText(show.slides[id])) }
        }
    },
    {
        name: "add_group",
        title: "Add group to song",
        description: "Adds a new group (e.g. a Tag or a second Bridge) to a song. It is not added to any arrangement: use set_arrangement after.",
        write: true,
        inputSchema: obj({ song: str, label: str, text: str }, ["song", "label", "text"]),
        run: (args, ctx) => {
            const s = findDoc(ctx, "show", args.song, "song")
            const label = String(args.label || "").trim()
            if (!label) throw new ToolError("Missing label")
            const parts = splitSlides(String(args.text || ""))
            if (!parts.length) throw new ToolError("The text is empty")
            const look = textLook(ctx, s.doc)
            const ops: Op[] = []
            const id = uid()
            const children = parts.slice(1).map((lines) => {
                const childId = uid()
                ops.push({ p: ["slides", childId], v: makeSlide(look, lines, null, null) })
                return childId
            })
            const parent: any = makeSlide(look, parts[0], label, groupColor(label))
            if (children.length) parent.children = children
            ops.push({ p: ["slides", id], v: parent }, touchShow())
            save(ctx, "show", s.id, s.version, ops)
            return { song: s.doc.name, groups: songGroups(ctx.store.get("show", s.id)!.doc).map((g) => g.label) }
        }
    },
    {
        name: "set_arrangement",
        title: "Create or change arrangement",
        description: "Sets the order of groups of an arrangement (creates it if no arrangement has this name). Groups can repeat, e.g. [Verse 1, Chorus, Verse 2, Chorus, Bridge, Chorus, Chorus]. Optionally makes it the song's default arrangement.",
        write: true,
        inputSchema: obj(
            {
                song: str,
                name: { type: "string", description: "arrangement name, e.g. Default or Sunday" },
                sequence: { type: "array", items: str, minItems: 1, description: "group labels or ids, in order" },
                make_default: bool,
                rename_to: str
            },
            ["song", "name", "sequence"]
        ),
        run: (args, ctx) => {
            const s = findDoc(ctx, "show", args.song, "song")
            const show = s.doc
            const groups = songGroups(show)
            const ids = (args.sequence as unknown[]).map((ref) => findGroup(groups, ref).id)
            const wanted = norm(args.name)
            const existing = Object.entries<any>(show.layouts || {}).find(([id, l]) => id === args.name || norm(l.name) === wanted)
            const layoutId = existing?.[0] || uid()
            const layout = existing ? clone(existing[1]) : { name: String(args.name).trim(), notes: "", slides: [] }

            // keep the settings (macros, backgrounds, timers) of slides that stay
            const old: any[] = layout.slides || []
            const used = new Set<number>()
            layout.slides = ids.map((id) => {
                const index = old.findIndex((ref, i) => ref.id === id && !used.has(i))
                if (index < 0) return { id }
                used.add(index)
                return old[index]
            })
            if (args.rename_to) layout.name = String(args.rename_to).trim()

            const ops: Op[] = [{ p: ["layouts", layoutId], v: layout }, touchShow()]
            if (args.make_default) ops.push({ p: ["settings"], v: { ...(show.settings || {}), activeLayout: layoutId } })
            save(ctx, "show", s.id, s.version, ops)
            return { song: show.name, arrangements: layoutList(ctx.store.get("show", s.id)!.doc) }
        }
    },
    {
        name: "set_slide_macro",
        title: "Set macro on a slide",
        description: "Runs a macro when a slide of an arrangement is shown (position from 1 in the arrangement's sequence). Use an empty macro to remove the song's macros from that position.",
        write: true,
        inputSchema: obj({ song: str, arrangement: { type: "string", description: "default: the song's default arrangement" }, position: { ...int, description: "position in the sequence, from 1" }, macro: str }, ["song", "position", "macro"]),
        run: (args, ctx) => {
            const s = findDoc(ctx, "show", args.song, "song")
            const layoutId = findLayout(s.doc, args.arrangement) || s.doc.settings?.activeLayout
            const layout = clone(s.doc.layouts?.[layoutId])
            if (!layout) throw new ToolError("The song has no arrangement")
            const position = Number(args.position) - 1
            const ref = layout.slides?.[position]
            if (!ref) throw new ToolError(`No position ${args.position} (the arrangement has ${layout.slides?.length || 0})`)
            const actions = { ...(ref.actions || {}) }
            const list: any[] = (actions.slideActions || []).filter((a: any) => !a.triggers?.includes("run_action"))
            if (args.macro) {
                const macro = findMacro(ctx, args.macro)
                list.push({ id: uid(), triggers: ["run_action"], actionValues: { run_action: { id: macro.id } } })
            }
            actions.slideActions = list
            ref.actions = actions
            save(ctx, "show", s.id, s.version, [{ p: ["layouts", layoutId], v: layout }, touchShow()])
            return { ok: true, song: s.doc.name, arrangement: layout.name, position: position + 1, macro: args.macro ? findMacro(ctx, args.macro).name : null }
        }
    },
    {
        name: "create_countdown",
        title: "Create countdown",
        description: "Creates a slide with a countdown timer, e.g. before the service or for a break, and optionally puts it into a playlist. Give duration (starts when the slide is shown) or until (counts to a time of day by the clock of the computer). It is kept like a song: move it in the playlist, find it or give it a macro with the song tools.",
        write: true,
        inputSchema: obj(
            {
                name: { type: "string", description: "name in the library, e.g. Countdown before the service" },
                duration: { type: "string", description: "minutes (10), minutes and seconds (5:30) or hours (1:15:00)" },
                until: { type: "string", description: "time of day, 24 hours, e.g. 10:30 (instead of duration)" },
                text: { type: "string", description: "text above the timer, e.g. The service starts in (optional)" },
                background: { type: "string", description: "picture or video behind the timer: file name or ntcloud:// path from list_media (optional)" },
                go_next: { ...bool, description: "at zero go to the next slide or playlist item. Default: stay at 00:00" },
                playlist: { type: "string", description: "playlist name or id to add it to (optional)" },
                position: { ...int, description: "insert before this index of the playlist (from 0); default: at the end" }
            },
            ["name"]
        ),
        run: async (args, ctx) => {
            const name = String(args.name || "").trim()
            if (!name) throw new ToolError("Missing name")
            const time = countdownTime(args)
            if (!time) throw new ToolError("Give duration (e.g. 10) or until (e.g. 10:30)")
            if (args.background) await loadMedia(ctx)
            const background = args.background ? countdownBackground(ctx, args.background) : null
            // checked before anything is saved
            const playlist = args.playlist ? findDoc(ctx, "project", args.playlist, "playlist") : null

            const look = textLook(ctx)
            const lines = splitSlides(String(args.text || "")).flat()
            const items: any[] = [{ ...makeTimerItem(look.textStyle, lines.length > 0), timer: { id: uid(), name, ...time } }]
            if (lines.length) items.unshift({ ...makeItem(look, lines), style: TITLE_STYLE })

            const slideId = uid()
            const mediaId = uid()
            const layoutId = uid()
            const ref: any = { id: slideId }
            setAutoStart(ref, time.type, uid())
            if (args.go_next) ref.actions.nextAfterMedia = true
            if (background) ref.background = mediaId

            const id = uid()
            const now = Date.now()
            save(ctx, "show", id, 0, [
                { p: ["name"], v: name },
                { p: ["category"], v: null },
                // no template: it would move the text onto the timer
                { p: ["settings"], v: { activeLayout: layoutId, template: null } },
                { p: ["timestamps"], v: { created: now, modified: now, used: null } },
                { p: ["quickAccess"], v: {} },
                { p: ["meta"], v: { title: name } },
                { p: ["slides"], v: { [slideId]: { group: name, color: "#f5a525", settings: {}, notes: "", items } } },
                { p: ["layouts"], v: { [layoutId]: { name: "Default", notes: "", slides: [ref] } } },
                { p: ["media"], v: background ? { [mediaId]: background } : {} }
            ])
            const result: any = countdownResult(id, ctx.store.get("show", id)!.doc)

            if (playlist) {
                const list = [...(playlist.doc.shows || [])]
                const at = args.position === undefined ? list.length : Math.max(0, Math.min(Number(args.position) || 0, list.length))
                list.splice(at, 0, { id })
                save(ctx, "project", playlist.id, playlist.version, [
                    { p: ["shows"], v: list },
                    { p: ["modified"], v: now }
                ])
                result.playlist = { id: playlist.id, name: playlist.doc.name, index: at }
            }
            return result
        }
    },
    {
        name: "update_countdown",
        title: "Change countdown",
        description: "Changes the time of a countdown, the text above it, what happens at zero, or its background. If its slide is on the screen right now, computers may show the change only after the slide changes.",
        write: true,
        inputSchema: obj(
            {
                countdown: { type: "string", description: "countdown name or id" },
                duration: { type: "string", description: "minutes (10), minutes and seconds (5:30) or hours (1:15:00)" },
                until: { type: "string", description: "time of day, 24 hours, e.g. 10:30 (instead of duration)" },
                text: { type: "string", description: "text above the timer; empty removes it" },
                go_next: { ...bool, description: "at zero go to the next slide or playlist item" },
                background: { type: "string", description: "picture or video from list_media; empty removes it" }
            },
            ["countdown"]
        ),
        run: async (args, ctx) => {
            const time = countdownTime(args)
            if (!time && args.text === undefined && args.go_next === undefined && args.background === undefined) throw new ToolError("Nothing to change")
            if (args.background) await loadMedia(ctx)
            const background = args.background ? countdownBackground(ctx, args.background) : null

            const s = findDoc(ctx, "show", args.countdown, "countdown")
            const show = clone(s.doc)
            const slideId = countdownSlide(show)
            if (!slideId) throw new ToolError(`"${show.name}" has no countdown timer`)

            const ops: Op[] = []
            const slide = show.slides[slideId]
            const item = timerItem(slide)
            if (args.text !== undefined) {
                const lines = splitSlides(String(args.text)).flat()
                const old = slide.items.find((i: any) => (!i.type || i.type === "text") && Array.isArray(i.lines))
                const others = slide.items.filter((i: any) => i !== old)
                const look = textLook(ctx)
                slide.items = lines.length ? [old ? makeItem(look, lines, old) : { ...makeItem(look, lines), style: TITLE_STYLE }, ...others] : others
                placeTimer(item, lines.length > 0)
            }
            if (time) {
                const { start: _s, end: _e, time: _t, event: _v, startDynamic: _sd, endDynamic: _ed, pco: _p, ...rest } = item.timer || {}
                // a new id, or computers that know this timer keep the old time (see countdown.ts)
                item.timer = { name: show.name, ...rest, ...time, id: uid() }
                delete item.timerId
            }
            if (time || args.text !== undefined) ops.push({ p: ["slides", slideId], v: slide })
            const mediaId = uid()
            if (background) ops.push({ p: ["media", mediaId], v: background })
            updateSlideRefs(show, slideId, (ref) => {
                if (time) setAutoStart(ref, time.type, uid())
                if (args.go_next !== undefined) {
                    ref.actions = { ...(ref.actions || {}) }
                    if (args.go_next) ref.actions.nextAfterMedia = true
                    else delete ref.actions.nextAfterMedia
                }
                if (background) ref.background = mediaId
                else if (args.background !== undefined) delete ref.background
            })
            Object.entries(show.layouts || {}).forEach(([id, layout]) => ops.push({ p: ["layouts", id], v: layout }))
            save(ctx, "show", s.id, s.version, [...ops, touchShow()])
            return countdownResult(s.id, ctx.store.get("show", s.id)!.doc)
        }
    },
    {
        name: "check_slides",
        title: "Check slides",
        description: "Checks the slides of a playlist (every song in the arrangement chosen for it) or of one song: empty slides, too many lines, long lines, extra spaces, words that mix Latin and Cyrillic letters, repeated slides, groups left out, missing songs and media that is not in NT Cloud. Also returns the text of every slide, so you can proofread it yourself.",
        inputSchema: obj({ playlist: str, song: str, arrangement: str, max_lines: { ...int, description: "default 4" }, max_chars: { ...int, description: "default 42" }, include_text: { ...bool, description: "default true" } }),
        run: async (args, ctx) => {
            const limits = { lines: Number(args.max_lines) || 4, chars: Number(args.max_chars) || 42 }
            const withText = args.include_text !== false
            const report: any[] = []
            const general: string[] = []
            if (args.playlist) {
                const p = findDoc(ctx, "project", args.playlist, "playlist")
                for (const [index, item] of (p.doc.shows || []).entries()) {
                    const type = item.type || "show"
                    if (type !== "show") continue
                    const show = ctx.store.get("show", item.id)?.doc
                    if (!show) {
                        general.push(`item ${index}: the song is missing from the library`)
                        continue
                    }
                    const result: any = checkSong(item.id, show, item.layout, limits)
                    await checkMediaPaths(ctx, show, show.name, result.issues)
                    report.push({ index, ...result })
                }
                await checkMediaPaths(
                    ctx,
                    (p.doc.shows || []).filter((i: any) => i.type && i.type !== "section"),
                    "playlist",
                    general
                )
            } else if (args.song) {
                const s = findDoc(ctx, "show", args.song, "song")
                const result: any = checkSong(s.id, s.doc, findLayout(s.doc, args.arrangement) || undefined, limits)
                await checkMediaPaths(ctx, s.doc, s.doc.name, result.issues)
                report.push(result)
            } else throw new ToolError("Give a playlist or a song")
            if (!withText) report.forEach((r) => delete r.slides)
            const total = general.length + report.reduce((n, r) => n + r.issues.length, 0)
            return { issues: total, general: general.length ? general : undefined, songs: report }
        }
    },
    {
        name: "list_media",
        title: "List media",
        description: "Video, picture and audio files in NT Cloud (also those no song or playlist uses yet), with their ntcloud:// path for add_to_playlist.",
        inputSchema: obj({ query: str, type: { type: "string", enum: ["video", "image", "audio"] }, limit: { ...int, description: "default 50" } }),
        run: async (args, ctx) => {
            await loadMedia(ctx)
            const wanted = norm(args.query)
            return allMedia(ctx)
                .filter((f) => (!wanted || norm(f.name).includes(wanted)) && (!args.type || f.type === args.type))
                .slice(0, Math.min(Number(args.limit) || 50, 300))
                .map((f) => ({ name: f.name, type: f.type, path: f.path, sizeMB: f.size ? Math.round(f.size / 1e5) / 10 : undefined, usedIn: [...f.usedIn].slice(0, 5) }))
        }
    },
    {
        name: "upload_media",
        title: "Upload media",
        description: `Puts a picture, video or audio file into NT Cloud, from an https link (a direct link to the file, or a Google Drive link open to anyone who has it) or from base64 data (small files only). Optionally adds it to the end of a playlist. Computers running NT Show download it when they sync. Up to ${MAX_UPLOAD_MB} MB by link, ${MAX_BASE64_MB} MB as base64. A bigger file that has no link: start_media_upload.`,
        write: true,
        inputSchema: obj(
            {
                url: { type: "string", description: "https link to the file itself (not a web page)" },
                data_base64: { type: "string", description: "the file as base64 (instead of url)" },
                name: { type: "string", description: "file name with extension, like Фон Рождество.jpg. Default: from the link" },
                playlist: { type: "string", description: "playlist name or id to add the file to (optional)" },
                loop: bool,
                muted: bool
            },
            []
        ),
        run: async (args, ctx) => {
            const { name, stored } = await storeUpload(ctx, args)
            return mediaResult(ctx, args, name, stored)
        }
    },
    {
        name: "start_media_upload",
        title: "Start uploading a big file",
        description: `Uploads a picture, video or audio file from the computer you run commands on, up to ${MAX_UPLOAD_MB} MB, when there is no link for upload_media. Returns a ready shell command (curl) that sends the file in parts; the address in it is secret and works for one day. Then call finish_media_upload.`,
        write: true,
        inputSchema: obj({ name: { type: "string", description: "file name with extension, like Видео.mp4" }, size: { ...int, description: "exact file size in bytes" } }, ["name", "size"]),
        run: async (args, ctx) => {
            const name = safeFileName(String(args.name || ""))
            if (!mediaType(name)) throw new ToolError(`"${name}" is not a picture, video or audio file (by its extension). Give a name with the right extension.`)
            const size = Number(args.size)
            if (!Number.isInteger(size) || size < 1) throw new ToolError("Give the exact file size in bytes (size)")
            if (size > MAX_UPLOAD_MB * 1e6) throw new ToolError(`The file is bigger than ${MAX_UPLOAD_MB} MB: add it in NT Show on a computer`)
            const upload = await ctx.store.startUpload(name, typeByName(name), size)
            return {
                upload: upload.id,
                parts: upload.parts,
                part_size: upload.partSize,
                upload_url: upload.url,
                command: uploadCommand(upload.url, upload),
                next: "Put the real path into FILE and run the command (it sends part N with PUT to upload_url/N), then call finish_media_upload with this upload."
            }
        }
    },
    {
        name: "finish_media_upload",
        title: "Finish uploading a big file",
        description: "Puts the parts sent after start_media_upload together into a file in NT Cloud. Optionally adds it to the end of a playlist. Safe to call again if the answer did not come.",
        write: true,
        inputSchema: obj({ upload: { type: "string", description: "upload from start_media_upload" }, playlist: { type: "string", description: "playlist name or id to add the file to (optional)" }, loop: bool, muted: bool }, ["upload"]),
        run: async (args, ctx) => {
            const done = await ctx.store.finishUpload(String(args.upload || ""))
            if ("error" in done) throw new ToolError(done.error)
            return mediaResult(ctx, args, done.name, done.stored, done.repeated)
        }
    },
    {
        name: "import_presentation",
        title: "Import PowerPoint",
        description: `Turns a PowerPoint file (.pptx) into slides with editable text, keeping fonts, colors, positions, pictures, notes and hidden slides. Give an https link to the file (for Google Slides: https://docs.google.com/presentation/d/<id>/export/pptx) or base64 data. Optionally adds the new presentation to the end of a playlist. A computer running NT Show does the import: if none is online, it starts when NT Show is opened (within 14 days). Check the result with list_imports. Each call makes a new presentation, so don't send the same file twice. All slides are one group: to change the text, use the editor in NT Show, because set_group_text rewrites every slide and joins its text boxes. Up to ${MAX_POWERPOINT_MB} MB by link, ${MAX_BASE64_MB} MB as base64.`,
        write: true,
        inputSchema: obj(
            {
                url: { type: "string", description: "https link to the .pptx file itself (not a web page)" },
                data_base64: { type: "string", description: "the file as base64 (instead of url)" },
                name: { type: "string", description: "file name, like Проповедь.pptx: the presentation gets this name. Default: from the link" },
                playlist: { type: "string", description: "playlist name or id to add the presentation to (optional)" }
            },
            []
        ),
        run: async (args, ctx) => {
            // checked first: a wrong playlist should not leave a file in the cloud
            const target = args.playlist ? findDoc(ctx, "project", args.playlist, "playlist") : null
            const playlist = target ? { id: target.id, name: String(target.doc.name || "") } : undefined
            const { name, stored } = await storeUpload(ctx, args, POWERPOINT_FILE)
            const queued = await ctx.store.queueImport({ sha: stored.sha, name, format: "powerpoint", size: stored.size, playlist })
            return {
                importId: queued.id,
                name,
                sizeMB: Math.round(stored.size / 1e5) / 10,
                playlist,
                status: "waiting",
                computersOnline: queued.computers,
                note: queued.computers ? "NT Show on a computer is importing it now: check list_imports in about half a minute." : "No computer with NT Show is online: the import starts when NT Show is opened. Tell the person."
            }
        }
    },
    {
        name: "list_imports",
        title: "List imports",
        description: "What became of the files sent to NT Show for import (import_presentation and the Telegram bot), newest first: waiting (no computer took it yet), importing, done (with the new presentations), failed (with the reason) or expired (nobody opened NT Show for 14 days).",
        inputSchema: obj({ id: { type: "string", description: "importId from import_presentation: only this one" }, limit: { ...int, description: "default 10" } }),
        run: async (args, ctx) => {
            const all = await ctx.store.imports(args.id ? 200 : Math.max(1, Math.min(Number(args.limit) || 10, 50)))
            const wanted = args.id ? all.filter((i) => i.id === String(args.id).trim()) : all
            if (args.id && !wanted.length) throw new ToolError(`No import "${args.id}"`)
            const songs = ctx.store.list("show").sort((a, b) => b.updatedAt - a.updatedAt)
            return wanted.map((i) => ({
                id: i.id,
                name: i.name,
                format: i.format,
                status: i.status,
                sent: new Date(i.createdAt).toISOString(),
                computer: i.computer,
                playlist: i.result?.playlist || (i.status === "waiting" || i.status === "importing" ? i.playlist : undefined),
                // no songId yet: the computer is still sending it to the cloud
                presentations: i.result?.ok ? (i.result.shows || []).map((s) => ({ name: s.name, slides: s.slides, songId: songs.find((song) => song.name === s.name)?.id })) : undefined,
                newPlaylists: i.result?.playlists?.length ? i.result.playlists : undefined,
                error: i.status === "failed" ? IMPORT_ERRORS[i.result?.error || ""] || i.result?.error || "unknown error" : undefined
            }))
        }
    },
    {
        name: "list_macros",
        title: "List macros, templates and overlays",
        description: "Macros (actions), slide templates and overlays of NT Show. The list comes from a Mac that runs NT Show and is kept in NT Cloud, so it works when no Mac is on.",
        inputSchema: obj({}),
        run: (_args, ctx) => {
            const catalog = ctx.store.catalog()
            if (!catalog) return { macros: [], note: "No list yet: open NT Show connected to NT Cloud on a Mac once." }
            return { macros: catalog.actions || [], templates: catalog.templates || [], overlays: catalog.overlays || [], from: catalog.device, updated: catalog.updatedAt ? new Date(catalog.updatedAt).toISOString() : undefined }
        }
    }
]

export function toolList() {
    return TOOLS.map(({ name, title, description, inputSchema, write }) => ({ name, title, description, inputSchema, annotations: { title, readOnlyHint: !write, destructiveHint: false, openWorldHint: false } }))
}

export async function runTool(name: string, args: unknown, store: AgentStore, member: AgentMember): Promise<ToolResult> {
    const tool = TOOLS.find((t) => t.name === name)
    if (!tool) return { text: `Unknown tool ${name}`, isError: true }
    if (tool.write && member.role === "viewer") return { text: "This connection is read only (viewer). Connect with an editor invite code to make changes.", isError: true }
    try {
        const result = await tool.run(args && typeof args === "object" ? args : {}, { store, member })
        return { text: typeof result === "string" ? result : JSON.stringify(result, null, 1) }
    } catch (err) {
        if (err instanceof ToolError) return { text: err.message, isError: true }
        console.error("agent tool", name, err)
        return { text: "Error: " + (err instanceof Error ? err.message : String(err)), isError: true }
    }
}
