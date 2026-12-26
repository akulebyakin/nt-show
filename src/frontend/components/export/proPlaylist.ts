// Export a playlist as a ProPresenter playlist (.proPlaylist).
// The file is written by src/electron/data/propresenter/proPlaylistExport.ts.

import { get } from "svelte/store"
import { EXPORT } from "../../../types/Channels"
import type { Project } from "../../../types/Projects"
import { shows, showsCache, special } from "../../stores"
import { translateText } from "../../utils/language"
import { send } from "../../utils/request"
import { getFileName, getMedia, isLocalFile } from "../helpers/media"
import { loadShows } from "../helpers/setShow"
import { formatToFileName } from "../helpers/show"

const SUPPORTED_TYPES = ["show", "section", "image", "video", "audio"]

/** names of the items that ProPresenter has no place for (cameras, overlays, PDF files...) */
export function getSkippedItems(project: Project | undefined): string[] {
    return (project?.shows || [])
        .filter((item) => {
            const type = item.type || "show"
            return !SUPPORTED_TYPES.includes(type) || (type === "show" && !get(shows)[item.id])
        })
        .map((item) => item.name || getFileName(item.id) || translateText("main.unnamed"))
}

export async function exportProPlaylist(project: Project) {
    const items = project.shows || []
    const showIds = [...new Set(items.filter((a) => (a.type || "show") === "show").map((a) => a.id))].filter((id) => get(shows)[id])
    await loadShows(showIds)

    // a synced playlist can have the paths of another computer: find the files on this one
    const files = new Set(items.filter((a) => ["image", "video", "audio"].includes(a.type || "")).map((a) => a.id))
    showIds.forEach((id) => Object.values(get(showsCache)[id]?.media || {}).forEach((media) => media.path && files.add(media.path)))
    const resolvedPaths: Record<string, string> = {}
    for (const path of files) {
        if (!isLocalFile(path)) continue
        const found = (await getMedia(path))?.path
        if (found && found !== path) resolvedPaths[path] = found
    }

    send(EXPORT, ["PRO_PLAYLIST"], {
        name: formatToFileName(project.name),
        items,
        showNames: showIds.map((id) => get(shows)[id].name),
        includeMedia: get(special).projectIncludeMedia ?? true,
        resolvedPaths
    })
}
