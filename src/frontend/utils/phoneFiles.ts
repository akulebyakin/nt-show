// Files for the phone app: one searchable list of pictures, videos and presentations of this computer,
// and turning a presentation into slides when it is opened from the phone.

import { getDocument, GlobalWorkerOptions } from "pdfjs-dist"
import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import type { NtPhoneFile } from "../../types/NtPhone"
import { VideoPlayer } from "../components/media/video/videoPlayer"
import { encodeFilePath, getExtension } from "../components/helpers/media"
import { getFirstActiveOutput } from "../components/helpers/output"
import { loadShows } from "../components/helpers/setShow"
import { requestMain } from "../IPC/main"
import { mediaFolders, outLocked, playingVideoState, shows, special } from "../stores"
import { importQuietly } from "./ntCloud/inbox"

/** reading a big library on a slow disk takes a while */
const LIST_TIMEOUT = 60 * 1000

/** the last list sent to a phone: nothing outside of it can be opened */
let known = new Map<string, NtPhoneFile>()

export async function getPhoneFiles(): Promise<NtPhoneFile[]> {
    const folders = Object.values(get(mediaFolders))
        .map((a) => a.path || "")
        .filter(Boolean)
    const files = (await requestMain(Main.NT_PHONE_FILES, { folders }, undefined, LIST_TIMEOUT)) || []
    known = new Map(files.map((a) => [a.path, a]))
    return files.map((a) => (a.type === "presentation" ? { ...a, showId: getImported(a) } : a))
}

// PRESENTATIONS

/** which song list entry was made from which file; a newer file with the same name is imported again */
type Imported = { [path: string]: { showId: string; modified: number } }

function getImported(file: NtPhoneFile) {
    const imported = (get(special).ntPresentations as Imported)?.[file.path]
    if (!imported || imported.modified !== file.modified || !get(shows)[imported.showId]) return undefined
    return imported.showId
}

const opening = new Map<string, Promise<string>>()

/** the slides of a presentation: imports the file the first time. Returns the id of the show, or "" when it could not be read. */
export async function openPresentation(path: string): Promise<string> {
    if (!known.has(path)) await getPhoneFiles()
    const file = known.get(path)
    if (!file || file.type !== "presentation") return ""

    const existing = getImported(file)
    if (existing) {
        await loadShows([existing])
        return existing
    }

    // a second tap, or another phone, waits for the same import
    let task = opening.get(path)
    if (!task) {
        task = importPresentation(file).finally(() => opening.delete(path))
        opening.set(path, task)
    }
    return task
}

// one at a time: the import is recognized by the new show that appears
let queue: Promise<unknown> = Promise.resolve()
function importPresentation(file: NtPhoneFile): Promise<string> {
    const task = queue.then(async () => {
        const isPdf = getExtension(file.path) === "pdf"
        if (isPdf && !(await canReadPdf(file.path))) return ""

        const created = await importQuietly(isPdf ? "pdf" : "powerpoint", file.path, true)
        const showId = created.shows[0] || ""
        if (showId) special.update((a) => ({ ...a, ntPresentations: { ...a.ntPresentations, [file.path]: { showId, modified: file.modified } } }))
        return showId
    })
    queue = task.catch(() => null)
    return task
}

/** a broken PDF, or one with a password: the importer would never answer */
async function canReadPdf(path: string) {
    GlobalWorkerOptions.workerSrc = "./assets/pdf.worker.min.mjs"
    const task = getDocument({ url: encodeFilePath(path) })
    try {
        return (await task.promise).numPages > 0
    } catch {
        return false
    } finally {
        task.destroy()
    }
}

// VIDEO

/** pause or play the video on the screen (toggle_playing_media stops the music first when there is any) */
export function togglePlayingVideo() {
    if (get(outLocked)) return

    const output = getFirstActiveOutput()
    const background = output?.out?.background
    const path = background?.path || background?.id
    if (!output?.id || !path) return

    const paused = !!get(playingVideoState)[`${path}_${output.id}`]?.paused
    VideoPlayer.start(path, { paused: !paused, isOnline: background?.type === "player" }, [output.id])
}
