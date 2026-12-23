// NT Cloud inbox: .pro, .proPlaylist, PowerPoint and PDF files that people sent to the Telegram bot.
// The cloud can't convert them, so a computer with NT Show does it with the same importers as
// File → Import: it takes a file (only one computer gets it), downloads it, imports it, adds the new
// songs to the chosen playlist and tells the cloud what came out; the bot writes that to the person.
// The new songs and playlists reach the cloud and the other computers by the usual sync.
// Server side: cloud/src/inbox.ts

import { get } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import type { ActiveEdit, Popups } from "../../../types/Main"
import type { ShowRef } from "../../../types/Projects"
import { requestMain, sendMain } from "../../IPC/main"
import { activeEdit, activePopup, activeShow, projects, shows, showsCache } from "../../stores"
import { safeName } from "./mediaPaths"

export type InboxFormat = "pro" | "proplaylist" | "powerpoint" | "pdf"

export interface InboxItem {
    id: string
    sha: string
    name: string
    format: InboxFormat
    size: number
    playlistId?: string
    playlistName?: string
    by?: string
}

export interface InboxReport {
    ok: boolean
    shows?: { name: string; slides: number }[]
    playlist?: string
    playlists?: string[]
    error?: string
}

type Api = <T = any>(path: string, init?: RequestInit) => Promise<T>

/** the importer of File → Import for each format */
const IMPORTERS: Record<InboxFormat, string> = { pro: "propresenter", proplaylist: "propresenter", powerpoint: "powerpoint", pdf: "pdf" }
/** a big PDF takes a while to turn into pictures */
const IMPORT_TIMEOUT = 5 * 60 * 1000
/** somebody is waiting for it with the phone in their hand */
const SINGLE_TIMEOUT = 2 * 60 * 1000
/** an import makes its songs one after another: it is done when nothing new came for this long */
const SETTLE_TIME = 3000
const TRANSFER_TIMEOUT = 10 * 60 * 1000

let running = false
let again = false

/** imports what waits in the inbox; called when the connection opens and when the cloud says a file came */
export async function checkInbox(api: Api, options: { url: string; token: string; mediaSync: boolean }) {
    if (running) {
        again = true
        return
    }
    running = true
    try {
        do {
            again = false
            const { items } = await api<{ items: InboxItem[] }>("/api/inbox")
            for (const item of items || []) {
                if (!IMPORTERS[item.format]) continue
                const claimed = await api(`/api/inbox/${item.id}/claim`, { method: "POST" }).catch(() => null)
                // another computer took it
                if (!claimed) continue
                // the server gives a few at a time: ask again when these are done
                again = true
                const report = await importItem(item, options).catch((err) => ({ ok: false, error: String(err?.message || err) }) as InboxReport)
                await api(`/api/inbox/${item.id}/done`, { method: "POST", body: JSON.stringify(report) }).catch((err) => console.warn("NT Cloud inbox:", err))
            }
        } while (again)
    } catch (err) {
        console.warn("NT Cloud inbox:", err)
    } finally {
        running = false
    }
}

async function importItem(item: InboxItem, options: { url: string; token: string; mediaSync: boolean }): Promise<InboxReport> {
    // the pages of a PDF and the pictures of a PowerPoint file are files on this computer:
    // without media sync the other computers would get slides with missing pictures
    if (!options.mediaSync && (item.format === "pdf" || item.format === "powerpoint")) return { ok: false, error: "media_off" }

    const status = await requestMain(Main.NT_MEDIA_STATUS)
    if (!status?.folder) return { ok: false, error: "download" }
    const path = joinPath(status.folder, item.sha, safeName(item.name))
    const downloaded = await requestMain(Main.NT_MEDIA_DOWNLOAD, { url: options.url, token: options.token, sha: item.sha, path }, undefined, TRANSFER_TIMEOUT)
    if (!downloaded?.ok) return { ok: false, error: "download" }

    const created = await importQuietly(IMPORTERS[item.format], path)

    // the importers don't say when they fail: nothing new in time means the file could not be read
    if (!created.shows.length && !created.projects.length) return { ok: false, error: "nothing" }
    return placeShows(item, created)
}

// IMPORT

/** File → Import without a person at the computer: nothing opens and no playlist changes.
 *  `single`: the file makes one song, so there is no need to wait for more. */
export async function importQuietly(importer: string, path: string, single = false) {
    const before = snapshot()
    sendMain(Main.IMPORT_FILES, { id: importer, paths: [path] })
    const created = await waitForNew(before, single)
    restoreView(before, created.shows)
    restorePlaylists(before, created.shows)
    return created
}

interface Snapshot {
    shows: Set<string>
    projects: Set<string>
    /** the songs of each playlist before the import */
    projectShows: Map<string, Set<string>>
    activeShow: ShowRef | null
    activeEdit: ActiveEdit
    activePopup: Popups | null
}

function snapshot(): Snapshot {
    const allProjects = get(projects)
    return {
        shows: new Set(Object.keys(get(shows))),
        projects: new Set(Object.keys(allProjects)),
        projectShows: new Map(Object.entries(allProjects).map(([id, project]) => [id, new Set((project.shows || []).map((s) => s.id))])),
        activeShow: get(activeShow),
        activeEdit: get(activeEdit),
        activePopup: get(activePopup)
    }
}

function newIds(before: Snapshot) {
    return {
        shows: Object.keys(get(shows)).filter((id) => !before.shows.has(id)),
        projects: Object.keys(get(projects)).filter((id) => !before.projects.has(id))
    }
}

/** waits until the importer made its songs (and playlists) and nothing new came for a moment */
async function waitForNew(before: Snapshot, single: boolean) {
    const started = Date.now()
    let count = 0
    let changedAt = 0
    while (Date.now() - started < (single ? SINGLE_TIMEOUT : IMPORT_TIMEOUT)) {
        await new Promise((resolve) => setTimeout(resolve, 500))
        const found = newIds(before)
        const total = found.shows.length + found.projects.length
        if (total !== count) {
            count = total
            changedAt = Date.now()
        }
        if (single && count) return found
        if (count && Date.now() - changedAt >= SETTLE_TIME) return found
    }
    return newIds(before)
}

/** an import opens the new song and may add it to the open playlist: the person at the computer didn't ask for that */
function restoreView(before: Snapshot, newShows: string[]) {
    const opened = get(activeShow)
    if (opened && newShows.includes(opened.id)) {
        activeShow.set(before.activeShow)
        activeEdit.set(before.activeEdit)
    }
    if (get(activePopup) === "alert" && before.activePopup !== "alert") activePopup.set(before.activePopup)
}

function restorePlaylists(before: Snapshot, created: string[]) {
    const newShows = new Set(created)
    projects.update((all) => {
        for (const [id, project] of Object.entries(all)) {
            const old = before.projectShows.get(id)
            if (!old || !project.shows) continue
            // put there by the importer, not by a person
            const kept = project.shows.filter((s) => !newShows.has(s.id) || old.has(s.id))
            if (kept.length !== project.shows.length) {
                project.shows = kept
                project.modified = Date.now()
            }
        }
        return all
    })
}

function placeShows(item: InboxItem, created: { shows: string[]; projects: string[] }): InboxReport {
    const target = item.format === "proplaylist" ? undefined : item.playlistId
    let added = ""

    projects.update((all) => {
        const playlist = target ? all[target] : undefined
        if (playlist && created.shows.length) {
            playlist.shows = [...(playlist.shows || []), ...created.shows.map((id) => ({ id }))]
            playlist.modified = Date.now()
            added = playlist.name || item.playlistName || ""
        }
        return all
    })

    const cache = get(showsCache)
    const allShows = get(shows)
    return {
        ok: true,
        shows: created.shows.map((id) => ({ name: allShows[id]?.name || cache[id]?.name || "", slides: Object.keys(cache[id]?.slides || {}).length })),
        playlist: added || undefined,
        playlists: created.projects.map((id) => get(projects)[id]?.name || "").filter(Boolean)
    }
}

function joinPath(folder: string, ...parts: string[]) {
    const separator = folder.includes("\\") && !folder.includes("/") ? "\\" : "/"
    return [folder.replace(/[/\\]+$/, ""), ...parts].join(separator)
}
