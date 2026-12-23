// NT Show: one list of everything the phone app can put on the screen: pictures, videos and presentations
// from the media library folders (with their subfolders), and presentations from the Downloads folder.

import { app } from "electron"
import { readdir, stat } from "fs/promises"
import path from "path"
import type { NtPhoneFile } from "../../types/NtPhone"
import { imageExtensions, videoExtensions } from "../data/media"

/** what NT Show can turn into slides by itself (not the old .ppt and .key) */
const presentations = ["pdf", "pptx", "pptm"]
const MAX_DEPTH = 6
/** the newest ones are kept */
const MAX_FILES = 3000
/** a library on a slow network drive or a whole disk must not keep the phone waiting */
const MAX_FOLDERS = 2000
const PARALLEL = 32

function getType(name: string): NtPhoneFile["type"] | null {
    const extension = path.extname(name).slice(1).toLowerCase()
    if (presentations.includes(extension)) return "presentation"
    if (videoExtensions.includes(extension)) return "video"
    if (imageExtensions.includes(extension)) return "image"
    return null
}

export async function listPhoneFiles(data: { folders: string[] }): Promise<NtPhoneFile[]> {
    const found = new Map<string, NtPhoneFile["type"]>()
    const visited = new Set<string>()

    async function read(folder: string, depth: number, onlyPresentations: boolean) {
        if (visited.has(folder) || visited.size >= MAX_FOLDERS) return
        visited.add(folder)

        // a folder that was moved or can't be opened is skipped
        const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
        for (const entry of entries) {
            // hidden files, and "~$name.pptx" that PowerPoint keeps next to an open file
            if (entry.name.startsWith(".") || entry.name.startsWith("~$")) continue
            const filePath = path.join(folder, entry.name)
            if (entry.isDirectory()) {
                if (depth < MAX_DEPTH) await read(filePath, depth + 1, onlyPresentations)
                continue
            }
            const type = getType(entry.name)
            if (type && (!onlyPresentations || type === "presentation")) found.set(filePath, type)
        }
    }

    for (const folder of data.folders) await read(folder, 0, false)
    // presentations are usually sent by mail or a messenger and stay there; pictures there are not shown, they may be private
    const downloads = getDownloads()
    if (downloads && !visited.has(downloads)) await read(downloads, MAX_DEPTH, true)

    const files: NtPhoneFile[] = []
    const queue = [...found]
    await Promise.all(
        Array.from({ length: PARALLEL }, async () => {
            for (let next = queue.pop(); next; next = queue.pop()) {
                const [filePath, type] = next
                const stats = await stat(filePath).catch(() => null)
                if (!stats?.isFile()) continue
                files.push({ path: filePath, name: path.basename(filePath), folder: path.basename(path.dirname(filePath)), type, modified: Math.round(stats.mtimeMs) })
            }
        })
    )

    return files.sort((a, b) => b.modified - a.modified || a.path.localeCompare(b.path)).slice(0, MAX_FILES)
}

function getDownloads() {
    try {
        return app.getPath("downloads")
    } catch {
        return ""
    }
}
