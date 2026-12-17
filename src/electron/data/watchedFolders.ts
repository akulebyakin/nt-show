// Watches media folders of Google Drive for desktop: tells the app about new files, and loads files
// that are only in the cloud to this computer, so the show does not depend on the internet.

import fs from "fs"
import os from "os"
import path from "path"
import { ToMain } from "../../types/IPC/ToMain"
import type { WatchedFolderStatus } from "../../types/WatchedFolders"
import { sendToMain } from "../IPC/main"
import { getExtension } from "../utils/files"
import { audioExtensions, imageExtensions, videoExtensions } from "./media"

const MEDIA = new Set([...imageExtensions, ...videoExtensions, ...audioExtensions])
const MAX_DEPTH = 8
const MAX_FILES = 20000
/** changes of one copied folder come as many events */
const CHANGE_DELAY = 1500
/** Google Drive may start after the app, and does not always report changes */
const CHECK_INTERVAL = 60 * 1000
/** never fill up the disk of the computer that runs the show */
const MIN_FREE_SPACE = 5 * 1024 * 1024 * 1024

interface FoundFile {
    path: string
    size: number
    id: string
    isCloudOnly: boolean
}

interface WatchedFolder {
    status: WatchedFolderStatus
    /** what was found last, to see if something changed */
    content: string
    waiting: FoundFile[]
    watcher?: fs.FSWatcher
    changeTimer?: NodeJS.Timeout
    isScanning?: boolean
    scanAgain?: boolean
}

const folders = new Map<string, WatchedFolder>()
let interval: NodeJS.Timeout | null = null

export function watchFolders({ paths }: { paths: string[] }) {
    folders.forEach((folder, folderPath) => {
        if (paths.includes(folderPath)) sendStatus(folder)
        else unwatch(folderPath)
    })

    paths.forEach((folderPath) => {
        if (folders.has(folderPath)) return
        folders.set(folderPath, { status: { path: folderPath, found: true, files: 0, waiting: 0 }, content: "", waiting: [] })
        scan(folderPath)
    })

    if (folders.size && !interval) interval = setInterval(() => folders.forEach((_, folderPath) => scan(folderPath)), CHECK_INTERVAL)
    else if (!folders.size && interval) {
        clearInterval(interval)
        interval = null
    }
}

function unwatch(folderPath: string) {
    const folder = folders.get(folderPath)
    folders.delete(folderPath)
    folder?.watcher?.close()
    if (folder?.changeTimer) clearTimeout(folder.changeTimer)
}

function sendStatus(folder: WatchedFolder, isChanged = false) {
    sendToMain(ToMain.WATCHED_FOLDER, { ...folder.status, isChanged })
}

async function scan(folderPath: string) {
    const folder = folders.get(folderPath)
    if (!folder) return
    if (folder.isScanning) {
        folder.scanAgain = true
        return
    }
    folder.isScanning = true

    try {
        const stat = await fs.promises.stat(folderPath).catch(() => null)
        const found = !!stat?.isDirectory()
        const files = found ? await findFiles(folderPath) : []
        // removed meanwhile
        if (folders.get(folderPath) !== folder) return

        if (found) startWatcher(folderPath, folder)
        else {
            folder.watcher?.close()
            folder.watcher = undefined
        }

        // a file that was loaded is the same file
        const content = found + files.map((a) => a.id).join("\n")
        const isChanged = content !== folder.content
        const waiting = files.filter((a) => a.isCloudOnly && !loaded.has(a.id))
        const hasNewStatus = isChanged || waiting.length !== folder.waiting.length

        folder.content = content
        folder.waiting = waiting
        folder.status = { ...folder.status, found, files: files.length, waiting: waiting.length }
        if (!waiting.length) delete folder.status.error
        if (hasNewStatus) sendStatus(folder, isChanged)
        if (waiting.length) loadFiles()
    } catch (err) {
        console.error("Could not read the watched folder:", err)
    } finally {
        folder.isScanning = false
        if (folder.scanAgain) {
            folder.scanAgain = false
            scan(folderPath)
        }
    }
}

function startWatcher(folderPath: string, folder: WatchedFolder) {
    if (folder.watcher) return
    try {
        // on Linux this would watch every file on its own: the regular check has to do
        const watcher = fs.watch(folderPath, { persistent: false, recursive: process.platform !== "linux" }, () => {
            if (folder.changeTimer) clearTimeout(folder.changeTimer)
            folder.changeTimer = setTimeout(() => scan(folderPath), CHANGE_DELAY)
        })
        watcher.on("error", () => {
            // the next check starts it again
            watcher.close()
            if (folder.watcher === watcher) folder.watcher = undefined
        })
        folder.watcher = watcher
    } catch (err) {
        console.error("Could not watch the folder:", err)
    }
}

async function findFiles(folderPath: string, depth = 0, files: FoundFile[] = []): Promise<FoundFile[]> {
    const entries = await fs.promises.readdir(folderPath, { withFileTypes: true }).catch(() => [] as fs.Dirent[])
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
        if (files.length >= MAX_FILES) break
        if (entry.name.startsWith(".")) continue

        const entryPath = path.join(folderPath, entry.name)
        if (entry.isDirectory()) {
            if (depth < MAX_DEPTH) await findFiles(entryPath, depth + 1, files)
            continue
        }
        if (!entry.isFile() || !MEDIA.has(getExtension(entry.name))) continue

        const stat = await fs.promises.stat(entryPath).catch(() => null)
        if (!stat) continue
        // files that are only in Google Drive have a size, but take no space on the disk
        files.push({ path: entryPath, size: stat.size, id: [entryPath, stat.size, Math.floor(stat.mtimeMs)].join("|"), isCloudOnly: stat.size > 0 && stat.blocks === 0 })
    }
    return files
}

// LOAD

/** files that were read once: some small files never take space on the disk */
const loaded = new Set<string>()
let isLoading = false

/** one file after another: Google Drive loads a file when it is read */
async function loadFiles() {
    if (isLoading) return
    isLoading = true
    const failed = new Set<string>()

    try {
        for (;;) {
            const next = [...folders.values()].flatMap((folder) => folder.waiting.map((file) => ({ folder, file }))).find((a) => !failed.has(a.file.id))
            if (!next) return
            const { folder, file } = next

            if (!(await hasSpaceFor(file))) {
                failed.add(file.id)
                if (folder.status.error !== "disk") {
                    folder.status.error = "disk"
                    sendStatus(folder)
                }
                continue
            }

            try {
                await readThrough(file.path)
            } catch (err) {
                // no internet: the next check tries again
                console.error("Could not load the file from Google Drive:", err)
                failed.add(file.id)
                continue
            }

            loaded.add(file.id)
            folder.waiting = folder.waiting.filter((a) => a.id !== file.id)
            folder.status.waiting = folder.waiting.length
            if (!folder.waiting.length) delete folder.status.error
            sendStatus(folder)
        }
    } finally {
        isLoading = false
    }
}

async function hasSpaceFor(file: FoundFile) {
    const disk = await fs.promises.statfs(os.homedir()).catch(() => null)
    return !disk || disk.bavail * disk.bsize - file.size > MIN_FREE_SPACE
}

async function readThrough(filePath: string) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    for await (const _ of fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 }));
}

// GOOGLE DRIVE

/** where Google Drive for desktop keeps its files, empty if it is not installed */
export async function getGoogleDriveFolder(): Promise<string> {
    if (process.platform === "darwin") {
        const root = path.join(os.homedir(), "Library", "CloudStorage")
        const accounts = (await fs.promises.readdir(root).catch(() => [] as string[])).filter((name) => name.startsWith("GoogleDrive-"))
        if (!accounts.length) return ""
        return accounts.length === 1 ? path.join(root, accounts[0]) : root
    }

    if (process.platform === "win32") {
        for (const letter of "GHIJKLMNOPQRSTUVWXYZDEF") {
            for (const name of ["My Drive", "Мой диск"]) {
                const folder = `${letter}:\\${name}`
                if (await fs.promises.stat(folder).catch(() => null)) return folder
            }
        }
    }
    return ""
}
