// Reading ProPresenter 7 files for import: .pro presentations and .proPlaylist playlists.
// Media and document paths in these files are often stale (another Mac, a moved library),
// so every URL is resolved to a file that exists on this computer where possible.

import fs from "fs"
import os from "os"
import path from "path"
import protobufjs from "protobufjs"
import yauzl from "yauzl"
import { getFixedPictureName } from "../../utils/pictureExtension"

const JSON_OPTIONS: protobufjs.IConversionOptions = { longs: String, enums: String, bytes: String, json: true }

let root: protobufjs.Root | null = null
async function loadRoot(protoDir: string) {
    if (root) return root
    root = await protobufjs.load([path.join(protoDir, "presentation.proto"), path.join(protoDir, "playlistDocument.proto")])
    return root
}

export function getProtoDir() {
    return path.join(__dirname, "..", "..", "..", "..", "public", "proto")
}

// ----- path resolving -----

const ROOT_FOLDERS: Record<string, string> = {
    ROOT_USER_HOME: "",
    ROOT_USER_DOCUMENTS: "Documents",
    ROOT_USER_DOWNLOADS: "Downloads",
    ROOT_USER_MUSIC: "Music",
    ROOT_USER_PICTURES: "Pictures",
    ROOT_USER_VIDEOS: "Movies",
    ROOT_USER_DESKTOP: "Desktop"
}

export interface ResolveContext {
    // folders that may be a ProPresenter workspace (they hold Libraries/, Media/, Playlists/)
    workspaces: string[]
    // extra folders to look for a file by its name
    searchFolders: string[]
    home: string
    // files unpacked from a playlist, by lowercase file name
    knownFiles?: Map<string, string>
    // where pictures without a usable file extension are copied to
    mediaFolder?: string
}

const exists = (p: string) => {
    try {
        return !!p && fs.existsSync(p)
    } catch {
        return false
    }
}

const isDir = (p: string) => {
    try {
        return fs.statSync(p).isDirectory()
    } catch {
        return false
    }
}

function listDirs(folder: string): string[] {
    try {
        return fs
            .readdirSync(folder, { withFileTypes: true })
            .filter((e) => e.isDirectory())
            .map((e) => path.join(folder, e.name))
    } catch {
        return []
    }
}

// ProPresenter keeps its workspaces in Application Support; a file inside Libraries/<library>/ also points at its workspace
export function getResolveContext(filePath: string, home = os.homedir()): ResolveContext {
    const workspaces = new Set<string>()

    // <workspace>/Libraries/<library>/<file>.pro
    let dir = path.dirname(filePath)
    for (let i = 0; i < 4 && dir !== path.dirname(dir); i++) {
        if (path.basename(dir) === "Libraries") workspaces.add(path.dirname(dir))
        if (exists(path.join(dir, "Libraries")) || exists(path.join(dir, "Media"))) workspaces.add(dir)
        dir = path.dirname(dir)
    }

    const appSupport = path.join(home, "Library", "Application Support", "RenewedVision", "ProPresenter")
    listDirs(path.join(appSupport, "UserWorkspaces")).forEach((w) => workspaces.add(w))
    listDirs(path.join(appSupport, "Workspaces")).forEach((w) => workspaces.add(w))
    workspaces.add(path.join(home, "Documents", "ProPresenter"))

    const existing = [...workspaces].filter(isDir)
    const searchFolders = [path.dirname(filePath), path.join(path.dirname(filePath), "Media"), ...existing.map((w) => path.join(w, "Media", "Assets")), ...existing.map((w) => path.join(w, "Media"))].filter(isDir)

    return { workspaces: existing, searchFolders, home }
}

export function fileURLToLocalPath(url: string): string {
    if (!url.startsWith("file://")) return ""
    let p = url.slice("file://".length)
    if (p.startsWith("localhost/")) p = p.slice("localhost".length)
    try {
        p = decodeURIComponent(p)
    } catch {
        // keep raw
    }
    if (/^\/[a-z]:\//i.test(p)) p = p.slice(1)
    return p
}

export function localPathToFileURL(p: string): string {
    const normalized = p.replace(/\\/g, "/")
    const encoded = normalized
        .split("/")
        .map((part, i) => (i === 0 && /^[a-z]:$/i.test(part) ? part : encodeURIComponent(part)))
        .join("/")
    return "file://" + (normalized.startsWith("/") ? "" : "/") + encoded
}

// all places a ProPresenter URL could point to, best first
export function getURLCandidates(url: any, ctx: ResolveContext): string[] {
    const candidates: string[] = []
    const absolute = url?.absoluteString ? fileURLToLocalPath(url.absoluteString) : ""
    if (absolute) candidates.push(absolute)

    const relative: string = url?.local?.path || url?.relativePath || ""
    const rootName: string = url?.local?.root || ""
    if (relative) {
        if (rootName === "ROOT_SHOW" || rootName === "ROOT_CURRENT_RESOURCE") ctx.workspaces.forEach((w) => candidates.push(path.join(w, relative)))
        else if (rootName in ROOT_FOLDERS) candidates.push(path.join(ctx.home, ROOT_FOLDERS[rootName], relative))
        else if (rootName === "ROOT_BOOT_VOLUME") candidates.push(path.join("/", relative))
    }

    const name = path.basename(relative || absolute)
    if (name) {
        const unpacked = ctx.knownFiles?.get(name.normalize("NFC").toLowerCase())
        if (unpacked) candidates.push(unpacked)
        ctx.searchFolders.forEach((f) => candidates.push(path.join(f, name)))
    }

    return [...new Set(candidates)]
}

export function resolveURL(url: any, ctx: ResolveContext): string | null {
    // letters like "ž" can be saved as one or two characters, only a Mac finds the file either way
    const candidates = getURLCandidates(url, ctx).flatMap((candidate) => [...new Set([candidate, candidate.normalize("NFC"), candidate.normalize("NFD")])])
    return candidates.find(exists) || null
}

const isURL = (value: any) => value && typeof value === "object" && !Array.isArray(value) && (typeof value.absoluteString === "string" || (value.local && typeof value.local === "object"))

// the original stays as it is, ProPresenter still uses it
function copyWithExtension(filePath: string, ctx: ResolveContext): string {
    const name = ctx.mediaFolder ? getFixedPictureName(filePath) : ""
    if (!name) return filePath

    const target = path.join(ctx.mediaFolder!, name)
    try {
        fs.mkdirSync(ctx.mediaFolder!, { recursive: true })
        fs.copyFileSync(filePath, target)
        return target
    } catch (err) {
        console.error("Could not copy picture:", err)
        return filePath
    }
}

// rewrite every URL in a decoded document to a file that exists here (when one is found)
export function resolveMediaURLs(doc: any, ctx: ResolveContext, stats = { found: 0, missing: [] as string[] }) {
    const walk = (value: any) => {
        if (!value || typeof value !== "object") return
        if (Array.isArray(value)) return value.forEach(walk)

        for (const key of Object.keys(value)) {
            const child = value[key]
            if (key === "url" && isURL(child)) {
                const found = resolveURL(child, ctx)
                if (found) {
                    child.absoluteString = localPathToFileURL(copyWithExtension(found, ctx))
                    stats.found++
                } else {
                    stats.missing.push(child.absoluteString || child.local?.path || "")
                }
                continue
            }
            walk(child)
        }
    }
    walk(doc)
    return stats
}

// ----- .pro -----

// every imported file has its own folder for its media
const getOwnFolder = (filePath: string, mediaFolder: string) => (mediaFolder ? path.join(mediaFolder, path.basename(filePath, path.extname(filePath))) : "")

export async function decodePresentation(buffer: Buffer, protoDir = getProtoDir()) {
    const r = await loadRoot(protoDir)
    const Presentation = r.lookupType("rv.data.Presentation")
    return Presentation.toObject(Presentation.decode(buffer), JSON_OPTIONS)
}

export async function readProPresentation(filePath: string, buffer?: Buffer, protoDir = getProtoDir(), mediaFolder = "") {
    const doc = await decodePresentation(buffer || fs.readFileSync(filePath), protoDir)
    resolveMediaURLs(doc, { ...getResolveContext(filePath), mediaFolder: getOwnFolder(filePath, mediaFolder) })
    return doc
}

/** a .proBundle is a zip with the presentation and its media, which is unpacked into the media folder */
export async function readProBundle(filePath: string, mediaFolder: string, protoDir = getProtoDir()): Promise<{ name: string; content: any }[]> {
    const folder = getOwnFolder(filePath, mediaFolder)
    const entries = await readZipEntries(filePath, folder)

    const ctx: ResolveContext = { ...getResolveContext(filePath), mediaFolder: folder }
    ctx.knownFiles = new Map(entries.filter((e) => e.savedTo).map((e) => [normalizeName(path.basename(e.name)), e.savedTo!]))

    const presentations: { name: string; content: any }[] = []
    for (const entry of entries) {
        if (entry.savedTo || !entry.name.toLowerCase().endsWith(".pro")) continue
        const content = await decodePresentation(entry.content, protoDir)
        resolveMediaURLs(content, ctx)
        presentations.push({ name: path.basename(entry.name, path.extname(entry.name)), content })
    }
    return presentations
}

// ----- .proPlaylist -----

// a .proPlaylist is a plain zip: "data" (the playlist) and, when exported with them, the .pro files
function getExistingOriginal(name: string, size: number): string {
    if (!path.isAbsolute(name) && !/^[a-zA-Z]:[\\/]/.test(name)) return ""
    for (const candidate of [name, name.normalize("NFD")]) {
        try {
            const stat = fs.statSync(candidate)
            if (stat.isFile() && stat.size === size) return candidate
        } catch {
            // not on this computer
        }
    }
    return ""
}

function readZipEntries(filePath: string, mediaFolder = ""): Promise<{ name: string; content: Buffer; savedTo?: string }[]> {
    return new Promise((resolve, reject) => {
        // ProPresenter stores included media under their full absolute path (which yauzl refuses when it
        // decodes names) and without the UTF-8 flag: read the raw names and decode them as UTF-8 ourselves
        yauzl.open(filePath, { lazyEntries: true, decodeStrings: false }, (err, zipfile) => {
            if (err || !zipfile) return reject(err)
            const entries: { name: string; content: Buffer; savedTo?: string }[] = []
            const usedTargets = new Set<string>()
            zipfile.on("entry", (entry: yauzl.Entry) => {
                const raw = entry.fileName as unknown as Buffer | string
                const name = (Buffer.isBuffer(raw) ? raw.toString("utf8") : raw).normalize("NFC")
                if (/\/$/.test(name)) return zipfile.readEntry()
                const isDocument = name === "data" || name.toLowerCase().endsWith(".pro")

                // media inside the playlist (exported with "include media"): unpack next to other imports
                if (!isDocument) {
                    if (!mediaFolder) return zipfile.readEntry()
                    // the original file is still on this computer: use it, no need to unpack a copy
                    const original = getExistingOriginal(name, entry.uncompressedSize)
                    if (original) {
                        entries.push({ name, content: Buffer.alloc(0), savedTo: original })
                        return zipfile.readEntry()
                    }
                    const safe = name
                        .replace(/\\/g, "/")
                        .split("/")
                        .filter((part) => part && part !== "." && part !== "..")
                    if (!safe.length) return zipfile.readEntry()
                    // an absolute path (ProPresenter's own export) is flattened to the file name
                    const isAbsoluteName = /^([\\/]|[a-zA-Z]:)/.test(name)
                    let target = isAbsoluteName ? path.join(mediaFolder, safe[safe.length - 1]) : path.join(mediaFolder, ...safe)
                    if (isAbsoluteName) {
                        const ext = path.extname(target)
                        for (let i = 2; usedTargets.has(target.toLowerCase()); i++) target = path.join(mediaFolder, `${path.basename(safe[safe.length - 1], ext)} (${i})${ext}`)
                    }
                    usedTargets.add(target.toLowerCase())
                    if (!target.startsWith(mediaFolder)) return zipfile.readEntry()
                    return zipfile.openReadStream(entry, (streamErr, stream) => {
                        if (streamErr || !stream) return zipfile.readEntry()
                        fs.mkdirSync(path.dirname(target), { recursive: true })
                        const out = fs.createWriteStream(target)
                        stream.pipe(out)
                        out.on("close", () => {
                            entries.push({ name, content: Buffer.alloc(0), savedTo: target })
                            zipfile.readEntry()
                        })
                        out.on("error", () => zipfile.readEntry())
                    })
                }

                zipfile.openReadStream(entry, (streamErr, stream) => {
                    if (streamErr || !stream) return zipfile.readEntry()
                    const chunks: Buffer[] = []
                    stream.on("data", (c: Buffer) => chunks.push(c))
                    stream.on("end", () => {
                        entries.push({ name, content: Buffer.concat(chunks) })
                        zipfile.readEntry()
                    })
                    stream.on("error", () => zipfile.readEntry())
                })
            })
            zipfile.on("end", () => resolve(entries))
            zipfile.on("error", reject)
            zipfile.readEntry()
        })
    })
}

export interface ProPlaylistImport {
    playlist: any
    // decoded presentations by playlist item uuid
    presentations: Record<string, { name: string; content: any }>
    missing: string[]
}

const normalizeName = (name: string) => name.normalize("NFC").toLowerCase()

function* playlistItems(node: any): Generator<any> {
    for (const item of node?.items?.items || []) yield item
    for (const child of node?.playlists?.playlists || []) yield* playlistItems(child)
}

function findInLibraries(fileName: string, ctx: ResolveContext): string | null {
    const wanted = normalizeName(fileName)
    for (const workspace of ctx.workspaces) {
        for (const library of listDirs(path.join(workspace, "Libraries"))) {
            try {
                const match = fs.readdirSync(library).find((f) => normalizeName(f) === wanted)
                if (match) return path.join(library, match)
            } catch {
                // unreadable library
            }
        }
    }
    return null
}

// .pro files near the playlist (e.g. Propresenter/Songs next to Propresenter/Playlists), by normalized name
function indexNearbyPresentations(playlistPath: string, levelsUp = 3, maxDepth = 3, maxEntries = 20000): Map<string, string> {
    const index = new Map<string, string>()
    let seen = 0
    const visited = new Set<string>()

    const walk = (folder: string, depth: number) => {
        if (depth > maxDepth || seen > maxEntries || visited.has(folder)) return
        visited.add(folder)
        let entries: fs.Dirent[] = []
        try {
            entries = fs.readdirSync(folder, { withFileTypes: true })
        } catch {
            return
        }
        for (const entry of entries) {
            if (++seen > maxEntries || entry.name.startsWith(".")) continue
            const full = path.join(folder, entry.name)
            if (entry.isDirectory()) walk(full, depth + 1)
            else if (entry.name.toLowerCase().endsWith(".pro")) {
                const key = normalizeName(entry.name)
                if (!index.has(key)) index.set(key, full)
            }
        }
    }

    // closest folders first, so a song next to the playlist wins over one further away
    let folder = path.dirname(playlistPath)
    for (let i = 0; i <= levelsUp; i++) {
        walk(folder, 0)
        const parent = path.dirname(folder)
        if (parent === folder || parent === os.homedir() || parent === path.parse(parent).root) break
        folder = parent
    }
    return index
}

export async function readProPlaylist(filePath: string, protoDir = getProtoDir(), mediaFolder = ""): Promise<ProPlaylistImport | null> {
    const folder = getOwnFolder(filePath, mediaFolder)
    // a .proPlaylist is a zip; ProPresenter's own Playlists/<name> files are the bare "data" document
    const head = Buffer.alloc(2)
    const fd = fs.openSync(filePath, "r")
    fs.readSync(fd, head, 0, 2, 0)
    fs.closeSync(fd)
    const isZipFile = head.toString("latin1") === "PK"
    const entries = isZipFile ? await readZipEntries(filePath, folder) : [{ name: "data", content: fs.readFileSync(filePath) }]
    const data = entries.find((e) => e.name === "data")
    if (!data) return null

    const r = await loadRoot(protoDir)
    const PlaylistDocument = r.lookupType("rv.data.PlaylistDocument")
    const playlist: any = PlaylistDocument.toObject(PlaylistDocument.decode(data.content as Buffer), JSON_OPTIONS)

    const ctx: ResolveContext = { ...getResolveContext(filePath), mediaFolder: folder }
    ctx.knownFiles = new Map()
    const zipped = new Map<string, Buffer>()
    entries.forEach((e) => {
        if (e.savedTo) ctx.knownFiles!.set(normalizeName(path.basename(e.name)), e.savedTo)
        else if (e.name !== "data") zipped.set(normalizeName(path.basename(e.name)), e.content)
    })

    let nearby: Map<string, string> | null = null
    const presentations: ProPlaylistImport["presentations"] = {}
    const missing: string[] = []

    for (const item of playlistItems(playlist.rootNode)) {
        const documentPath = item.presentation?.documentPath
        if (!documentPath) continue

        const candidates = getURLCandidates(documentPath, ctx)
        const fileName = path.basename(candidates[0] || item.name || "")
        const ext = fileName.toLowerCase().endsWith(".pro") ? fileName : `${fileName}.pro`

        let buffer = zipped.get(normalizeName(ext)) || null
        let sourcePath = filePath
        if (!buffer) {
            nearby ||= indexNearbyPresentations(filePath)
            const found = candidates.find(exists) || findInLibraries(ext, ctx) || nearby.get(normalizeName(ext)) || null
            if (found) {
                buffer = fs.readFileSync(found)
                sourcePath = found
            }
        }
        if (!buffer) {
            missing.push(item.name || fileName)
            continue
        }

        try {
            const content = await decodePresentation(buffer, protoDir)
            resolveMediaURLs(content, sourcePath === filePath ? ctx : { ...getResolveContext(sourcePath), knownFiles: ctx.knownFiles, mediaFolder: folder })
            presentations[item.uuid?.string || fileName] = { name: path.basename(ext, ".pro"), content }
        } catch (err) {
            console.error("Could not read playlist presentation:", fileName, err)
            missing.push(item.name || fileName)
        }
    }

    // media cues placed directly in the playlist
    resolveMediaURLs(playlist, ctx)

    return { playlist, presentations, missing }
}
