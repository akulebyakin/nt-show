// NT Cloud client: keeps songs (shows), projects and folders in sync with the church's
// NT Cloud server in real time over one WebSocket.
//
// How it works:
// - every synced document has a version on the server; this device remembers the version and
//   a hash of the content it last synced (localStorage), so offline edits are found after a restart
// - local edits are found by comparing the stores with the last synced content ("baseline")
//   and sent as small patches (one slide, one layout, the name, ...)
// - changes from other devices are applied to the same stores, so the editor and the outputs update at once
// - service mode: a change to the slide that is on the output right now waits until the slide changes

import { get, writable, type Unsubscriber } from "svelte/store"
import type { Show, Shows } from "../../../types/Show"
import type { Folders, Projects } from "../../../types/Projects"
import { Main } from "../../../types/IPC/Main"
import { fixShowIssues } from "../../converters/importHelpers"
import { requestMain } from "../../IPC/main"
import { loadShows, setShow } from "../../components/helpers/setShow"
import { activeEdit, activePage, activeShow, cloudUsers, deletedShows, folders, outputs, projects, renamedShows, shows, showsCache, special } from "../../stores"
import { newToast } from "../common"
import { save } from "../save"
import { watchCatalog } from "./catalog"
import { addEntry, addMissed, describeOps, type FeedEntry } from "./feed"
import { checkInbox } from "./inbox"
import { addForeignPaths, forgetMedia, fromCloud, isSearchNeeded, ntCloudMedia, resetSearch, runTransfers, setMediaEnabled, setMediaSkip, setSearched, startMedia, stopMedia, toCloudDoc, type MediaSkip } from "./media"
import { removeLibraryFolders, startLibrary, stopLibrary, updateLibrary } from "./library"
import { countChange, filesSettled, loadSyncStats, startSync, stopSyncStats, syncReconciled } from "./syncStats"
import { applyOps, diffDoc, docHash, docKey, normalizeDoc as normalizeLocal, stableStringify, type DocKind, type DocMeta, type Op, type PresenceUser, type ServerMessage } from "./ops"

// CONFIG & STATUS

export interface NtCloudConfig {
    enabled?: boolean
    url?: string
    token?: string
    churchId?: string
    churchName?: string
    memberId?: string
    memberName?: string
    role?: "owner" | "editor" | "viewer"
    deviceName?: string
    /** don't redraw the slide that is live; apply the change when the slide changes */
    serviceMode?: boolean
    /** send and load pictures, videos and audio */
    media?: boolean
    /** files that this computer does not send or load */
    mediaSkip?: MediaSkip[]
    /** the "NT Cloud" folders that were added to the media library: one that the user removes is not added again */
    libraryFolders?: ("media" | "audio")[]
}

export type NtCloudState = "off" | "connecting" | "syncing" | "online" | "offline" | "error"

export const ntCloudStatus = writable<{
    state: NtCloudState
    error?: string
    pending: number
    lastSync?: number
    lastChange?: { by: string; at: number }
    users: PresenceUser[]
    /** time to the server and back, in ms */ latency?: number
}>({ state: "off", pending: 0, users: [] })

/** latest changes, newest first */
export const ntCloudFeed = writable<FeedEntry[]>([])

export const DEFAULT_CLOUD_URL = "https://cloud.ntshow.app"

export function getConfig(): NtCloudConfig {
    return get(special).ntCloud || {}
}

function setConfig(update: Partial<NtCloudConfig>) {
    special.update((a) => {
        a.ntCloud = { ...(a.ntCloud || {}), ...update }
        return a
    })
}

function baseUrl() {
    return (getConfig().url || DEFAULT_CLOUD_URL).replace(/\/+$/, "")
}

// ACCOUNT

export async function joinChurch(code: string, deviceName: string, url = DEFAULT_CLOUD_URL) {
    url = url.replace(/\/+$/, "")
    const res = await fetch(url + "/api/join", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, name: deviceName })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || "Could not join")

    setConfig({
        enabled: true,
        url,
        token: data.token,
        churchId: data.church.id,
        churchName: data.church.name,
        memberId: data.member.id,
        memberName: data.member.name,
        role: data.member.role,
        deviceName,
        serviceMode: getConfig().serviceMode ?? true
    })
    await startNtCloud()
    return data
}

export function leaveChurch() {
    stopNtCloud()
    const churchId = getConfig().churchId
    if (churchId) {
        localStorage.removeItem(STATE_KEY + churchId)
        localStorage.removeItem(FEED_KEY + churchId)
        forgetMedia(churchId)
    }
    ntCloudFeed.set([])
    removeLibraryFolders()
    setConfig({
        enabled: false,
        libraryFolders: undefined,
        token: "",
        churchId: "",
        churchName: "",
        memberId: "",
        memberName: "",
        role: undefined
    })
}

export async function cloudApi<T = any>(path: string, init: RequestInit = {}): Promise<T> {
    const config = getConfig()
    const headers = new Headers(init.headers)
    headers.set("authorization", "Bearer " + config.token)
    if (init.body && typeof init.body === "string") headers.set("content-type", "application/json")
    const res = await fetch(baseUrl() + path, { ...init, headers })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401) {
        setStatus("error", "Access to NT Cloud was revoked. Join again with a new code.")
        stopNtCloud()
    }
    if (!res.ok) throw new Error((data as any).error || res.statusText)
    return data as T
}

export async function createInvite(role: "owner" | "editor" | "viewer" = "editor", limits: { days?: number; uses?: number } = {}) {
    return cloudApi<{ code: string; expiresAt: number }>("/api/invites", {
        method: "POST",
        body: JSON.stringify({ role, ...limits })
    })
}

export interface CloudMember {
    id: string
    name: string
    role: "owner" | "editor" | "viewer"
    created_at: number
    last_seen: number | null
}

export async function getMembers() {
    return (await cloudApi<{ members: CloudMember[] }>("/api/members")).members
}

// FEED (who changed what)

const FEED_KEY = "ntCloud.feed."

function loadFeed() {
    try {
        const feed = JSON.parse(localStorage.getItem(FEED_KEY + getConfig().churchId) || "[]")
        ntCloudFeed.set(Array.isArray(feed) ? feed : [])
    } catch {
        ntCloudFeed.set([])
    }
}

function updateFeed(update: (feed: FeedEntry[]) => FeedEntry[]) {
    ntCloudFeed.update(update)
    try {
        localStorage.setItem(FEED_KEY + getConfig().churchId, JSON.stringify(get(ntCloudFeed)))
    } catch (err) {
        console.error("NT Cloud: could not store the list of changes", err)
    }
}

/** adds a change to the feed; call it before a deleted document is removed, so its name is known */
function addToFeed(by: string | undefined, kind: DocKind, id: string, change: Pick<FeedEntry, "action" | "slide"> | null, name?: string) {
    if (!by || !change) return
    name = name || nameOf(kind, id)
    if (!name) return
    updateFeed((a) => addEntry(a, { by, at: Date.now(), kind, id, name: name!, ...change }))
}

function nameOf(kind: DocKind, id: string): string {
    const store = kind === "show" ? shows : kind === "project" ? projects : folders
    return (get(store as any) as any)[id]?.name || ""
}

function slideIdsOf(show: any): string[] {
    return show?.layouts ? flatLayout(show, show.settings?.activeLayout) : []
}

// SYNC STATE (per document: last synced version and content hash)

const STATE_KEY = "ntCloud.docs."
type DocState = { v: number; h: string; m?: number }
let docState: Record<string, DocState> = {}
let stateTimeout: ReturnType<typeof setTimeout> | null = null

function loadState() {
    try {
        docState = JSON.parse(localStorage.getItem(STATE_KEY + getConfig().churchId) || "{}") || {}
    } catch {
        docState = {}
    }
}

function setDocState(key: string, state: DocState | null) {
    if (state) docState[key] = state
    else delete docState[key]
    if (stateTimeout) return
    stateTimeout = setTimeout(() => {
        stateTimeout = null
        try {
            localStorage.setItem(STATE_KEY + getConfig().churchId, JSON.stringify(docState))
        } catch (err) {
            console.error("NT Cloud: could not store sync state", err)
        }
    }, 500)
}

/** the document without per-device values, with paths of files as they are in the cloud */
function normalizeDoc(kind: DocKind, key: string, doc: any) {
    return toCloudDoc(normalizeLocal(kind, doc), key)
}

// DOCUMENT ADAPTERS (how each kind is read from and written to the app's stores)

interface Adapter {
    /** ids of all local documents */
    ids(): string[]
    /** documents that are loaded in memory */
    loaded(): Record<string, any>
    /** the full local document (may read it from disk) */
    read(id: string): Promise<any | null>
    /** applies changes to the local document, creating it if needed */
    apply(id: string, ops: Op[], full: boolean): Promise<void>
    remove(id: string): void
    /** marker that changes when the document changes without being loaded */
    modified?(id: string): number | undefined
}

const INDEX_KEYS = ["name", "category", "timestamps", "quickAccess", "origin", "private", "locked"] as const

const adapters: Record<DocKind, Adapter> = {
    show: {
        ids: () => Object.keys(get(shows)),
        loaded: () => get(showsCache),
        modified: (id) => get(shows)[id]?.timestamps?.modified || get(shows)[id]?.timestamps?.created,
        async read(id) {
            const cached = get(showsCache)[id]
            if (cached) return cached
            const ref = get(shows)[id]
            if (!ref) return null
            const data = await requestMain(Main.SHOW, { name: ref.name, id })
            if (!data || data.error || !data.content) return null
            let content = data.content[1]
            if (typeof content === "string") content = JSON.parse(content)?.[1]
            if (!content) return null
            const show = fixShowIssues(content)
            // the shows list holds the latest values of these fields (as in setShow)
            INDEX_KEYS.forEach((key) => {
                if (ref[key] !== undefined) (show as any)[key] = ref[key]
            })
            return show
        },
        async apply(id, ops, full) {
            if (!get(showsCache)[id] && get(shows)[id]) await loadShows([id])

            const existing = get(showsCache)[id]
            if (!existing) {
                // new song from another device
                const show = applyOps({} as any, ops) as Show
                if (!show.settings)
                    show.settings = {
                        activeLayout: Object.keys(show.layouts || {})[0] || "",
                        template: null
                    }
                if (!show.timestamps) show.timestamps = { created: Date.now(), modified: null, used: null }
                if (!show.slides) show.slides = {}
                if (!show.layouts) show.layouts = {}
                if (!show.media) show.media = {}
                if (!show.meta) show.meta = {}
                if (show.category === undefined) show.category = null
                deletedShows.update((a) => a.filter((d) => d.id !== id))
                await setShow(id, show)
                return
            }

            const oldName = existing.name
            showsCache.update((a) => {
                const show = a[id]
                if (!show) return a
                if (full) {
                    // keep per-device values
                    const used = show.timestamps?.used
                    applyOps(show as any, ops)
                    if (show.timestamps && used !== undefined) show.timestamps.used = used
                } else applyOps(show as any, ops)
                return a
            })

            const show = get(showsCache)[id]
            shows.update((a) => {
                if (!a[id] || !show) return a
                INDEX_KEYS.forEach((key) => {
                    if (show[key] === undefined) delete (a[id] as any)[key]
                    else (a[id] as any)[key] = key === "timestamps" ? { ...show.timestamps, used: a[id].timestamps?.used ?? null } : show[key]
                })
                return a
            })

            if (show && oldName !== show.name) {
                renamedShows.update((a) => {
                    const previous = a.find((r) => r.id === id)
                    return [
                        ...a.filter((r) => r.id !== id),
                        {
                            id,
                            name: show.name || id,
                            oldName: previous?.oldName || oldName
                        }
                    ]
                })
            }
        },
        remove(id) {
            const name = get(shows)[id]?.name
            showsCache.update((a) => {
                delete a[id]
                return a
            })
            shows.update((a) => {
                delete a[id]
                return a
            })
            if (name !== undefined) deletedShows.update((a) => [...a.filter((d) => d.id !== id), { id, name }])
        }
    },
    project: storeAdapter(projects as any),
    folder: storeAdapter(folders as any)
}

function storeAdapter(store: typeof projects | typeof folders): Adapter {
    const all = () => get(store as any) as Projects | Folders
    return {
        ids: () => Object.keys(all()).filter((id) => !all()[id]?.deleted),
        loaded: () => {
            const result: Record<string, any> = {}
            Object.entries(all()).forEach(([id, value]) => {
                if (value && !value.deleted) result[id] = value
            })
            return result
        },
        read: async (id) => all()[id] || null,
        async apply(id, ops) {
            ;(store as any).update((a: any) => {
                if (!a[id] || a[id].deleted) a[id] = {}
                applyOps(a[id], ops)
                return a
            })
        },
        remove(id) {
            ;(store as any).update((a: any) => {
                delete a[id]
                return a
            })
        }
    }
}

const KINDS: DocKind[] = ["folder", "project", "show"]

// CONNECTION

let socket: WebSocket | null = null
let running = false
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let pingTimer: ReturnType<typeof setInterval> | null = null
let reconnectDelay = 1000
let sessionId = ""
let unsubscribers: Unsubscriber[] = []
let reconciling = false

/** last synced content of each document, normalized */
const baseline = new Map<string, { str: string; obj: Record<string, unknown> }>()
/** a change for this document was sent and has no answer yet */
const inflight = new Map<string, string>()
const waiting = new Map<string, { resolve: (msg: any) => void; timer: ReturnType<typeof setTimeout> }>()
let previousIds: Record<DocKind, Set<string>> = {
    show: new Set(),
    project: new Set(),
    folder: new Set()
}

export async function startNtCloud() {
    const config = getConfig()
    if (!config.enabled || !config.token) {
        setStatus("off")
        return
    }
    if (running) return
    running = true
    loadState()
    loadFeed()
    loadSyncStats(config.churchId || "")
    baseline.clear()
    inflight.clear()
    setMediaSkip(config.mediaSkip || [])
    await startMedia({ url: baseUrl(), token: config.token, churchId: config.churchId || "", canSend: config.role !== "viewer" }, config.media !== false, onFilesSent)
    // stopped meanwhile
    if (!running || getConfig().token !== config.token) return
    mediaUnsubscriber = ntCloudMedia.subscribe(() => checkFilesSettled())
    startLibrary(cloudApi, {
        connection: { url: baseUrl(), token: config.token, churchId: config.churchId || "" },
        isEnabled: () => running && getConfig().media !== false && !getConfig().mediaSkip?.includes("library"),
        addedFolders: () => getConfig().libraryFolders || [],
        setAddedFolders: (libraryFolders) => setConfig({ libraryFolders })
    })
    connect()
}

let mediaUnsubscriber: Unsubscriber | null = null

/** the first part of a sync ends when the files are sent and loaded too */
function checkFilesSettled() {
    const media = get(ntCloudMedia)
    if (getConfig().media === false || media.error || (!media.toSend && !media.toLoad)) filesSettled()
}

export function stopNtCloud() {
    running = false
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (pingTimer) clearInterval(pingTimer)
    reconnectTimer = pingTimer = null
    unsubscribers.forEach((u) => u())
    unsubscribers = []
    const ws = socket
    socket = null
    ws?.close()
    cloudUsers.set([])
    mediaUnsubscriber?.()
    mediaUnsubscriber = null
    stopLibrary()
    stopMedia()
    stopSyncStats()
    setStatus("off")
}

function setStatus(state: NtCloudState, error?: string) {
    ntCloudStatus.update((a) => ({
        ...a,
        state,
        error,
        pending: inflight.size,
        ...(state === "online" ? { lastSync: Date.now() } : {})
    }))
}

function connect() {
    if (!running) return
    const config = getConfig()
    setStatus("connecting")

    const url = baseUrl().replace(/^http/, "ws") + `/api/ws?token=${encodeURIComponent(config.token || "")}&device=${encodeURIComponent(config.deviceName || "")}`
    let ws: WebSocket
    try {
        ws = new WebSocket(url)
    } catch (err) {
        scheduleReconnect(String(err))
        return
    }
    socket = ws

    ws.onmessage = (event) => {
        let msg: ServerMessage
        try {
            msg = JSON.parse(event.data)
        } catch {
            return
        }
        handleMessage(msg).catch((err) => console.error("NT Cloud:", err))
    }
    ws.onclose = () => {
        if (socket !== ws) return
        socket = null
        if (pingTimer) clearInterval(pingTimer)
        inflight.clear()
        waiting.forEach((w) => {
            clearTimeout(w.timer)
            w.resolve(null)
        })
        waiting.clear()
        scheduleReconnect()
    }
}

function scheduleReconnect(error?: string) {
    if (!running) return
    setStatus("offline", error)
    if (reconnectTimer) clearTimeout(reconnectTimer)
    reconnectTimer = setTimeout(connect, reconnectDelay)
    reconnectDelay = Math.min(reconnectDelay * 2, 30000)
}

function sendRaw(msg: any) {
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify(msg))
    return true
}

let pingedAt = 0
function ping() {
    if (sendRaw({ type: "ping" })) pingedAt = performance.now()
}

let reqCounter = 0
function request(msg: any): Promise<any> {
    const reqId = String(++reqCounter)
    return new Promise((resolve) => {
        if (!sendRaw({ ...msg, reqId })) return resolve(null)
        const timer = setTimeout(() => {
            waiting.delete(reqId)
            resolve(null)
        }, 20000)
        waiting.set(reqId, { resolve, timer })
    })
}

async function handleMessage(msg: ServerMessage) {
    if ((msg.type === "ack" || msg.type === "error") && msg.reqId && waiting.has(msg.reqId)) {
        const w = waiting.get(msg.reqId)!
        clearTimeout(w.timer)
        waiting.delete(msg.reqId)
        w.resolve(msg)
        return
    }

    switch (msg.type) {
        case "hello":
            sessionId = msg.sessionId
            reconnectDelay = 1000
            if (msg.churchName && msg.churchName !== getConfig().churchName) setConfig({ churchName: msg.churchName, role: msg.role as any })
            else if (msg.role !== getConfig().role) setConfig({ role: msg.role as any })
            updateUsers(msg.users)
            if (pingTimer) clearInterval(pingTimer)
            pingTimer = setInterval(ping, 25000)
            ping()
            startSync()
            await reconcile()
            importInbox()
            updateLibrary()
            return
        case "presence":
            updateUsers(msg.users)
            return
        case "patch":
            await receivePatch(msg)
            return
        case "pong":
            if (pingedAt)
                ntCloudStatus.update((a) => ({
                    ...a,
                    latency: Math.round(performance.now() - pingedAt)
                }))
            pingedAt = 0
            return
        case "deleted":
            addToFeed(msg.byName, msg.kind, msg.id, { action: "deleted" })
            receiveDelete(msg.kind, msg.id, msg.version)
            return
        case "inbox":
            importInbox()
            return
        case "media":
            updateLibrary()
            return
        case "error":
            console.warn("NT Cloud:", msg.message)
            return
    }
}

/** .pro, PowerPoint and PDF files from the Telegram bot (see inbox.ts) */
function importInbox() {
    const config = getConfig()
    if (!running || !config.token || config.role === "viewer") return
    checkInbox(cloudApi, { url: baseUrl(), token: config.token, mediaSync: config.media !== false })
}

// PRESENCE

const COLORS = ["#4c8dff", "#ff9f0a", "#30d158", "#bf5af2", "#ff375f", "#64d2ff", "#ffd60a", "#ac8e68"]
function colorFor(id: string) {
    let n = 0
    for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) >>> 0
    return COLORS[n % COLORS.length]
}

let latestUsers: PresenceUser[] = []
function updateUsers(users: PresenceUser[] = latestUsers) {
    latestUsers = users
    const others = users.filter((u) => u.sessionId !== sessionId)
    ntCloudStatus.update((a) => ({ ...a, users: others }))
    const now = Date.now()
    cloudUsers.set(
        others.map((u) => ({
            displayName: u.deviceName || u.name,
            deviceId: "ntcloud:" + u.sessionId,
            color: u.color || colorFor(u.memberId),
            lastUpdate: now,
            activePage: u.activePage,
            activeShow: u.activeShow ? ({ id: u.activeShow, type: "show" } as any) : undefined
        }))
    )
}

let lastPresence = ""
function sendPresence() {
    const live = Object.values(get(outputs)).some((o: any) => o?.enabled && !o.stageOutput && o.out?.slide?.id)
    const data = {
        type: "presence",
        deviceName: getConfig().deviceName,
        activeShow: get(activeShow)?.id || undefined,
        activePage: get(activePage),
        activeSlide: get(activePage) === "edit" ? (get(activeEdit).slide ?? undefined) : undefined,
        live
    }
    const text = JSON.stringify(data)
    if (text === lastPresence) return
    if (sendRaw(data)) lastPresence = text
}

// INITIAL SYNC

async function reconcile() {
    if (reconciling) return
    reconciling = true
    setStatus("syncing")

    try {
        const { docs } = await cloudApi<{ docs: DocMeta[] }>("/api/docs")
        updateFeed((a) => addMissed(a, docs))
        const server = new Map(docs.map((d) => [docKey(d.kind, d.id), d]))

        // folders first, then projects, then songs (projects refer to songs)
        for (const kind of KINDS) {
            const adapter = adapters[kind]
            const localIds = new Set(adapter.ids())
            const tasks: (() => Promise<void>)[] = []

            // on the server
            docs.filter((d) => d.kind === kind).forEach((meta) => {
                const key = docKey(kind, meta.id)
                const state = docState[key]
                const local = localIds.has(meta.id)

                if (meta.deleted) {
                    if (!local) return setDocState(key, { v: meta.version, h: meta.hash })
                    tasks.push(async () => {
                        const doc = await adapter.read(meta.id)
                        if (!doc) return
                        const hash = docHash(kind, normalizeDoc(kind, key, doc))
                        // deleted elsewhere and not changed here (or changed before it was deleted): delete here too
                        if ((state && hash === state.h) || (!state && (isExample(meta.id) || modifiedOf(doc) <= meta.updatedAt))) {
                            baseline.delete(key)
                            adapter.remove(meta.id)
                            setDocState(key, { v: meta.version, h: meta.hash })
                            countChange("in", kind, meta.id)
                        } else await push(kind, meta.id, doc, meta.version)
                    })
                    return
                }

                if (!local) {
                    tasks.push(() => download(kind, meta.id))
                    return
                }

                // nothing changed since the last sync (no need to read the file)
                if (state && state.v === meta.version && adapter.modified && state.m !== undefined && adapter.modified(meta.id) === state.m && !adapter.loaded()[meta.id]) return

                tasks.push(async () => {
                    const doc = await adapter.read(meta.id)
                    if (!doc) return
                    const hash = docHash(kind, normalizeDoc(kind, key, doc))
                    if (hash === meta.hash) {
                        setDocState(key, {
                            v: meta.version,
                            h: hash,
                            m: adapter.modified?.(meta.id)
                        })
                        setBaseline(key, kind, doc)
                        return
                    }
                    if (state && hash === state.h) {
                        // changed only on the server
                        await download(kind, meta.id, doc)
                        return
                    }
                    // first sync of this device: the newer copy wins
                    if (!state) return firstSync(kind, meta.id, doc)
                    // changed here (offline), maybe also on the server: the server keeps what others changed meanwhile
                    await push(kind, meta.id, doc, state.v)
                })
            })

            // only here: upload
            localIds.forEach((id) => {
                if (server.has(docKey(kind, id))) return
                tasks.push(async () => {
                    const doc = await adapter.read(id)
                    if (doc) await push(kind, id, doc, 0)
                })
            })

            await runLimited(tasks, 6)
            previousIds[kind] = new Set(adapter.ids())
        }

        watchStores()
        setStatus("online")
        syncReconciled(true)
        runTransfers()
        // the list of files to send and load is updated a moment later
        setTimeout(checkFilesSettled, 2000)
        if (isSearchNeeded()) searchDocs().catch((err) => console.error("NT Cloud:", err))
    } catch (err) {
        console.error("NT Cloud: sync failed", err)
        setStatus("error", String((err as Error)?.message || err))
        // try again later
        socket?.close()
    } finally {
        reconciling = false
    }
}

async function runLimited(tasks: (() => Promise<void>)[], limit: number) {
    let index = 0
    const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
        while (index < tasks.length) {
            const task = tasks[index++]
            try {
                await task()
            } catch (err) {
                console.error("NT Cloud:", err)
            }
        }
    })
    await Promise.all(workers)
}

function setBaseline(key: string, kind: DocKind, doc: any) {
    const obj = normalizeDoc(kind, key, doc)
    baseline.set(key, { obj, str: stableStringify(obj) })
}

type ServerDoc = DocMeta & { doc: Record<string, unknown> }

function fetchDoc(kind: DocKind, id: string) {
    return cloudApi<ServerDoc>(`/api/docs/${kind}/${encodeURIComponent(id)}`)
}

function isExample(id: string) {
    return id === "default"
}

function modifiedOf(doc: any): number {
    return Number(doc?.timestamps?.modified || doc?.timestamps?.created || doc?.modified || doc?.created || 0)
}

/** the same document exists here and on the server, and this device never synced it */
async function firstSync(kind: DocKind, id: string, localDoc: any) {
    const data = await fetchDoc(kind, id)
    // the example data every new install has (id "default"): the church's copy wins
    if (!data.deleted && !isExample(id) && modifiedOf(localDoc) > modifiedOf(data.doc)) await push(kind, id, localDoc, data.version)
    else await download(kind, id, localDoc, data)
}

/** fetches the server copy and applies the difference to the local document */
async function download(kind: DocKind, id: string, localDoc?: any, prefetched?: ServerDoc) {
    const key = docKey(kind, id)
    const data = prefetched || (await fetchDoc(kind, id))
    if (data.deleted) {
        receiveDelete(kind, id, data.version)
        return
    }

    const adapter = adapters[kind]
    const local = localDoc || (await adapter.read(id))
    const ops = local ? diffDoc(kind, normalizeDoc(kind, key, local), data.doc) : Object.entries(data.doc).map(([k, v]) => ({ p: [k], v }))

    if (local) setBaseline(key, kind, local)
    else baseline.delete(key)
    if (ops.length) await applyRemote(kind, id, ops, true)
    setDocState(key, {
        v: data.version,
        h: data.hash,
        m: adapter.modified?.(id)
    })
}

/** sends the whole document; the server works out what changed */
async function push(kind: DocKind, id: string, doc: any, base: number) {
    const key = docKey(kind, id)
    if (getConfig().role === "viewer") return false

    const normalized = normalizeDoc(kind, key, doc)
    const hash = docHash(kind, normalized)
    setBaseline(key, kind, normalized)

    let result: any
    const body = JSON.stringify({ base, doc: normalized })
    inflight.set(key, "put")
    try {
        // a WebSocket message is limited to 1 MB
        if (body.length > 800 * 1024)
            result = await cloudApi(`/api/docs/${kind}/${encodeURIComponent(id)}`, {
                method: "PUT",
                body
            })
        else result = await request({ type: "put", kind, id, base, doc: normalized })
    } finally {
        inflight.delete(key)
    }
    if (!result || result.type === "error" || result.ok === false) {
        // try again on the next change or reconnect (a stopped sync loop only on the next real change)
        if (result?.code !== "loop") baseline.delete(key)
        else console.warn("NT Cloud: stopped a sync loop", key)
        return false
    }

    setDocState(key, {
        v: result.version,
        h: result.hash,
        m: adapters[kind].modified?.(id)
    })
    countChange("out", kind, id)
    if (result.conflicts?.length) notifyConflict(kind, id, doc)
    // the server kept some changes from others: get its version
    if (result.hash !== hash) await download(kind, id)
    return true
}

// LOCAL CHANGES

let scanTimer: ReturnType<typeof setTimeout> | null = null
let applyingRemote = 0

function watchStores() {
    unsubscribers.forEach((u) => u())
    unsubscribers = [showsCache, shows, projects, folders].map((store) => (store as any).subscribe(() => scheduleScan()))
    unsubscribers.push(activeShow.subscribe(() => setTimeout(sendPresence)))
    unsubscribers.push(activePage.subscribe(() => setTimeout(sendPresence)))
    unsubscribers.push(activeEdit.subscribe(() => setTimeout(sendPresence)))
    unsubscribers.push(outputs.subscribe(() => onOutputsChanged()))
    if (getConfig().role !== "viewer") unsubscribers.push(watchCatalog(sendCatalog))
    lastPresence = ""
    sendPresence()
}

/** macros, templates and overlays for AI agents (they can use them when this computer is off) */
async function sendCatalog(catalog: unknown) {
    if (!running) return false
    try {
        await cloudApi("/api/catalog", { method: "PUT", body: JSON.stringify({ ...(catalog as object), device: getConfig().deviceName }) })
        return true
    } catch (err) {
        console.warn("NT Cloud: could not send the list of macros", err)
        return false
    }
}

function scheduleScan() {
    if (applyingRemote) return
    if (scanTimer) clearTimeout(scanTimer)
    scanTimer = setTimeout(() => {
        scanTimer = null
        scan().catch((err) => console.error("NT Cloud: scan failed", err))
    }, 300)
}

async function scan() {
    if (!running || reconciling || socket?.readyState !== WebSocket.OPEN) return
    if (getConfig().role === "viewer") return

    for (const kind of KINDS) {
        const adapter = adapters[kind]
        const ids = new Set(adapter.ids())

        // deleted here
        previousIds[kind].forEach((id) => {
            if (ids.has(id)) return
            const key = docKey(kind, id)
            if (!docState[key]) return
            const name = String(baseline.get(key)?.obj.name || get(ntCloudFeed).find((a) => a.kind === kind && a.id === id)?.name || "")
            baseline.delete(key)
            request({ type: "delete", kind, id }).then((ack) => {
                if (ack?.type !== "ack") return
                setDocState(key, { v: ack.version, h: ack.hash })
                countChange("out", kind, id)
                addToFeed(getConfig().memberName, kind, id, { action: "deleted" }, name)
            })
        })
        previousIds[kind] = ids

        // changed or created here
        const loaded = adapter.loaded()
        for (const id of Object.keys(loaded)) {
            // temporary shows (not in the shows list) are not synced
            if (!ids.has(id)) continue
            const key = docKey(kind, id)
            if (inflight.has(key)) {
                // send after the answer
                scheduleScan()
                continue
            }

            const obj = normalizeDoc(kind, key, loaded[id])
            const str = stableStringify(obj)
            const base = baseline.get(key)
            if (base?.str === str) continue

            const state = docState[key]
            if (!base) {
                const hash = docHash(kind, obj)
                if (state?.h === hash) {
                    baseline.set(key, { obj, str })
                    continue
                }
                const sent = await push(kind, id, obj, state?.v || 0)
                if (sent) addToFeed(getConfig().memberName, kind, id, { action: state?.h ? "changed" : "created" }, String(obj.name || ""))
                continue
            }

            const ops = diffDoc(kind, base.obj, obj)
            baseline.set(key, { obj, str })
            if (!ops.length) continue
            sendPatch(kind, id, ops, state?.v || 0, obj)
        }
    }

    ntCloudStatus.update((a) => ({ ...a, pending: inflight.size }))
}

async function sendPatch(kind: DocKind, id: string, ops: Op[], base: number, doc: Record<string, unknown>) {
    const key = docKey(kind, id)
    const hash = docHash(kind, doc)
    inflight.set(key, "patch")

    let ack: any
    const message = { type: "patch", kind, id, base, ops }
    try {
        if (JSON.stringify(message).length > 800 * 1024)
            ack = await cloudApi(`/api/docs/${kind}/${encodeURIComponent(id)}`, {
                method: "PATCH",
                body: JSON.stringify({ base, ops })
            })
        else ack = await request(message)
    } catch {
        ack = null
    } finally {
        inflight.delete(key)
    }

    if (!ack || ack.type === "error" || ack.ok === false) {
        // not sent: compare with the last synced version again on the next scan
        // (the server stopped a sync loop: wait for the next real change)
        if (ack?.code !== "loop") baseline.delete(key)
        else console.warn("NT Cloud: stopped a sync loop", key)
        if (ack?.code === "forbidden") newToast("NT Cloud: read only access")
        return
    }

    setDocState(key, {
        v: ack.version,
        h: ack.hash,
        m: adapters[kind].modified?.(id)
    })
    ntCloudStatus.update((a) => ({
        ...a,
        lastSync: Date.now(),
        pending: inflight.size
    }))
    countChange("out", kind, id)
    addToFeed(getConfig().memberName, kind, id, describeOps(kind, ops, slideIdsOf(doc)), String(doc.name || ""))
    if (ack.conflicts?.length) notifyConflict(kind, id, doc)
    // someone else changed the same document meanwhile
    if (ack.hash !== hash && ack.version !== base + 1) await download(kind, id)
}

// FILES

const docsToSend = new Set<string>()
let filesTimer: ReturnType<typeof setTimeout> | null = null

/** files were sent: the documents that use them can now be synced with the paths in the cloud */
function onFilesSent(docKeys: string[] | null) {
    if (docKeys) docKeys.forEach((key) => docsToSend.add(key))
    else resetSearch()
    if (filesTimer) return
    filesTimer = setTimeout(async () => {
        filesTimer = null
        const keys = [...docsToSend]
        docsToSend.clear()
        // offline: the search after the next connection finds them
        if (!isReady()) return resetSearch()
        try {
            if (isSearchNeeded()) await searchDocs()
            else await sendDocs(keys)
        } catch (err) {
            console.error("NT Cloud:", err)
            resetSearch()
        }
    }, 2000)
}

function isReady() {
    return running && !reconciling && socket?.readyState === WebSocket.OPEN
}

let searching = false
/** looks for files in all documents, also in the ones that did not change */
async function searchDocs() {
    if (searching) return
    searching = true
    try {
        const keys = KINDS.flatMap((kind) => adapters[kind].ids().map((id) => docKey(kind, id)))
        if (await sendDocs(keys)) setSearched()
    } finally {
        searching = false
    }
}

async function sendDocs(keys: string[]) {
    // the open documents
    scheduleScan()

    for (const key of keys) {
        if (!isReady()) return false
        const kind = key.slice(0, key.indexOf(":")) as DocKind
        const id = key.slice(key.indexOf(":") + 1)
        if (adapters[kind].loaded()[id] || inflight.has(key) || heldOps.has(id)) continue

        const doc = await adapters[kind].read(id)
        // opened meanwhile, or never synced
        if (!doc || adapters[kind].loaded()[id] || !docState[key]) continue
        if (docHash(kind, normalizeDoc(kind, key, doc)) !== docState[key].h) await push(kind, id, doc, docState[key].v)
    }
    return true
}

export function setMediaSync(media: boolean) {
    setConfig({ media })
    setMediaEnabled(media)
    updateLibrary()
}

/** files that are here already stay */
export function setMediaTypeSync(type: MediaSkip, value: boolean) {
    const mediaSkip = (getConfig().mediaSkip || []).filter((a) => a !== type)
    if (!value) mediaSkip.push(type)
    setConfig({ mediaSkip })
    setMediaSkip(mediaSkip)
    updateLibrary()
}

function notifyConflict(kind: DocKind, id: string, doc: any) {
    const name = doc?.name || id
    newToast(`NT Cloud: "${name}" was also changed on another device. The latest change was kept.`)
    console.info("NT Cloud conflict", kind, id)
}

// REMOTE CHANGES

async function receivePatch(msg: Extract<ServerMessage, { type: "patch" }>) {
    const key = docKey(msg.kind, msg.id)
    const state = docState[key]
    if (state && msg.version <= state.v) return

    if (msg.byName)
        ntCloudStatus.update((a) => ({
            ...a,
            lastChange: { by: msg.byName!, at: Date.now() }
        }))

    // missed a version, or the change was too big to send: fetch the whole document
    if (msg.fetch || !state || msg.version !== state.v + 1) {
        await download(msg.kind, msg.id)
        addToFeed(msg.byName, msg.kind, msg.id, state?.h ? describeOps(msg.kind, msg.ops) || { action: "changed" } : { action: "created" })
        return
    }

    await applyRemote(msg.kind, msg.id, msg.ops, false)
    addToFeed(msg.byName, msg.kind, msg.id, describeOps(msg.kind, msg.ops, msg.kind === "show" ? slideIdsOf(get(showsCache)[msg.id]) : []))
    setDocState(key, {
        v: msg.version,
        h: msg.hash,
        m: adapters[msg.kind].modified?.(msg.id)
    })
    ntCloudStatus.update((a) => ({ ...a, lastSync: Date.now() }))
}

function receiveDelete(kind: DocKind, id: string, version: number) {
    const key = docKey(kind, id)
    if (adapters[kind].ids().includes(id)) countChange("in", kind, id)
    baseline.delete(key)
    applyingRemote++
    try {
        adapters[kind].remove(id)
        previousIds[kind].delete(id)
    } finally {
        applyingRemote--
    }
    setDocState(key, { v: version, h: "" })
    scheduleSave()
}

/** applies changes from the server to the app and to the baseline (so they are not sent back) */
async function applyRemote(kind: DocKind, id: string, ops: Op[], full: boolean) {
    countChange("in", kind, id)
    if (kind === "show" && getConfig().serviceMode !== false) {
        const held = holdLiveOps(id, ops)
        if (held.length) ops = ops.filter((op) => !held.includes(op))
        if (!ops.length) return
    }

    const key = docKey(kind, id)
    const current = baseline.get(key)
    addForeignPaths(ops)
    setBaseline(key, kind, applyOps(current ? (JSON.parse(current.str) as Record<string, unknown>) : {}, ops))

    applyingRemote++
    try {
        await adapters[kind].apply(id, fromCloud(ops), full)
        previousIds[kind].add(id)
    } finally {
        applyingRemote--
    }
    scheduleSave()
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
        saveTimer = null
        save(false, { autosave: true })
    }, 3000)
}

// SERVICE MODE: don't change the slide that is live

const heldOps = new Map<string, Op[]>()

function liveSlides(): { showId: string; slideId: string; layoutId: string }[] {
    const result: { showId: string; slideId: string; layoutId: string }[] = []
    Object.values(get(outputs)).forEach((output: any) => {
        const slide = output?.out?.slide
        if (!output?.enabled || !slide?.id || slide.index === undefined) return
        const show = get(showsCache)[slide.id]
        if (!show) return
        const layoutId = slide.layout || show.settings?.activeLayout
        const refs = flatLayout(show, layoutId)
        const slideId = refs[slide.index]
        if (slideId) result.push({ showId: slide.id, slideId, layoutId })
    })
    return result
}

function flatLayout(show: Show, layoutId: string): string[] {
    const ids: string[] = []
    ;(show.layouts?.[layoutId]?.slides || []).forEach((ref) => {
        ids.push(ref.id)
        const children = show.slides?.[ref.id]?.children || []
        children.forEach((child) => ids.push(child))
    })
    return ids
}

/** returns the operations that must wait until the live slide changes */
function holdLiveOps(showId: string, ops: Op[]): Op[] {
    const live = liveSlides().filter((l) => l.showId === showId)
    if (!live.length) return []

    const held = ops.filter((op) => {
        const [key, sub] = op.p
        if (key === "slides") return !sub || live.some((l) => l.slideId === sub)
        if (key === "layouts") return !sub || live.some((l) => l.layoutId === sub)
        return false
    })
    if (!held.length) return []

    const existing = heldOps.get(showId) || []
    // a newer change of the same path replaces the older one
    const paths = new Set(held.map((op) => op.p.join("/")))
    heldOps.set(showId, [...existing.filter((op) => !paths.has(op.p.join("/"))), ...held])
    newToast("NT Cloud: the live slide was changed on another device. It will update on the next slide.")
    return held
}

let lastLiveKey = ""
function onOutputsChanged() {
    setTimeout(sendPresence)
    if (!heldOps.size) return
    const key = JSON.stringify(liveSlides())
    if (key === lastLiveKey) return
    lastLiveKey = key

    const live = liveSlides()
    heldOps.forEach((ops, showId) => {
        const stillLive = live.filter((l) => l.showId === showId)
        const ready = ops.filter((op) => {
            const [k, sub] = op.p
            if (k === "slides") return sub && !stillLive.some((l) => l.slideId === sub)
            if (k === "layouts") return sub && !stillLive.some((l) => l.layoutId === sub)
            return true
        })
        if (!ready.length) return
        const left = ops.filter((op) => !ready.includes(op))
        if (left.length) heldOps.set(showId, left)
        else heldOps.delete(showId)

        const key = docKey("show", showId)
        const current = baseline.get(key)
        if (current) setBaseline(key, "show", applyOps(JSON.parse(current.str), ready))

        applyingRemote++
        adapters.show
            .apply(showId, fromCloud(ready), false)
            .catch((err) => console.error("NT Cloud:", err))
            .finally(() => {
                applyingRemote--
                scheduleSave()
            })
    })
}

// exported for tests
export const _internal = { adapters, holdLiveOps, flatLayout, heldOps }
export type { Shows }
