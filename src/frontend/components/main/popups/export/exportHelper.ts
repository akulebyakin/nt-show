import { get } from "svelte/store"
import { activeProject, activeShow, projects, selected, shows, showsCache } from "../../../../stores"
import { getSlideThumbnail } from "../../../helpers/media"
import { getLayoutRef } from "../../../helpers/show"

/** `logo`: file name in public/import-logos, `icon`: an icon of the app instead */
export const exportFormats: { id: string; name: string; hint: string; logo?: string; icon?: string }[] = [
    { id: "project", name: "nt.transfer_playlist", hint: ".project", icon: "project" }, // many shows in one file
    { id: "proPlaylist", name: "nt.transfer_pro_playlist", hint: ".proPlaylist", logo: "propresenter" },
    { id: "show", name: "nt.transfer_song", hint: ".show", icon: "slide" }, // (json) - can also just be copied from the Shows folder
    { id: "pro", name: "nt.transfer_pro_song", hint: ".pro", logo: "propresenter" },
    { id: "pdf", name: "PDF", hint: ".pdf", logo: "pdf" },
    { id: "txt", name: "formats.text", hint: ".txt", logo: "txt" },
    { id: "image", name: "nt.transfer_images", hint: ".jpg", logo: "jpg" }
]

export const getShowIdsFromType = {
    project: (onlyShows = true, projectId = get(activeProject)) => {
        if (!projectId) return

        const projectShows = (get(projects)[projectId]?.shows || []).filter((a) => (onlyShows ? (a?.type || "show") === "show" : true))
        return projectShows.map(({ id }) => id)
    },
    selected_shows: () => {
        if (!get(selected).id?.includes("show")) {
            const showId = getActiveShowId()
            return showId ? [showId] : []
        }

        return get(selected).data.map(({ id }) => id)
    },
    all_shows: () => {
        return Object.keys(get(shows))
    }
}

export function getActiveShowId() {
    if (!get(activeShow) || (get(activeShow)!.type || "show") !== "show") return ""
    return get(activeShow)!.id || ""
}

export async function convertShowSlidesToImages(showId: string) {
    const show = get(showsCache)[showId]
    if (!show) return []

    const layoutRef = getLayoutRef(showId)
    const layoutId = show.settings.activeLayout

    let currentBackground = ""
    const thumbnails: string[] = []
    const batchSize = 8
    for (let i = 0; i < layoutRef.length; i += batchSize) {
        const batch = layoutRef.slice(i, i + batchSize)
        await Promise.all(
            batch.map(async (ref, j) => {
                if (ref.data.disabled) return

                const background = ref.data.background || ""
                let backgroundImage = show.media[background]?.path || currentBackground
                if (ref.data.actions?.clearBackground) backgroundImage = ""
                if (!background || show.media[background]?.loop !== false) currentBackground = backgroundImage

                const overlays = ref.data.overlays
                const thumbnail = await getSlideThumbnail({ showId, layoutId, index: ref.layoutIndex }, { backgroundImage, overlays }, true)
                thumbnails[i + j] = thumbnail
            })
        )
    }

    return thumbnails
}
