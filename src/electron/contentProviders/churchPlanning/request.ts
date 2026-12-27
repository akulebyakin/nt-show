/**
 * WARNING: This file should ONLY be accessed through ChurchPlanningProvider.
 */

import { ToMain } from "../../../types/IPC/ToMain"
import type { Show } from "../../../types/Show"
import { sendToMain } from "../../IPC/main"
import { getAccess, request, type RequestError } from "./connect"
import { buildSong, CATEGORY_NAME, getLayoutId, getSongShowId, type ChurchPlanningArrangement, type ChurchPlanningSong } from "./songBuilder"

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

async function getSong(church: Church, songId: number, signIn: boolean): Promise<SongShow> {
    const song = await get<ChurchPlanningSong>(`/songs/${songId}`, signIn)
    const arrangements = await get<ChurchPlanningArrangement[]>(`/songs/${songId}/arrangements`, signIn)
    return { id: getSongShowId(church.id, songId), ...buildSong(song, arrangements || []) }
}

/** `signIn`: the person asked for it, so the browser may open and problems are shown in a window */
export async function loadServices(signIn: boolean): Promise<void> {
    try {
        const church = await getChurch(signIn)
        // connected again after a restart
        sendToMain(ToMain.PROVIDER_CONNECT, { providerId: PROVIDER_ID, success: true })

        const today = new Date()
        const until = new Date(today.getFullYear(), today.getMonth(), today.getDate() + DAYS_AHEAD)
        const services = await getAll<ServiceSummary>(`/services?from=${toDateString(today)}&to=${toDateString(until)}&plannable=true`, signIn)
        if (!services.length) {
            if (signIn) sendToMain(ToMain.TOAST, "nt.church_planning_no_services")
            return
        }
        sendToMain(ToMain.TOAST, "nt.church_planning_loading")

        const shows: { [songId: number]: SongShow } = {}
        const projects: ReturnType<typeof createProject>[] = []
        for (const { id } of services) {
            const service = await get<ServiceCharts>(`/services/${id}/charts`, signIn)
            for (const { songId } of service.items || []) {
                if (songId && !shows[songId]) shows[songId] = await getSong(church, songId, signIn)
            }
            if (service.items?.length) projects.push(createProject(service, church))
        }

        sendToMain(ToMain.PROVIDER_PROJECTS, { providerId: PROVIDER_ID, categoryName: CATEGORY_NAME, shows: Object.values(shows), projects })
    } catch (err) {
        showError(err, signIn)
    }
}

export function createProject(service: ServiceCharts, church: Church) {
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
            if (item.songId) return { type: "show" as const, id: getSongShowId(church.id, item.songId), providerItemId, layout: getLayoutId(item.arrangementId) }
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

export async function getSongs(songIds: number[]): Promise<SongShow[] | null> {
    try {
        const church = await getChurch(true)
        const songs: SongShow[] = []
        for (const id of songIds) songs.push(await getSong(church, id, true))
        return songs
    } catch (err) {
        showError(err, true)
        return null
    }
}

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
