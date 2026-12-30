/**
 * WARNING: This file should ONLY be accessed through ChurchPlanningProvider.
 */

import { ToMain } from "../../../types/IPC/ToMain"
import type { Show } from "../../../types/Show"
import { sendToMain } from "../../IPC/main"
import type { ChurchPlanningImportedSong, ChurchPlanningLiveStatus, ChurchPlanningSongChoice, ChurchPlanningUpcomingService } from "../../../types/ChurchPlanning"
import { CHURCH_PLANNING_URL, getAccess, request, type RequestError } from "./connect"
import { LiveReporter, type LiveSender } from "./live"
import { buildSong, CATEGORY_NAME, getLayoutId, getPlan, getSongShowId, LINES_PER_SLIDE, type ChurchPlanningArrangement, type ChurchPlanningSong, type SlideMap } from "./songBuilder"

type Page<T> = { content: T[]; last: boolean }
type ServiceSummary = { id: number; title: string | null; serviceDate: string; startTime: string | null }
export type ServiceItem = {
    itemId: number
    position: number
    type: string
    title: string | null
    notes: string | null
    songId: number | null
    songTitle: string | null
    arrangementId: number | null
}
export type ServiceCharts = { serviceId: number; title: string | null; serviceDate: string; startTime: string | null; items: ServiceItem[] }
type Church = { id: string; name: string }
type SongShow = Show & { id: string }
export type SongSearchResult = { id: number; title: string; artist: string }

const PROVIDER_ID = "churchplanning"
const PAGE_SIZE = 100
const MAX_PAGES = 10
const SEARCH_LIMIT = 50
const DAYS_AHEAD = 28
const UPCOMING_SERVICES = 3
const MAX_WAIT = 60 // seconds

class SignInNeeded extends Error {}

async function get<T>(path: string, signIn: boolean): Promise<T> {
    let renewed = false
    for (let attempt = 0; ; attempt++) {
        const access = await getAccess(signIn, false)
        if (!access) throw new SignInNeeded()

        try {
            return await request<T>(`/api/v1${path}`, "GET", { Authorization: `Bearer ${access.access_token}` })
        } catch (err) {
            const { statusCode, headers } = err as RequestError
            if (statusCode === 401 && !renewed) {
                // the token was ended early
                renewed = true
                if (!(await getAccess(signIn, true))) throw new SignInNeeded()
                continue
            }
            if (statusCode === 401) throw new SignInNeeded()
            if (statusCode !== 429 || attempt >= 3) throw err

            const seconds = Math.min(MAX_WAIT, Math.max(1, Number(headers?.["retry-after"]) || 5))
            await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
        }
    }
}

async function getAll<T>(path: string, signIn: boolean): Promise<T[]> {
    const all: T[] = []
    for (let page = 0; page < MAX_PAGES; page++) {
        const result = await get<Page<T>>(`${path}&page=${page}&size=${PAGE_SIZE}`, signIn)
        all.push(...(result.content || []))
        if (result.last !== false) break
    }
    return all
}

/** One connection is one church */
async function getChurch(signIn: boolean): Promise<Church> {
    const token = await get<{ organizationId: string; organizationName: string | null }>("/me/token", signIn)
    return { id: token.organizationId, name: token.organizationName || "" }
}

async function getSong(church: Church, songId: number, signIn: boolean): Promise<{ show: SongShow; arrangements: ChurchPlanningArrangement[] }> {
    const song = await get<ChurchPlanningSong>(`/songs/${songId}`, signIn)
    const arrangements = (await get<ChurchPlanningArrangement[]>(`/songs/${songId}/arrangements`, signIn)) || []
    const maps: { [arrangementId: number]: SlideMap } = {}
    for (const { id, sections } of arrangements) {
        const map = sections?.length ? await getSlideMap(songId, id, signIn) : null
        if (map) maps[id] = map
    }
    return { show: { id: getSongShowId(church.id, songId), ...buildSong(song, arrangements, maps) }, arrangements }
}

// an older server does not have it: then NT Show cuts the slides itself, and asks again the next time it is opened
let hasSlideMaps = true
async function getSlideMap(songId: number, arrangementId: number, signIn: boolean): Promise<SlideMap | null> {
    if (!hasSlideMaps) return null
    try {
        const map = await get<SlideMap>(`/songs/${songId}/slide-map?arrangementId=${arrangementId}&linesPerSlide=${LINES_PER_SLIDE}`, signIn)
        return map.parts?.length && map.slides?.length ? map : null
    } catch (err) {
        const { statusCode } = err as RequestError
        // signed out or offline: the import can't go on
        if (!statusCode) throw err
        if (statusCode === 404) hasSlideMaps = false
        return null
    }
}

function getServices(signIn: boolean) {
    const today = new Date()
    const until = new Date(today.getFullYear(), today.getMonth(), today.getDate() + DAYS_AHEAD)
    return getAll<ServiceSummary>(`/services?from=${toDateString(today)}&to=${toDateString(until)}&plannable=true`, signIn)
}

/** `signIn`: the person asked for it, so the browser may open and problems are shown in a window */
export async function loadServices(signIn: boolean): Promise<void> {
    try {
        const church = await getChurch(signIn)
        // connected again after a restart
        sendToMain(ToMain.PROVIDER_CONNECT, { providerId: PROVIDER_ID, success: true })

        const services = await getServices(signIn)
        if (!services.length) {
            if (signIn) sendToMain(ToMain.TOAST, "nt.church_planning_no_services")
            return
        }
        sendToMain(ToMain.TOAST, "nt.church_planning_loading")

        const shows: { [songId: number]: SongShow } = {}
        const arrangements: ChurchPlanningArrangement[] = []
        const projects: ReturnType<typeof createProject>[] = []
        for (const { id } of services) {
            const service = await get<ServiceCharts>(`/services/${id}/charts`, signIn)
            for (const { songId } of service.items || []) {
                if (!songId || shows[songId]) continue
                const song = await getSong(church, songId, signIn)
                shows[songId] = song.show
                arrangements.push(...song.arrangements)
            }
            if (service.items?.length) projects.push(createProject(service, church, arrangements, shows))
        }

        sendToMain(ToMain.PROVIDER_PROJECTS, { providerId: PROVIDER_ID, categoryName: CATEGORY_NAME, shows: Object.values(shows), projects })
    } catch (err) {
        showError(err, signIn)
    }
}

export function createProject(service: ServiceCharts, church: Church, arrangements: ChurchPlanningArrangement[] = [], shows: { [songId: number]: Show } = {}) {
    const items = [...service.items].sort((a, b) => a.position - b.position)
    return {
        id: `churchplanning_${church.id}_service_${service.serviceId}`,
        name: `${service.serviceDate} ${service.title || ""}`.trim(),
        scheduledTo: new Date(`${service.serviceDate}T${service.startTime || "00:00"}`).getTime(),
        created: Date.now(),
        folderId: church.id,
        folderName: church.name,
        items: items.map((item) => {
            const providerItemId = `item_${item.itemId}`
            if (item.songId) {
                const id = getSongShowId(church.id, item.songId)
                const plan = getPlan(
                    arrangements.find((a) => a.id === item.arrangementId),
                    shows[item.songId]
                )
                return { type: "show" as const, id, providerItemId, providerSongId: id, layout: getLayoutId(item.arrangementId), ...(plan.length ? { plan } : {}) }
            }
            // a sermon, a prayer, a heading...
            return { type: "section" as const, id: `cp_${item.itemId}`, providerItemId, name: item.title || item.songTitle || "", notes: item.notes || "" }
        })
    }
}

/** null: could not search, the person already knows why */
export async function searchSongs(query: string): Promise<SongSearchResult[] | null> {
    try {
        const search = query.trim() ? `q=${encodeURIComponent(query.trim())}&` : ""
        const result = await get<Page<ChurchPlanningSong>>(`/songs?${search}page=0&size=${SEARCH_LIMIT}`, true)
        return (result.content || []).map(({ id, title, artist }) => ({ id, title, artist: artist || "" }))
    } catch (err) {
        showError(err, true)
        return null
    }
}

/** The next services that already have songs. null: could not get them. It is only a shortcut, so the person is not bothered with an error */
export async function getUpcomingServices(): Promise<ChurchPlanningUpcomingService[] | null> {
    try {
        const getTime = (a: ServiceSummary) => `${a.serviceDate}T${a.startTime || ""}`
        const services = (await getServices(false)).sort((a, b) => getTime(a).localeCompare(getTime(b)))

        const upcoming: ChurchPlanningUpcomingService[] = []
        for (const { id } of services) {
            const service = await get<ServiceCharts>(`/services/${id}/charts`, false)
            const songs = getServiceSongs(service.items || [])
            if (songs.length) upcoming.push({ id, title: service.title || "", date: service.serviceDate, startTime: service.startTime || "", songs })
            if (upcoming.length >= UPCOMING_SERVICES) break
        }
        return upcoming
    } catch (err) {
        console.error("Church Planning services could not be loaded:", (err as Error).message)
        return null
    }
}

/** In the order of the service. A song that is sung twice is listed once */
function getServiceSongs(items: ServiceItem[]): ChurchPlanningUpcomingService["songs"] {
    const songs = new Map<number, ChurchPlanningUpcomingService["songs"][number]>()
    for (const { songId, songTitle, title, arrangementId } of [...items].sort((a, b) => a.position - b.position)) {
        if (songId && !songs.has(songId)) songs.set(songId, { id: songId, title: songTitle || title || "", arrangementId })
    }
    return [...songs.values()]
}

export async function getSongs(chosen: ChurchPlanningSongChoice[]): Promise<ChurchPlanningImportedSong[] | null> {
    try {
        const church = await getChurch(true)
        const songs: ChurchPlanningImportedSong[] = []
        for (const { id, arrangementId } of chosen) {
            const { show, arrangements } = await getSong(church, id, true)
            const layout = getLayoutId(arrangementId)
            // chosen from the library, or the arrangement was deleted in the meantime
            if (arrangementId === undefined || !show.layouts[layout]) {
                songs.push({ show, layout: show.settings.activeLayout })
                continue
            }
            const plan = getPlan(
                arrangements.find((a) => a.id === arrangementId),
                show
            )
            songs.push({ show, layout, plan })
        }
        return songs
    } catch (err) {
        showError(err, true)
        return null
    }
}

// LIVE

const LIVE_TIMEOUT = 8000

// not httpsRequest: the answers can be empty, and there is nothing to log when the internet is gone
const sendLive: LiveSender = async (serviceId, cue) => {
    try {
        for (const isRetry of [false, true]) {
            const access = await getAccess(false, isRetry)
            if (!access) return { status: "signed_out" }

            const response = await fetch(`${CHURCH_PLANNING_URL}/api/v1/services/${serviceId}/live`, {
                method: cue ? "PUT" : "DELETE",
                headers: { Authorization: `Bearer ${access.access_token}`, ...(cue ? { "Content-Type": "application/json" } : {}) },
                ...(cue ? { body: JSON.stringify(cue) } : {}),
                signal: AbortSignal.timeout(LIVE_TIMEOUT)
            })
            // free the connection
            await response.arrayBuffer()

            if (response.ok) return { status: "live" }
            if (response.status === 401) continue
            if (response.status === 429) return { status: "live", retryAfter: Math.min(MAX_WAIT, Math.max(1, Number(response.headers.get("retry-after")) || 5)) }
            // a deleted service is not there either
            return { status: response.status === 403 || response.status === 404 ? "denied" : "offline" }
        }
        return { status: "signed_out" }
    } catch {
        return { status: "offline" }
    }
}

export const liveReporter = new LiveReporter(sendLive, (status: ChurchPlanningLiveStatus) => sendToMain(ToMain.CHURCH_PLANNING_LIVE_STATUS, status))

function showError(err: unknown, isAsked: boolean) {
    let message = "nt.church_planning_failed"
    if (err instanceof SignInNeeded) message = "nt.church_planning_signed_out"
    else {
        const { statusCode, message: details } = err as RequestError
        console.error("Church Planning request failed:", details)
        if (statusCode === 403) message = "nt.church_planning_no_access"
        else if (!statusCode) message = "nt.church_planning_offline"
    }

    // a closed browser tab is not an error
    if (err instanceof SignInNeeded && isAsked) return
    // at startup a window would be in the way
    sendToMain(isAsked ? ToMain.ALERT : ToMain.TOAST, message)
}

const toDateString = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-")
