// NT Cloud: the "NT Cloud" folder in the media library and in "Audio". It has all pictures, videos and sounds
// of the church's cloud, also those that no song or playlist uses yet. The files are loaded to this computer.
//
// - pictures that only songs and presentations use go into a folder inside: there are a lot of them,
//   and the backgrounds would be lost between them
// - nothing is ever deleted here; a file that the user deletes in the folder comes back

import { Main } from "../../../types/IPC/Main"
import { clearMediaCaches, mediaRefresh } from "../../components/helpers/media"
import { requestMain } from "../../IPC/main"
import { audioFolders, mediaFolders } from "../../stores"
import { audioExtensions, imageExtensions, videoExtensions } from "../../values/extensions"
import { translateText } from "../language"
import { changedFolder } from "../watchedFolders"
import { getLibraryPlace, isLoadingFiles, setError, setLibraryFile } from "./media"
import { safeName } from "./mediaPaths"
import type { LibraryFile } from "./ops"

type LibraryType = "media" | "audio"

interface LibraryOptions {
    connection: { url: string; token: string; churchId: string }
    isEnabled: () => boolean
    addedFolders: () => LibraryType[]
    setAddedFolders: (folders: LibraryType[]) => void
}
type Api = <T = any>(path: string) => Promise<T>

export const LIBRARY_FOLDER_ID = "nt_cloud"
/** several files are often added one after another */
const UPDATE_DELAY = 5000
/** a computer that sends a file only then sends the song that uses it */
const SETTLE_TIME = 2 * 60 * 1000
const RETRY_DELAY = 5 * 60 * 1000
const CHECK_INTERVAL = 60 * 60 * 1000
const TRANSFER_TIMEOUT = 24 * 60 * 60 * 1000

let api: Api | null = null
let options: LibraryOptions | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let timerAt = 0
let running = false
let again = false

export function startLibrary(newApi: Api, newOptions: LibraryOptions) {
    stopLibrary()
    api = newApi
    options = newOptions
}

export function stopLibrary() {
    if (timer) clearTimeout(timer)
    timer = null
    again = false
    api = options = null
}

/** gets the list of files soon and loads the new ones */
export function updateLibrary(delay = UPDATE_DELAY) {
    if (!options) return
    const at = Date.now() + delay
    if (timer) {
        if (timerAt <= at) return
        clearTimeout(timer)
    }
    timerAt = at
    timer = setTimeout(() => {
        timer = null
        loadLibrary().catch((err) => {
            console.error("NT Cloud:", err)
            updateLibrary(RETRY_DELAY)
        })
    }, delay)
}

export function getLibraryType(name: string): "image" | "video" | "audio" | null {
    const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase()
    if (audioExtensions.includes(extension)) return "audio"
    if (videoExtensions.includes(extension)) return "video"
    if (imageExtensions.includes(extension)) return "image"
    return null
}

/** where a file goes; null: nowhere, "wait": not known yet */
export function sortLibraryFile(file: LibraryFile): { type: LibraryType; isSlidePicture: boolean } | "wait" | null {
    const type = getLibraryType(file.name)
    if (!type) return null
    if (type === "image" && !file.usedIn && file.age < SETTLE_TIME) return "wait"
    return { type: type === "audio" ? "audio" : "media", isSlidePicture: type === "image" && file.usedIn === "show" }
}

async function loadLibrary() {
    if (running) {
        again = true
        return
    }
    const current = options
    if (!api || !current?.isEnabled()) return

    running = true
    let nextUpdate = CHECK_INTERVAL
    try {
        const { files } = await api<{ files: LibraryFile[] }>("/api/media")
        if (options !== current) return

        // small files first: most of the folder is there soon
        files.sort((a, b) => a.size - b.size)
        const known = files.map((file) => getLibraryPlace(file.sha).path).filter(Boolean)
        const info = (await requestMain(Main.NT_MEDIA_INFO, { paths: known }, undefined, 60000)) || []
        const existing = new Set(info.map((a) => a.path))

        for (const file of files) {
            const place = sortLibraryFile(file)
            if (!place) continue
            if (place === "wait") {
                nextUpdate = Math.min(nextUpdate, SETTLE_TIME)
                continue
            }

            const { path, source } = getLibraryPlace(file.sha)
            if (path && existing.has(path)) continue

            // the files of songs and playlists are needed first
            while (isLoadingFiles() && options === current) await new Promise((resolve) => setTimeout(resolve, 1000))
            if (options !== current || !current.isEnabled()) return

            const name = safeName(file.name)
            const subfolder = place.isSlidePicture ? safeName(translateText("nt_cloud.library_slides")) : ""
            const result = await requestMain(Main.NT_LIBRARY_ADD, { ...current.connection, sha: file.sha, name, type: place.type, subfolder, source }, undefined, TRANSFER_TIMEOUT)
            if (options !== current) return
            if (!result?.ok || !result.file || !result.folder) {
                nextUpdate = Math.min(nextUpdate, RETRY_DELAY)
                if (result?.status === 507) setError("disk")
                // without a connection or with a full disk the next files fail too
                if (result?.status && result.status !== 507) continue
                break
            }

            setLibraryFile(result.file.path, { sha: file.sha, name, size: result.file.size, modified: result.file.modified })
            showFolder(place.type, result.folder, current)
            showChange(result.folder)
        }
    } finally {
        running = false
        if (options === current) updateLibrary(again ? UPDATE_DELAY : nextUpdate)
        else if (options) updateLibrary()
        again = false
    }
}

// FOLDERS

function showFolder(type: LibraryType, path: string, current: LibraryOptions) {
    const added = current.addedFolders()
    const isAdded = added.includes(type)
    ;(type === "audio" ? audioFolders : mediaFolders).update((a) => {
        // the user has removed it from the list
        if (isAdded && !a[LIBRARY_FOLDER_ID]) return a
        if (a[LIBRARY_FOLDER_ID]?.path === path) return a
        a[LIBRARY_FOLDER_ID] = { name: "NT Cloud", ...a[LIBRARY_FOLDER_ID], icon: "cloud", path, cloud: true }
        return a
    })
    if (!isAdded) current.setAddedFolders([...added, type])
}

/** the files stay on the disk */
export function removeLibraryFolders() {
    ;[mediaFolders, audioFolders].forEach((store) =>
        store.update((a) => {
            delete a[LIBRARY_FOLDER_ID]
            return a
        })
    )
}

let changeTimer: ReturnType<typeof setTimeout> | null = null
const changed = new Set<string>()
/** shows new files where the folder is open, at most every few seconds */
function showChange(path: string) {
    changed.add(path)
    if (changeTimer) return
    changeTimer = setTimeout(() => {
        changeTimer = null
        clearMediaCaches()
        mediaRefresh.update((a) => a + 1)
        changed.forEach((path) => changedFolder.set({ path }))
        changed.clear()
    }, 2000)
}
