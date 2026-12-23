// Connection to NT Show on the Mac: the same socket.io "REMOTE" protocol the built-in web remote uses (port 5510).
import { io, type Socket } from "socket.io-client"
import { derived, get, writable } from "svelte/store"
import { layoutRefs } from "./groups"
import type { Project, Show, ShowListItem } from "./types"

export const DEFAULT_PORT = 5510

export type Status = "idle" | "connecting" | "password" | "connected" | "lost"

export const status = writable<Status>("idle")
export const host = writable<{ name: string; address: string; port: number } | null>(null)
export const errorText = writable("")

export const shows = writable<{ [id: string]: ShowListItem }>({})
export const projects = writable<Project[]>([])
export const activeProjectId = writable<string>("")
/** full songs by id (from SHOW / API:get_show), used for slides, group strips and editing */
export const showCache = writable<{ [id: string]: Show }>({})
/** background media thumbnails by path */
export const mediaCache = writable<{ [path: string]: string }>({})

/** what is on the Mac's screen now */
export const outShowId = writable<string>("")
export const outSlide = writable<number | null>(null)
export const outLayout = writable<string>("")
/** background media playing on the Mac's screen (video or picture behind the words) */
export const outBackground = writable<string>("")
export const outBackgroundType = writable<string>("")
export const cleared = writable<{ all?: boolean; slide?: boolean; background?: boolean; overlays?: boolean; audio?: boolean }>({})
/** the song open on the phone (Пульт). Follows the screen until the user picks another one. */
export const openShowId = writable<string>("")

export const activeProject = derived([projects, activeProjectId], ([$projects, $id]) => $projects.find((p) => p.id === $id) || null)
export const outShow = derived([showCache, outShowId], ([$cache, $id]) => ($id ? $cache[$id] || null : null))
export const openShow = derived([showCache, openShowId], ([$cache, $id]) => ($id ? $cache[$id] || null : null))
export const isLive = derived([outShowId, openShowId, outSlide, cleared], ([$out, $open, $slide, $cleared]) => !!$out && $out === $open && $slide !== null && !$cleared.slide)

/** place in the service of the item started last from this phone (the same song can be there twice) */
export const startedItem = writable<number>(-1)

/** The song slide that is on screen, or was there last: "next" and "previous" count from it even after the screen is cleared. */
export const lastSlide = writable<{ id: string; index: number; layout: string; behind: string } | null>(null) // behind: the background it had
derived([outShowId, outSlide, outLayout, cleared, outBackground], (values) => values).subscribe(([id, index, layout, $cleared, behind]) => {
    if (id && index !== null && !$cleared.slide) lastSlide.set({ id, index, layout, behind })
})

let socket: Socket | null = null
let clientId = ""

export function send(channel: string, data: any = null) {
    socket?.emit("REMOTE", { id: clientId, channel, data })
}

export function connect(address: string, port = DEFAULT_PORT, name = address) {
    disconnect()
    host.set({ name, address, port })
    status.set("connecting")
    errorText.set("")

    const url = address.startsWith("http") ? address : `http://${address.includes(":") && !address.includes("]") && address.split(":").length > 2 ? `[${address}]` : address}:${port}`
    socket = io(url, { transports: ["websocket"], reconnection: true, reconnectionDelay: 800, reconnectionDelayMax: 4000, timeout: 6000 })

    socket.on("connect", () => {
        clientId = socket?.id || ""
        const saved = localStorage.getItem(passwordKey())
        if (saved) send("ACCESS", saved)
        else send("PASSWORD")
    })
    socket.on("disconnect", () => {
        if (get(status) === "connected") status.set("lost")
    })
    socket.on("connect_error", () => {
        if (get(status) === "connecting") errorText.set("Не удаётся подключиться")
        if (get(status) === "connected") status.set("lost")
    })
    socket.on("REMOTE", (msg: { channel: string; data: any }) => {
        const handler = receivers[msg.channel]
        if (handler) handler(msg.data)
    })
}

export function disconnect() {
    socket?.removeAllListeners()
    socket?.disconnect()
    socket = null
    status.set("idle")
}

export function sendPassword(password: string) {
    pendingPassword = password
    send("ACCESS", password)
}

let pendingPassword = ""
const passwordKey = () => `password:${get(host)?.address || ""}`

// --- requests that answer without changing anything on the Mac ---

const showQueue: string[] = []
let showLoading = ""
let showTimer: any = null
/** Loads a song quietly (API:get_show), one at a time because older Macs don't tag the answer with the id. */
export function requestShow(id: string, force = false) {
    if (!id || (!force && get(showCache)[id]) || showQueue.includes(id) || showLoading === id) return
    showQueue.push(id)
    pumpShows()
}
function pumpShows() {
    if (showLoading || !showQueue.length) return
    showLoading = showQueue.shift()!
    send("API:get_show", { id: showLoading })
    clearTimeout(showTimer)
    showTimer = setTimeout(() => {
        showLoading = ""
        pumpShows()
    }, 4000)
}

const thumbRequested = new Set<string>()
export function requestThumbnail(path: string) {
    if (!path || thumbRequested.has(path) || /^(data:|https?:|blob:)/.test(path)) return
    thumbRequested.add(path)
    send("API:get_thumbnail", { path, small: true })
}

// --- actions ---

export function openSong(id: string) {
    openShowId.set(id)
    requestShow(id)
}

/** Put slide `index` of the open song on the screen. */
export function showSlide(index: number) {
    showSlideOf(get(openShowId), index)
}
/** Put slide `index` of any loaded song on the screen, and open that song here. */
export function showSlideOf(id: string, index: number, layoutId = "") {
    const show = get(showCache)[id]
    if (!id || !show) return
    const layout = layoutId || show.settings?.activeLayout
    openShowId.set(id)
    if (get(activeProject)?.shows[get(startedItem)]?.id !== id) startedItem.set(-1)
    // optimistic: the screen answers with OUT a moment later
    outShowId.set(id)
    outSlide.set(index)
    outLayout.set(layout)
    cleared.update((c) => ({ ...c, slide: false, all: false }))
    send("API:index_select_slide", { showId: id, index, layoutId: layout })
}

export function next() {
    const openId = get(openShowId)
    if (openId && (get(outShowId) !== openId || get(cleared).slide || get(outSlide) === null)) {
        // the song open on the phone is not on screen yet: start it from its first slide
        const refs = layoutRefs(get(showCache)[openId])
        const first = refs.findIndex((r) => !r.disabled)
        if (first >= 0) return showSlide(first)
    }
    send("API:next_slide")
}
export function previous() {
    send("API:previous_slide")
}
export function clearScreen() {
    cleared.update((c) => ({ ...c, slide: true }))
    send("API:clear_slide")
}

/** Takes one layer off the screen, or all of them. */
export function clearLayer(layer: "background" | "overlays" | "audio" | "all") {
    if (layer === "all") cleared.set({ all: true, slide: true, background: true, overlays: true, audio: true })
    else cleared.update((c) => ({ ...c, [layer]: true }))
    if (layer === "all" || layer === "background") outBackground.set("")
    send(`API:clear_${layer}`)
    send("API:get_cleared")
}

/** Puts a picture or a video behind the words right away (sound files just start playing). Nothing is added to the service. */
export function playMediaNow(path: string, type: string) {
    if (type === "audio") return send("API:play_audio", { path })
    outBackground.set(path)
    outBackgroundType.set(type)
    cleared.update((c) => ({ ...c, background: false, all: false }))
    requestThumbnail(path)
    send("API:play_media", { path, data: { type } })
}

/** Start a service item on the screen: songs from the first slide, or from the last one when going back. */
export function startItem(index: number, fromEnd = false) {
    const project = get(activeProject)
    const item = project?.shows[index]
    if (!project || !item) return
    startedItem.set(index)
    send("API:index_select_project_item", { index })
    if (!item.type || item.type === "show") {
        openSong(item.id)
        startWhenLoaded(item.id, fromEnd)
    } else if (["video", "image", "audio", "player"].includes(item.type)) {
        send("API:play_media", { path: item.id, index })
    } else if (item.type === "pdf") {
        openPresentation(item.id, "screen")
    }
}
function startWhenLoaded(id: string, fromEnd: boolean, tries = 0) {
    const show = get(showCache)[id]
    if (!show) {
        if (tries < 30) setTimeout(() => startWhenLoaded(id, fromEnd, tries + 1), 100)
        return
    }
    const playable = layoutRefs(show).filter((r) => !r.disabled)
    const ref = playable[fromEnd ? playable.length - 1 : 0]
    if (ref && get(openShowId) === id) showSlide(ref.index)
}

export function saveShow(id: string, show: Show) {
    const clean: Show = JSON.parse(JSON.stringify(show))
    delete clean.id
    showCache.update((c) => ({ ...c, [id]: { ...clean, id } }))
    send("API:set_show", { id, value: JSON.stringify(clean) })
}

export function addSongToService(showId: string) {
    const projectId = get(activeProjectId)
    if (!projectId) return
    projects.update((list) => list.map((p) => (p.id === projectId ? { ...p, shows: [...p.shows, { id: showId }] } : p)))
    send("API:add_to_project", { projectId, id: showId })
}
export function addMediaToService(path: string, type: string, name: string) {
    const projectId = get(activeProjectId)
    if (!projectId) return
    projects.update((list) => list.map((p) => (p.id === projectId ? { ...p, shows: [...p.shows, { id: path, type, name }] } : p)))
    send("API:add_to_project", { projectId, id: path, data: { type, name } })
}
export function moveServiceItem(from: number, to: number) {
    const projectId = get(activeProjectId)
    if (!projectId || from === to) return
    projects.update((list) =>
        list.map((p) => {
            if (p.id !== projectId) return p
            const items = [...p.shows]
            const [moved] = items.splice(from, 1)
            items.splice(to, 0, moved)
            return { ...p, shows: items }
        })
    )
    send("API:move_project_item", { projectId, from, to })
}

export function searchShows(query: string) {
    send("SEARCH_SHOWS", { query, limit: 60 })
}
export function loadMediaFolder(id: string, path = "") {
    send("GET_MEDIA_FOLDER", { id, path })
}

// --- files of the computer ---

export interface ComputerFile {
    path: string
    name: string
    folder: string
    type: "image" | "video" | "presentation"
    modified: number
    showId?: string
}
/** every picture, video and presentation; null until the computer answers (an older NT Show never does) */
export const files = writable<ComputerFile[] | null>(null)
export function loadFiles() {
    send("GET_PHONE_FILES")
}

/** the presentation being turned into slides (the first time it takes a few seconds), or the one that could not be read */
export const opening = writable<{ path: string; then: "screen" | "service"; failed?: boolean } | null>(null)
/** changes when slides of a presentation went on the screen */
export const presentationStarted = writable(0)

let openingTimer: any = null
export function openPresentation(path: string, then: "screen" | "service") {
    opening.set({ path, then })
    send("OPEN_PRESENTATION", { path })
    clearTimeout(openingTimer)
    openingTimer = setTimeout(() => opening.update((o) => o && { ...o, failed: true }), 130 * 1000)
}

/** the video on the screen; null until the computer answers */
export const video = writable<{ duration: number; time: number; paused: boolean; loop: boolean; muted: boolean } | null>(null)
export function loadVideo() {
    send("API:get_playing_video_state")
}
export function controlVideo(action: "toggle_playing_video" | "toggle_media_mute" | "toggle_media_loop") {
    const key = { toggle_playing_video: "paused", toggle_media_mute: "muted", toggle_media_loop: "loop" }[action] as "paused" | "muted" | "loop"
    video.update((v) => v && { ...v, [key]: !v[key] })
    send(`API:${action}`)
}
export function seekVideo(seconds: number) {
    video.update((v) => v && { ...v, time: seconds })
    send("API:video_seekto", { seconds })
}

// --- music ---

export interface Track {
    path: string
    name: string
}
export interface MusicPlaying {
    path: string
    name: string
    playlistId: string
    playlist: string
    index: number
    paused: boolean
    time: number
    duration: number
    speed: number
    volume: number
    loop: boolean
}
/** null until the computer answers (an older NT Show never does) */
export const music = writable<{ songs: Track[]; recent: string[]; playlists: { id: string; name: string; songs: Track[] }[] } | null>(null)
export const musicState = writable<{ locked: boolean; playing: MusicPlaying | null } | null>(null)

export function loadMusic() {
    send("GET_PHONE_MUSIC")
}
// answers that were on their way must not turn a button back after a tap
let musicTouched = 0
let musicTimer: any = null
export function loadMusicState() {
    if (Date.now() - musicTouched > 700) send("PHONE_MUSIC")
}
/** `change`: what the phone shows until the computer answers */
export function controlMusic(control: { action: string; [key: string]: any }, change: Partial<MusicPlaying> = {}) {
    musicTouched = Date.now()
    musicState.update((s) => s && { ...s, playing: s.playing && { ...s.playing, ...change } })
    send("PHONE_MUSIC", control)
    clearTimeout(musicTimer)
    musicTimer = setTimeout(loadMusicState, 750)
}

/** ids of songs matching the search, best first (null = no search) */
export const searchResults = writable<string[] | null>(null)

// --- macros and screens ---

/** null until the computer answers (an older NT Show never answers about screens) */
export const macros = writable<{ id: string; name: string }[] | null>(null)
export const screens = writable<{ id: string; name: string; stage: boolean; mode: string; modeName: string }[] | null>(null)
export const screenModes = writable<{ id: string; name: string }[]>([])

export function loadScreens() {
    send("API:get_actions")
    send("API:get_screens")
}
export function runMacro(id: string) {
    send("API:run_action", { id })
    // it may have switched a screen
    setTimeout(loadScreens, 400)
}
export function setScreenMode(outputId: string, stageLayoutId: string) {
    screens.update((list) => list && list.map((s) => (s.id === outputId ? { ...s, mode: stageLayoutId } : s)))
    send("API:change_stage_output_layout", { outputId, stageLayoutId })
}

export const mediaFolders = writable<{ id: string; name: string }[]>([])
export const mediaFolder = writable<{ id: string; path: string; parent: string | null; folders: { path: string; name: string }[]; files: { path: string; name: string; type: string }[] } | null>(null)

// --- incoming ---

const receivers: { [channel: string]: (data: any) => void } = {
    GET_PHONE_FILES: (data) => {
        if (Array.isArray(data)) files.set(data)
    },
    OPEN_PRESENTATION: (data) => {
        const wanted = get(opening)
        // another one was tapped meanwhile
        if (!data?.path || wanted?.path !== data.path) return
        clearTimeout(openingTimer)
        if (!data.showId) return opening.set({ ...wanted!, failed: true })
        opening.set(null)
        files.update((list) => list && list.map((f) => (f.path === data.path ? { ...f, showId: data.showId } : f)))
        if (wanted!.then === "service") return addSongToService(data.showId)
        openSong(data.showId)
        startWhenLoaded(data.showId, false)
        presentationStarted.update((n) => n + 1)
    },
    GET_PHONE_MUSIC: (data) => {
        if (Array.isArray(data?.songs)) music.set(data)
    },
    PHONE_MUSIC: (data) => {
        if (data && "playing" in data && Date.now() - musicTouched > 700) musicState.set(data)
    },
    "API:get_playing_video_state": (data) => {
        if (data && typeof data === "object") video.set(data)
    },
    "API:get_actions": (data) => {
        if (Array.isArray(data)) macros.set(data)
    },
    "API:get_screens": (data) => {
        if (!Array.isArray(data?.screens)) return
        screenModes.set(data.modes || [])
        screens.set(data.screens)
    },
    PASSWORD: (data) => {
        if (data?.password) status.set("password")
    },
    ERROR: (data) => {
        if (data?.key === "wrongPass") {
            localStorage.removeItem(passwordKey())
            errorText.set("Неверный пароль")
            status.set("password")
        }
    },
    ACCESS: () => {
        if (pendingPassword) localStorage.setItem(passwordKey(), pendingPassword)
        pendingPassword = ""
        errorText.set("")
        status.set("connected")
        localStorage.setItem("lastHost", JSON.stringify(get(host)))
        send("API:get_output")
        send("API:get_cleared")
    },
    SHOWS: (data) => {
        const list: { [id: string]: ShowListItem } = {}
        Object.entries(data || {}).forEach(([id, s]: [string, any]) => {
            if (s) list[id] = { ...s, id }
        })
        shows.set(list)
    },
    SHOW: (data) => {
        if (!data?.id) return
        storeShow(data.id, data)
    },
    "API:get_show": (data) => {
        const id = data?.id || showLoading
        if (id && data?.slides) storeShow(id, data)
        showLoading = ""
        clearTimeout(showTimer)
        pumpShows()
    },
    OUT: (data) => {
        if (!data) return
        if (data.id === "temp") {
            // scripture or other temporary text on screen
            outShowId.set("")
            outSlide.set(0)
            cleared.update((c) => ({ ...c, slide: false, all: false }))
            return
        }
        if (data.slide === undefined) return
        outSlide.set(data.slide)
        if (data.layout) outLayout.set(data.layout)
        if (data.show?.id) {
            storeShow(data.show.id, data.show)
            followScreen(data.show.id)
        }
        if (data.slide === null) cleared.update((c) => ({ ...c, slide: true }))
        else cleared.update((c) => ({ ...c, slide: false, all: false }))
        send("API:get_cleared")
    },
    OUT_DATA: (data) => {
        const bg = data?.background?.path || data?.background?.id || ""
        outBackground.set(bg)
        outBackgroundType.set(data?.background?.type || "")
        if (bg) requestThumbnail(bg)
        const slide = data?.slide
        if (slide && slide.id && slide.id !== "temp") {
            outShowId.set(slide.id)
            if (typeof slide.index === "number") outSlide.set(slide.index)
            if (slide.layout) outLayout.set(slide.layout)
            requestShow(slide.id)
            followScreen(slide.id)
        } else if (!slide) {
            cleared.update((c) => ({ ...c, slide: true }))
        }
        send("API:get_cleared")
    },
    "API:get_output": (data) => receivers.OUT_DATA(data),
    "API:get_cleared": (data) => {
        if (data && typeof data === "object") cleared.set(data)
    },
    PROJECTS: (data) => {
        if (!Array.isArray(data)) return
        projects.set(data.filter((p: Project) => !p.deleted))
        if (!get(activeProjectId)) pickLatestProject()
        openFirstSong()
        get(activeProject)?.shows.forEach((item) => {
            if (!item.type || item.type === "show") requestShow(item.id)
        })
    },
    PROJECT: (id) => {
        if (typeof id === "string" && id) activeProjectId.set(id)
        get(activeProject)?.shows.forEach((item) => {
            if (!item.type || item.type === "show") requestShow(item.id)
        })
        openFirstSong()
    },
    "API:get_thumbnail": (data) => {
        if (data?.path && data?.thumbnail) mediaCache.update((c) => ({ ...c, [data.path]: data.thumbnail }))
    },
    SEARCH_SHOWS: (data) => {
        if (!data || !Array.isArray(data.results)) return
        searchResults.set(data.query ? data.results.map((r: any) => r.id) : null)
    },
    GET_MEDIA_FOLDERS: (data) => {
        if (Array.isArray(data)) mediaFolders.set(data)
    },
    GET_MEDIA_FOLDER: (data) => {
        if (data && Array.isArray(data.files)) mediaFolder.set(data)
        ;(data?.files || []).forEach((f: any) => f.type !== "audio" && requestThumbnail(f.path))
    }
}

let followedOnce = false
function followScreen(id: string) {
    // the phone follows what is on screen, like the Mac's live column
    if (!get(openShowId) || !followedOnce || get(outShowId) !== id) openShowId.set(id)
    outShowId.set(id)
    followedOnce = true
}

function storeShow(id: string, show: Show) {
    showCache.update((c) => ({ ...c, [id]: { ...show, id } }))
    // background thumbnails for the slides
    layoutRefs(show).forEach((r) => {
        const path = r.background ? show.media?.[r.background]?.path || show.media?.[r.background]?.id : ""
        if (path) requestThumbnail(path)
    })
}

/** With nothing on screen yet, the remote opens the first song of the service. */
function openFirstSong() {
    if (get(openShowId)) return
    const first = get(activeProject)?.shows.find((item) => !item.type || item.type === "show")
    if (first) openSong(first.id)
}

function pickLatestProject() {
    const list = get(projects)
    if (!list.length) return
    const latest = [...list].sort((a, b) => (b.used || b.modified || b.created || 0) - (a.used || a.modified || a.created || 0))[0]
    activeProjectId.set(latest.id)
}
