// NT Cloud: sends the pictures, videos and audio of songs and playlists to the cloud, and loads
// the ones that other computers added.
//
// - songs and playlists keep normal paths on this computer; toCloudDoc() writes the paths of sent files
//   as ntcloud://… before a document is compared or sent, fromCloud() turns them into paths here
// - a file that was not sent yet keeps its path in the document; when it is sent, the document changes
//   and is synced again, so others never get a file that is not in the cloud

import { get, writable } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import { ToMain } from "../../../types/IPC/ToMain"
import type { NtMediaProgress } from "../../../types/NtCloud"
import { destroyMain, receiveToMain, requestMain } from "../../IPC/main"
import { rtmpStatus } from "../../stores"
import { getFileName, mediaRefresh } from "../../components/helpers/media"
import { countFile } from "./syncStats"
import { getFileType, isLocalMediaPath, parseCloudPath, parseDownloadedPath, replaceTexts, safeName, toCloudPath, type CloudFile } from "./mediaPaths"

interface SentFile extends CloudFile {
    size: number
    modified: number
}

interface MediaState {
    /** files of this computer that are in the cloud, by path */
    files: Record<string, SentFile>
    /** files to send, with the documents that use them */
    pending: Record<string, string[]>
    /** paths of files from other computers */
    wanted: Record<string, true>
    /** files of the "NT Cloud" folder in the media library (see library.ts), by SHA-256 */
    library: Record<string, string>
    /** all documents were searched for files */
    searched?: boolean
}

export interface MediaStatus {
    toSend: number
    toLoad: number
    /** files of songs and playlists that are in the cloud */
    files: number
    progress: NtMediaProgress | null
    error: "" | "disk" | "failed"
    /** downloaded files on this computer */
    size: number
}

/** "library": the "NT Cloud" folder in the media library (see library.ts) */
export type MediaSkip = "video" | "image" | "audio" | "library"

interface Connection {
    url: string
    token: string
    churchId: string
    canSend: boolean
}

const EMPTY_STATUS: MediaStatus = { toSend: 0, toLoad: 0, files: 0, progress: null, error: "", size: 0 }
export const ntCloudMedia = writable<MediaStatus>({ ...EMPTY_STATUS })

const STATE_KEY = "ntCloud.media."
/** a big video can take hours */
const TRANSFER_TIMEOUT = 24 * 60 * 60 * 1000
const DOWNLOADS_AT_ONCE = 2

let connection: Connection | null = null
let enabled = false
/** what this computer does not send or load */
let skipped: MediaSkip[] = []
let folder = ""
let state: MediaState = { files: {}, pending: {}, wanted: {}, library: {} }
/** files that exist on this computer, by cloud path */
const here = new Map<string, string>()
/** paths from other computers or deleted files: not here */
const missing = new Set<string>()
const loaded = new Set<string>()
/** paths another computer wrote and is sending now: a file with the same path here may be a different one */
const foreign = new Set<string>()
let onSent: (docKeys: string[] | null) => void = () => null
let progressListener = ""

export async function startMedia(newConnection: Connection, isEnabled: boolean, whenSent: (docKeys: string[] | null) => void) {
    stopMedia()
    const current = newConnection
    connection = current
    enabled = isEnabled
    onSent = whenSent

    try {
        state = { files: {}, pending: {}, wanted: {}, library: {}, ...JSON.parse(localStorage.getItem(STATE_KEY + connection.churchId) || "{}") }
    } catch {
        state = { files: {}, pending: {}, wanted: {}, library: {} }
    }

    const disk = await requestMain(Main.NT_MEDIA_STATUS)
    const info = (await requestMain(Main.NT_MEDIA_INFO, { paths: [...Object.keys(state.files), ...Object.keys(state.wanted)] }, undefined, 60000)) || []
    // stopped or started again meanwhile
    if (connection !== current) return

    folder = disk?.folder || ""
    const existing = new Map(info.map((a) => [a.path, a]))
    const libraryPaths = new Set(Object.values(state.library))
    Object.entries(state.files).forEach(([path, file]) => {
        const now = existing.get(path)
        if (!now) return
        // songs from other computers keep their own copy: the one in the library can be deleted by hand
        if (!libraryPaths.has(path)) here.set(toCloudPath(file), path)
        // the file was replaced by another one with the same name: send it again
        if (now.size !== file.size || now.modified !== file.modified) state.pending[path] = state.pending[path] || []
    })
    Object.keys(state.wanted).forEach((path) => existing.has(path) && loaded.add(path))

    progressListener = receiveToMain(ToMain.NT_MEDIA_PROGRESS, (progress) => ntCloudMedia.update((a) => ({ ...a, progress })))
    ntCloudMedia.update((a) => ({ ...a, size: disk?.size || 0 }))
    updateStatus()
}

export function stopMedia() {
    if (storeTimer) writeState()
    connection = null
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = null
    retryDelay = 30000
    if (progressListener) destroyMain(progressListener)
    progressListener = ""
    here.clear()
    missing.clear()
    loaded.clear()
    foreign.clear()
    ntCloudMedia.set({ ...EMPTY_STATUS })
}

export function forgetMedia(churchId: string) {
    localStorage.removeItem(STATE_KEY + churchId)
}

export function setMediaEnabled(value: boolean) {
    enabled = value
    updateStatus()
    runTransfers()
}

export function setMediaSkip(value: MediaSkip[]) {
    skipped = value
    updateStatus()
    runTransfers()
}
/** PDF and other files are always synced */
export function isTypeSynced(path: string) {
    const type = getFileType(path)
    return !type || !skipped.includes(type)
}

export function isSearchNeeded() {
    return !!connection?.canSend && !state.searched
}
export function setSearched() {
    state.searched = true
    storeState()
}
export function resetSearch() {
    state.searched = false
    storeState()
}

let storeTimer: ReturnType<typeof setTimeout> | null = null
function storeState() {
    if (storeTimer || !connection) return
    storeTimer = setTimeout(writeState, 500)
}
function writeState() {
    if (storeTimer) clearTimeout(storeTimer)
    storeTimer = null
    if (!connection) return
    try {
        localStorage.setItem(STATE_KEY + connection.churchId, JSON.stringify(state))
    } catch (err) {
        console.error("NT Cloud: could not store the list of files", err)
    }
}

// PATHS

/** the document as it is kept in the cloud; its files that were not sent yet are added to the queue */
export function toCloudDoc<T>(doc: T, docKey: string): T {
    if (!connection) return doc
    return replaceTexts(doc, (text) => {
        // a file that was loaded from another church is not in this cloud yet
        const file = state.files[text] || (state.wanted[text] ? parseDownloadedPath(text) : null)
        if (file) return toCloudPath(file)
        if (isLocalMediaPath(text)) offer(text, docKey)
        return text
    })
}

/** paths on this computer; files that are not here yet are loaded */
export function fromCloud<T>(value: T): T {
    return replaceTexts(value, (text) => {
        const file = parseCloudPath(text)
        if (!file || !folder) return text

        // the name has to be the same: another one would be sent back as a change
        const ownPath = here.get(toCloudPath(file))
        if (ownPath) return ownPath

        const separator = folder.includes("\\") ? "\\" : "/"
        const path = [folder, file.sha, file.name].join(separator)
        if (!state.wanted[path]) {
            state.wanted[path] = true
            storeState()
        }
        if (!loaded.has(path)) scheduleTransfers()
        return path
    })
}

/** call it before changes from another computer are applied */
export function addForeignPaths(value: unknown) {
    replaceTexts(value, (text) => {
        if (isLocalMediaPath(text) && !state.files[text] && !state.pending[text]) foreign.add(text)
        return text
    })
}

function offer(path: string, docKey: string) {
    if (!connection?.canSend || missing.has(path) || foreign.has(path)) return
    const docs = state.pending[path] || []
    if (state.pending[path] && docs.includes(docKey)) return
    state.pending[path] = [...docs, docKey]
    storeState()
    scheduleTransfers()
}

function toLoad() {
    return Object.keys(state.wanted).filter((path) => !loaded.has(path) && isTypeSynced(path))
}
function toSend() {
    return Object.keys(state.pending).filter(isTypeSynced)
}

function updateStatus() {
    const files = new Set([...Object.values(state.files).map((a) => a.sha), ...Object.keys(state.wanted).map((path) => parseDownloadedPath(path)?.sha)])
    ntCloudMedia.update((a) => ({ ...a, files: files.size, toSend: connection?.canSend ? toSend().length : 0, toLoad: toLoad().length }))
}

// LIBRARY (see library.ts)

/** where a file of the cloud is in the media library, and where else it is on this computer */
export function getLibraryPlace(sha: string) {
    const path = state.library[sha] || ""
    const source = Object.keys(state.files).find((a) => a !== path && state.files[a].sha === sha)
    return { path, source }
}

/** the file is known to be in the cloud, so a song or playlist that uses it here can be synced at once */
export function setLibraryFile(path: string, file: SentFile) {
    state.library[file.sha] = path
    state.files[path] = file
    ntCloudMedia.update((a) => ({ ...a, error: "", progress: null }))
    storeState()
    updateStatus()
}

export function isLoadingFiles() {
    return loading
}

// TRANSFERS

let scheduled: ReturnType<typeof setTimeout> | null = null
function scheduleTransfers() {
    if (scheduled) return
    scheduled = setTimeout(() => {
        scheduled = null
        updateStatus()
        runTransfers()
    }, 1000)
}

let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelay = 30000
function retryLater() {
    if (retryTimer) return
    retryTimer = setTimeout(() => {
        retryTimer = null
        runTransfers()
    }, retryDelay)
    retryDelay = Math.min(retryDelay * 2, 10 * 60000)
}

export function runTransfers() {
    if (!connection || !enabled) return
    sendFiles().catch((err) => console.error("NT Cloud:", err))
    loadFiles().catch((err) => console.error("NT Cloud:", err))
}

function isStreaming() {
    return Object.values(get(rtmpStatus)).some((output) => Object.values(output || {}).some((a) => a.state === "live" || a.state === "connecting"))
}

let sending = false
async function sendFiles() {
    if (sending) return
    sending = true
    const current = connection
    let failed = false

    try {
        for (const path of toSend()) {
            if (!current || connection !== current || !enabled || !current.canSend) return
            // turned off meanwhile
            if (!isTypeSynced(path)) continue
            // the stream needs the upload speed
            if (isStreaming()) {
                failed = true
                break
            }

            const info = (await requestMain(Main.NT_MEDIA_INFO, { paths: [path] }, undefined, 60000))?.[0]
            const sha = info ? await requestMain(Main.NT_MEDIA_HASH, { path }, undefined, TRANSFER_TIMEOUT) : ""
            if (connection !== current) return
            if (!info || !sha) {
                missing.add(path)
                delete state.pending[path]
                storeState()
                updateStatus()
                continue
            }

            const result = await requestMain(Main.NT_MEDIA_UPLOAD, { url: current.url, token: current.token, sha, path }, undefined, TRANSFER_TIMEOUT)
            if (connection !== current) return
            if (!result?.ok) {
                failed = true
                setError("failed")
                // without a connection the next files fail too
                if (!result?.status) break
                continue
            }

            // changed while it was sent
            const after = (await requestMain(Main.NT_MEDIA_INFO, { paths: [path] }, undefined, 60000))?.[0]
            if (connection !== current) return
            if (after && (after.size !== info.size || after.modified !== info.modified)) {
                failed = true
                continue
            }

            const isReplaced = !!state.files[path]
            const docKeys = state.pending[path] || []
            state.files[path] = { sha, name: safeName(getFileName(path)), size: info.size, modified: info.modified }
            here.set(toCloudPath(state.files[path]), path)
            delete state.pending[path]
            storeState()
            countFile("out")
            finishTransfer()
            onSent(isReplaced ? null : docKeys)
        }
    } finally {
        sending = false
        // connected again meanwhile
        if (connection !== current) scheduleTransfers()
        else {
            if (failed) retryLater()
            else if (toSend().length) scheduleTransfers()
        }
    }
}

let loading = false
async function loadFiles() {
    if (loading) return
    loading = true
    const current = connection
    let failed = false
    const queue = toLoad()
    const known = new Set(queue)

    const worker = async () => {
        while (queue.length && !failed) {
            if (!current || connection !== current || !enabled) return
            const path = queue.shift()!
            if (!isTypeSynced(path)) continue
            const sha = parseDownloadedPath(path)?.sha || ""
            const result = await requestMain(Main.NT_MEDIA_DOWNLOAD, { url: current.url, token: current.token, sha, path }, undefined, TRANSFER_TIMEOUT)
            if (connection !== current) return
            if (!result?.ok) {
                setError(result?.status === 507 ? "disk" : "failed")
                // one broken file must not stop the others
                if (result?.status === 404) retryLater()
                else failed = true
                continue
            }
            loaded.add(path)
            countFile("in")
            ntCloudMedia.update((a) => ({ ...a, size: a.size + (result.size || 0) }))
            finishTransfer()
            // show it where it is open now
            mediaRefresh.update((a) => a + 1)
        }
    }

    try {
        await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, worker))
    } finally {
        loading = false
        if (connection === current && failed) retryLater()
        else if (connection !== current || toLoad().some((path) => !known.has(path))) scheduleTransfers()
    }
}

export function setError(error: MediaStatus["error"]) {
    ntCloudMedia.update((a) => ({ ...a, error, progress: null }))
}

function finishTransfer() {
    retryDelay = 30000
    ntCloudMedia.update((a) => ({ ...a, error: "", progress: null }))
    updateStatus()
}
