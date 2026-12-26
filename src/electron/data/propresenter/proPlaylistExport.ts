// Export a playlist as a ProPresenter 7 playlist (.proPlaylist): a zip with the playlist itself ("data"),
// one .pro file for every song and, when chosen, the pictures, videos and sounds that are used.
// The counterpart of readProPlaylist in proImport.ts.

import fs from "fs"
import os from "os"
import { basename, extname, join } from "path"
import protobufjs from "protobufjs"
import yazl from "yazl"
import type { ProjectShowRef } from "../../../types/Projects"
import type { Show } from "../../../types/Show"
import { getProtoPath, encodeShowToPro } from "./proEncode"
import { APPLICATION_INFO, buildMediaAction, cssColorToRGBA, getArrangementUUID, proUUID, showToPresentation, toFileURL } from "./proExport"
import { fileURLToLocalPath } from "./proImport"

// playlist items that ProPresenter has too
export const PRO_PLAYLIST_TYPES = ["show", "section", "image", "video", "audio"]

const DEFAULT_HEADER_COLOR = { red: 0.24, green: 0.55, blue: 1, alpha: 1 }

export interface PlaylistExportInput {
    name: string
    items: ProjectShowRef[]
    /** the songs of the playlist by id */
    shows: Record<string, Show>
    includeMedia: boolean
    /** where a file really is on this computer, when the playlist has a path from another one */
    resolvedPaths?: Record<string, string>
}

export type PlaylistEntry = {
    name: string
    content?: Buffer
    filePath?: string
}

/** "Song.pro", never the same name twice (Mac and Windows don't tell upper and lower case apart) */
function uniqueFileName(name: string, used: Set<string>) {
    const safe = name.replace(/[<>:"/\\|?*\x00-\x1F]/g, " ").trim() || "Untitled"
    let result = safe
    for (let i = 2; used.has(result.normalize("NFC").toLowerCase()); i++) result = `${safe} ${i}`
    used.add(result.normalize("NFC").toLowerCase())
    return `${result}.pro`
}

function withResolvedMedia(show: Show, resolved: Record<string, string>): Show {
    const media = Object.fromEntries(Object.entries(show.media || {}).map(([id, value]) => [id, { ...value, path: resolved[value.path || ""] || value.path }]))
    return { ...show, media }
}

/** every file:// address inside a ProPresenter document */
function collectFiles(value: any, files: Set<string>) {
    if (!value || typeof value !== "object" || Buffer.isBuffer(value)) return
    if (typeof value.absoluteString === "string") {
        const path = fileURLToLocalPath(value.absoluteString)
        if (path) files.add(path)
    }
    Object.values(value).forEach((child) => collectFiles(child, files))
}

export async function buildProPlaylist({ name, items, shows, includeMedia, resolvedPaths = {} }: PlaylistExportInput, protoPath = getProtoPath()): Promise<PlaylistEntry[]> {
    const files = new Set<string>()
    const usedNames = new Set<string>()
    const songFiles = new Map<string, string>()
    const songEntries: PlaylistEntry[] = []
    const seed = `playlist-${name}`

    const playlistItems: any[] = []
    for (const [i, item] of items.entries()) {
        const base = {
            uuid: proUUID(`${seed}-${i}-${item.id}`),
            name: item.name || ""
        }
        const type = item.type || "show"

        if (type === "section") {
            playlistItems.push({
                ...base,
                header: {
                    color: cssColorToRGBA(item.color || "") || DEFAULT_HEADER_COLOR
                }
            })
        } else if (type === "show") {
            const original = shows[item.id]
            if (!original) continue

            let fileName = songFiles.get(item.id)
            if (!fileName) {
                // the same song can be in a playlist more than once: one file is enough
                fileName = uniqueFileName(original.name || item.id, usedNames)
                songFiles.set(item.id, fileName)
                const show = withResolvedMedia(original, resolvedPaths)
                songEntries.push({
                    name: fileName,
                    content: await encodeShowToPro(show, item.id, protoPath)
                })
                collectFiles(showToPresentation(show, item.id), files)
            }

            const layoutId = item.layout && original.layouts?.[item.layout] ? item.layout : original.settings?.activeLayout
            playlistItems.push({
                ...base,
                name: original.name || base.name,
                presentation: {
                    documentPath: {
                        absoluteString: toFileURL(join(os.homedir(), "Documents", "ProPresenter", "Libraries", "Default", fileName)),
                        platform: APPLICATION_INFO.platform,
                        local: { root: 10, path: `Libraries/Default/${fileName}` } // ROOT_SHOW: the ProPresenter folder of the computer that opens it
                    },
                    ...(layoutId ? { arrangement: getArrangementUUID(item.id, layoutId) } : {})
                }
            })
        } else if (PRO_PLAYLIST_TYPES.includes(type)) {
            const path = resolvedPaths[item.id] || item.id
            const loop = item.loop ?? item.repeat ?? false
            const cue = {
                uuid: proUUID(`${seed}-${i}-cue`),
                name: base.name || basename(path, extname(path)),
                actions: [buildMediaAction({ path, type, loop }, `${seed}-${i}-media`)],
                isEnabled: true
            }
            playlistItems.push({ ...base, name: cue.name, cue })
            collectFiles(cue, files)
        }
    }

    const root = await protobufjs.load(join(protoPath, "..", "playlistDocument.proto"))
    const PlaylistDocument = root.lookupType("rv.data.PlaylistDocument")
    const document = PlaylistDocument.fromObject({
        applicationInfo: APPLICATION_INFO,
        type: 1, // TYPE_PRESENTATION
        rootNode: {
            uuid: proUUID(`${seed}-root`),
            name: "PLAYLIST",
            type: 4, // TYPE_ROOT
            playlists: {
                playlists: [
                    {
                        uuid: proUUID(seed),
                        name,
                        type: 1,
                        items: { items: playlistItems }
                    }
                ]
            }
        }
    })

    const mediaEntries = includeMedia ? [...files].filter(isFile).map((filePath) => ({ name: filePath.replace(/\\/g, "/"), filePath })) : []
    return [
        {
            name: "data",
            content: Buffer.from(PlaylistDocument.encode(document).finish())
        },
        ...songEntries,
        ...mediaEntries
    ]
}

function isFile(path: string) {
    try {
        return fs.statSync(path).isFile()
    } catch {
        return false
    }
}

/** Writes the zip. Media is stored under its full path, the way ProPresenter does it. */
export function writeProPlaylist(entries: PlaylistEntry[], outputPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
        const zip = new yazl.ZipFile()
        const output = fs.createWriteStream(outputPath)

        const fail = (err: Error) => {
            output.destroy()
            fs.rm(outputPath, { force: true }, () => reject(err))
        }
        zip.on("error", fail)
        output.on("error", fail)
        output.on("close", () => resolve())
        zip.outputStream.pipe(output)

        entries.forEach(({ name, content, filePath }) => {
            if (content) return zip.addBuffer(content, name, { compress: false })
            if (!filePath) return

            // yazl refuses full paths: add the file under a neutral name and set the real one before it is written
            // (addFile reads the file's size first, so nothing has been written yet)
            zip.addFile(filePath, "media", { compress: false })
            const added = (zip as any).entries.at(-1)
            added.utf8FileName = Buffer.from(name, "utf8")
        })
        zip.end()
    })
}
