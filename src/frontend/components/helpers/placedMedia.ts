// NT Show: reads and changes the settings of backgrounds in the library and in the places where they were added

import { get } from "svelte/store"
import type { ActiveEdit, MediaSettings, PlacedMediaRef } from "../../../types/Main"
import type { Projects, ProjectShowRef, ShowRef } from "../../../types/Projects"
import type { OutBackground } from "../../../types/Show"
import { activeProject, editingProjectTemplate, media, outputs, projects, projectTemplates, showsCache, styles } from "../../stores"
import { VideoPlayer } from "../media/video/videoPlayer"
import { copyFileRepeat } from "../media/video/videoRepeat"
import { clone } from "./array"
import { pickSettings, resolveSettings, settingsForNewPlace } from "./placedMediaData"
import { _show } from "./shows"

/** call before the settings of a file in the library change: places without a copy keep what they have now */
export function keepPlacedSettings(paths: string[]) {
    media.update((a) => {
        paths.forEach((path) => {
            if (!path || a[path]?.placedSettings) return
            a[path] = { ...a[path], placedSettings: pickSettings(a[path]) }
        })
        return a
    })
}

/** settings to store together with a file that is added somewhere */
export function getNewPlaceSettings(path: string | undefined): MediaSettings | undefined {
    return settingsForNewPlace(get(media)[path || ""])
}

/** adds the current settings and the repeat choice to a new slide background or playlist item, if it has none */
export function withPlaceSettings<T extends object>(place: T & { settings?: MediaSettings }, path: string | undefined): T & { settings?: MediaSettings } {
    place = { ...copyFileRepeat(path, (place as { type?: string }).type), ...place }
    if (place.settings) return place
    const settings = getNewPlaceSettings(path)
    return settings ? { ...place, settings } : place
}

export function getPlaceSettings(path: string | undefined, own: MediaSettings | undefined): MediaSettings {
    return resolveSettings(get(media)[path || ""], own)
}

// PLACES

/** playlist item that is open, if the open file is one */
export function getOpenedProjectRef(show: ShowRef | ProjectShowRef | null | undefined): PlacedMediaRef | null {
    if (show?.index === undefined || !show.id) return null

    const template = !!get(editingProjectTemplate)
    const projectId = (template ? get(editingProjectTemplate) : get(activeProject)) || ""
    const ref: PlacedMediaRef = { type: "project", projectId, index: show.index, id: show.id, ...(template ? { template } : {}) }
    return getProjectItem(ref) ? ref : null
}

function getProjectItem(ref: PlacedMediaRef) {
    if (ref.type !== "project") return null
    const item = get(ref.template ? projectTemplates : projects)[ref.projectId]?.shows?.[ref.index]
    return item?.id === ref.id ? item : null
}

/** the place that is being edited, or null if it is the file in the library */
export function getEditedPlace(edit: ActiveEdit, show: ShowRef | null, mediaId: string): PlacedMediaRef | null {
    if (edit.id === mediaId && edit.data?.placed) return edit.data.placed
    return show?.id === mediaId ? getOpenedProjectRef(show) : null
}

export function getOwnSettings(ref: PlacedMediaRef): MediaSettings | undefined {
    if (ref.type === "project") return getProjectItem(ref)?.settings
    if (ref.type === "style") return get(styles)[ref.id]?.backgroundSettings
    const show = get(showsCache)[ref.showId]
    if (ref.type === "slide") return show?.slides?.[ref.slideId]?.settings?.backgroundSettings
    return show?.media?.[ref.mediaIds[0]]?.settings
}

export function setOwnSettings(ref: PlacedMediaRef, settings: MediaSettings) {
    if (ref.type === "project") {
        if (!getProjectItem(ref)) return
        const update = (a: Projects) => {
            a[ref.projectId].shows[ref.index].settings = settings
            a[ref.projectId].modified = Date.now()
            return a
        }
        if (ref.template) projectTemplates.update(update)
        else projects.update(update)
    } else if (ref.type === "style") {
        styles.update((a) => {
            if (a[ref.id]) a[ref.id].backgroundSettings = settings
            return a
        })
    } else {
        const show = get(showsCache)[ref.showId]
        if (!show || show.locked) return
        if (ref.type === "slide") {
            const slideSettings = show.slides?.[ref.slideId]?.settings
            _show(ref.showId)
                .slides([ref.slideId])
                .set({ key: "settings", value: { ...slideSettings, backgroundSettings: settings } })
        } else
            _show(ref.showId)
                .media([...ref.mediaIds])
                .set({ key: "settings", value: settings })
    }

    // the same background on the screen
    let path = ""
    outputs.update((a) => {
        Object.values(a).forEach((output) => {
            const background = output?.out?.background
            if (!background?.settings || !isSamePlace(background.placed, ref)) return
            background.settings = clone(settings)
            path = background.path || background.id || ""
        })
        return a
    })
    if (path) VideoPlayer.applySettings(path, clone(settings))
}

function isSamePlace(a: PlacedMediaRef | undefined, b: PlacedMediaRef) {
    if (!a || a.type !== b.type) return false
    if (a.type === "show" && b.type === "show") return a.showId === b.showId && a.mediaIds.some((id) => b.mediaIds.includes(id))
    return JSON.stringify(a) === JSON.stringify(b)
}

/** volume of the video on the screen: it is kept in the place that the video was started from */
export function setLiveVolume(path: string, background: OutBackground | null | undefined, volume: number) {
    if (background?.settings) {
        const settings = { ...background.settings, volume }
        if (background.placed) setOwnSettings(background.placed, settings)
        VideoPlayer.applySettings(path, settings)
        return
    }

    keepPlacedSettings([path])
    media.update((a) => ({ ...a, [path]: { ...a[path], volume } }))
    VideoPlayer.applySettings(path)
}
