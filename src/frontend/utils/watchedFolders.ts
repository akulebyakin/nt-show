// folders of the media library that are watched for new files (Google Drive for desktop)

import { get, writable } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import type { WatchedFolderStatus } from "../../types/WatchedFolders"
import { clearMediaCaches, mediaRefresh } from "../components/helpers/media"
import { receiveToMain, sendMain } from "../IPC/main"
import { mediaFolders } from "../stores"

/** by folder path */
export const watchedFolders = writable<Record<string, WatchedFolderStatus>>({})
/** the folder where files were added, changed or removed last */
export const changedFolder = writable<{ path: string } | null>(null)

let started = false
export function startWatchedFolders() {
    if (started) return
    started = true

    receiveToMain(ToMain.WATCHED_FOLDER, ({ isChanged, ...status }) => {
        watchedFolders.update((a) => ({ ...a, [status.path]: status }))
        if (!isChanged) return

        // a file that was missing may be here now
        clearMediaCaches()
        mediaRefresh.update((a) => a + 1)
        changedFolder.set({ path: status.path })
    })

    let previous = ""
    mediaFolders.subscribe(() => {
        const paths = getPaths()
        const key = JSON.stringify(paths)
        if (key === previous || (!paths.length && !previous)) return
        previous = key

        watchedFolders.update((a) => Object.fromEntries(Object.entries(a).filter(([path]) => paths.includes(path))))
        sendMain(Main.WATCH_FOLDERS, { paths })
    })
}

function getPaths() {
    const paths = Object.values(get(mediaFolders)).filter((a) => a?.watch && a.path)
    return [...new Set(paths.map((a) => a.path!))]
}
