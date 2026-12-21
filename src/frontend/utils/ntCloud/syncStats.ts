// NT Show: how much the last NT Cloud sync changed.
//
// A sync starts when this computer connects to the church. It has two parts:
// - "first": catching up after the connection (changes made elsewhere while this computer was off,
//   changes made here offline, and the pictures and videos they use), until everything is sent and loaded
// - "live": the changes that come and go one by one after that
// The numbers are kept after a restart, so the last sync can be seen before the next one starts.

import { writable } from "svelte/store"
import type { DocKind } from "./ops"

export interface SyncCounts {
    /** changes that came from other computers / were sent from here */
    changesIn: number
    changesOut: number
    /** songs, playlists and folders that changed ("kind:id") */
    recordsIn: string[]
    recordsOut: string[]
    /** pictures, videos and audio */
    filesIn: number
    filesOut: number
}

export interface SyncStats {
    /** when the sync started (connected) */
    at: number
    /** when catching up was done */
    doneAt?: number
    first: SyncCounts
    live: SyncCounts
}

const STORAGE_KEY = "ntCloud.syncStats."

export function emptyCounts(): SyncCounts {
    return {
        changesIn: 0,
        changesOut: 0,
        recordsIn: [],
        recordsOut: [],
        filesIn: 0,
        filesOut: 0
    }
}

export const ntCloudSyncStats = writable<SyncStats | null>(null)

let churchId = ""
let current: SyncStats | null = null
let reconciled = false
let saveTimer: ReturnType<typeof setTimeout> | null = null

/** shows the last sync of this church (from an earlier start of the app) */
export function loadSyncStats(church: string) {
    churchId = church
    reconciled = false
    current = null
    try {
        current = JSON.parse(localStorage.getItem(STORAGE_KEY + church) || "null")
    } catch {
        current = null
    }
    ntCloudSyncStats.set(current)
}

/** connected: a new sync starts */
export function startSync(now = Date.now()) {
    reconciled = false
    current = { at: now, first: emptyCounts(), live: emptyCounts() }
    publish()
}

/** the documents are compared and up to date; files may still be on their way */
export function syncReconciled(filesWaiting: boolean, now = Date.now()) {
    reconciled = true
    if (!filesWaiting) finishFirst(now)
}

/** the files are sent and loaded (or can't be now) */
export function filesSettled(now = Date.now()) {
    if (reconciled) finishFirst(now)
}

function finishFirst(now: number) {
    if (!current || current.doneAt) return
    current.doneAt = now
    publish()
}

export function countChange(direction: "in" | "out", kind: DocKind, id: string) {
    const counts = part()
    if (!counts) return
    const key = `${kind}:${id}`
    if (direction === "in") {
        counts.changesIn++
        if (!counts.recordsIn.includes(key)) counts.recordsIn.push(key)
    } else {
        counts.changesOut++
        if (!counts.recordsOut.includes(key)) counts.recordsOut.push(key)
    }
    publish()
}

export function countFile(direction: "in" | "out") {
    const counts = part()
    if (!counts) return
    if (direction === "in") counts.filesIn++
    else counts.filesOut++
    publish()
}

export function stopSyncStats() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = null
    store()
    current = null
    reconciled = false
}

/** songs, playlists and folders in a list of records */
export function countKinds(records: string[]) {
    const kinds: Record<DocKind, number> = { show: 0, project: 0, folder: 0 }
    records.forEach((key) => {
        const kind = key.slice(0, key.indexOf(":")) as DocKind
        if (kinds[kind] !== undefined) kinds[kind]++
    })
    return kinds
}

/** both parts together */
export function totalCounts(stats: SyncStats): SyncCounts {
    const merge = (a: string[], b: string[]) => [...new Set([...a, ...b])]
    return {
        changesIn: stats.first.changesIn + stats.live.changesIn,
        changesOut: stats.first.changesOut + stats.live.changesOut,
        recordsIn: merge(stats.first.recordsIn, stats.live.recordsIn),
        recordsOut: merge(stats.first.recordsOut, stats.live.recordsOut),
        filesIn: stats.first.filesIn + stats.live.filesIn,
        filesOut: stats.first.filesOut + stats.live.filesOut
    }
}

function part() {
    if (!current) return null
    return current.doneAt ? current.live : current.first
}

function publish() {
    ntCloudSyncStats.set(current ? { ...current } : null)
    if (saveTimer) return
    saveTimer = setTimeout(() => {
        saveTimer = null
        store()
    }, 2000)
}

function store() {
    if (!churchId || !current) return
    try {
        localStorage.setItem(STORAGE_KEY + churchId, JSON.stringify(current))
    } catch (err) {
        console.warn("NT Cloud: could not keep the sync numbers", err)
    }
}
