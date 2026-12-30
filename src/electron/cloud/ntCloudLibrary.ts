// NT Cloud: the "NT Cloud" folder of the media library. Normal files with normal names in a normal folder,
// so everything that works with folders (search, music, the phone) works with them, also without internet.

import { app } from "electron"
import fs from "fs"
import path from "path"
import type { NtLibraryResult, NtLibraryTransfer } from "../../types/NtCloud"
import { getNtMediaFolder, ntMediaDownload, ntMediaHash } from "./ntCloudMedia"

const isSha = (sha: unknown): sha is string => typeof sha === "string" && /^[a-f0-9]{64}$/.test(sha)
/** one part of a path, made by safeName() */
const isName = (name: unknown): name is string => typeof name === "string" && !!name && name === path.basename(name) && !/^\.+$|[/\\:]/.test(name)

export function getNtLibraryFolder(churchId: string, type: "media" | "audio") {
    return path.join(app.getPath("userData"), "NT Cloud", churchId, type === "audio" ? "Audio" : "Media")
}

// one at a time, so two files with the same name can't get the same path
let queue: Promise<unknown> = Promise.resolve()
export function ntLibraryAdd(data: NtLibraryTransfer): Promise<NtLibraryResult> {
    const result = queue
        .then(() => add(data))
        .catch((err): NtLibraryResult => {
            console.error("NT Cloud library:", err?.message || err)
            return { ok: false, error: String(err?.message || err), status: err?.code === "ENOSPC" ? 507 : undefined }
        })
    queue = result
    return result
}

async function add({ url, token, sha, name, churchId, type, subfolder, source }: NtLibraryTransfer): Promise<NtLibraryResult> {
    if (!isSha(sha) || !isName(name) || !isName(churchId) || (subfolder && !isName(subfolder))) return { ok: false, error: "Invalid file" }

    const folder = getNtLibraryFolder(churchId, type)
    const target = path.join(folder, subfolder)
    await fs.promises.mkdir(target, { recursive: true })

    if (source) {
        // no need to load it again, if it is still the same file
        const own = await place(source, target, name, folder, sha, false).catch(() => null)
        if (own) return done(folder, own)
    }

    const cached = await getCached(url, token, sha, name)
    if (!cached.ok || !cached.path) return cached
    const added = await place(cached.path, target, name, folder, sha, true)
    if (!added) return { ok: false, error: "The file is damaged" }
    return done(folder, added)
}

async function done(folder: string, filePath: string): Promise<NtLibraryResult> {
    const { size, mtimeMs } = await fs.promises.stat(filePath)
    return { ok: true, folder, file: { path: filePath, size, modified: Math.floor(mtimeMs) } }
}

/** the file in the folder where files of songs are loaded to */
async function getCached(url: string, token: string, sha: string, name: string) {
    const folder = path.join(getNtMediaFolder(), sha)
    // a song may have loaded it with another name
    const names = (await fs.promises.readdir(folder).catch(() => [] as string[])).filter((a) => !a.endsWith(".part"))
    const filePath = path.join(folder, names[0] || name)
    return { ...(await ntMediaDownload({ url, token, sha, path: filePath })), path: filePath }
}

async function place(from: string, target: string, name: string, folder: string, sha: string, canLink: boolean): Promise<string | null> {
    const { size } = await fs.promises.stat(from)

    // it is there already, maybe with another name
    for (const existing of await listFiles(folder)) {
        const stat = await fs.promises.stat(existing).catch(() => null)
        if (stat?.size === size && (await ntMediaHash({ path: existing })) === sha) return existing
    }

    const { name: base, ext } = path.parse(name)
    let filePath = path.join(target, name)
    for (let i = 2; await exists(filePath); i++) filePath = path.join(target, `${base} (${i})${ext}`)

    await copy(from, filePath, canLink)
    if (!canLink && (await ntMediaHash({ path: filePath })) !== sha) {
        await fs.promises.rm(filePath, { force: true })
        return null
    }
    return filePath
}

/** without using the space on the disk twice, where the system can do that */
async function copy(from: string, to: string, canLink: boolean) {
    const { COPYFILE_EXCL, COPYFILE_FICLONE, COPYFILE_FICLONE_FORCE } = fs.constants
    try {
        return await fs.promises.copyFile(from, to, COPYFILE_EXCL | COPYFILE_FICLONE_FORCE)
    } catch {
        // the disk can't share the content of two files
    }
    if (canLink) {
        try {
            return await fs.promises.link(from, to)
        } catch {
            // no links on this disk
        }
    }
    // a copy that was interrupted must not look like a ready file
    const part = to + ".part"
    try {
        await fs.promises.copyFile(from, part, COPYFILE_FICLONE)
        await fs.promises.rename(part, to)
    } catch (err) {
        await fs.promises.rm(part, { force: true })
        throw err
    }
}

function exists(filePath: string) {
    return fs.promises.access(filePath).then(
        () => true,
        () => false
    )
}

async function listFiles(folder: string): Promise<string[]> {
    const entries = await fs.promises.readdir(folder, { withFileTypes: true }).catch(() => [] as fs.Dirent[])
    const lists = await Promise.all(entries.map((a) => (a.isDirectory() ? listFiles(path.join(folder, a.name)) : a.isFile() && !a.name.endsWith(".part") ? [path.join(folder, a.name)] : [])))
    return lists.flat()
}
