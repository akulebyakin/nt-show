// NT Show: media inspector: which files it shows, and reading and changing their settings.
// A file in a playlist or a song has its own settings, the same file in the library is not changed.

import { get } from "svelte/store"
import type { MediaMarker, Media } from "../../../../types/Show"
import type { MediaSettings, MediaStyle, PlacedMediaRef } from "../../../../types/Main"
import type { ProjectShowRef, ShowRef } from "../../../../types/Projects"
import { AudioAnalyser } from "../../../audio/audioAnalyser"
import { AudioPlayer } from "../../../audio/audioPlayer"
import { activePopup, activeShow, media, outputs, popupData, projects, projectTemplates, showsCache, special, videoMarkers } from "../../../stores"
import { clone } from "../../helpers/array"
import { getExtension, getMediaLayerType, getMediaType } from "../../helpers/media"
import { getOpenedProjectRef, getOwnSettings, keepPlacedSettings, setOwnSettings } from "../../helpers/placedMedia"
import { resolveSettings } from "../../helpers/placedMediaData"
import { _show } from "../../helpers/shows"
import { VideoPlayer } from "../video/videoPlayer"
import { setFileRepeat } from "../video/videoRepeat"
import { getPlacedRepeat, resolveRepeat } from "../video/videoRepeatData"
import { sortMarkers } from "./playback"

export type InspectorFile = { path: string; type: "video" | "image" | "audio"; placed: PlacedMediaRef | null }

// OPEN

export function openInspector(files: InspectorFile[]) {
    if (!files.length) return
    popupData.set({ files })
    activePopup.set("media_inspector")
}

/** the files that were right-clicked */
export function getInspectorFiles(selection: { id: string | null; data: any[] } | null | undefined, contextElem: HTMLElement | null | undefined, openedShow: ShowRef | ProjectShowRef | null): InspectorFile[] {
    const isPreview = !!contextElem && ["#media_preview", "#audio_preview"].some((a) => contextElem.classList.contains(a))
    const isSelected = ["media", "audio", "show"].includes(selection?.id || "") && !!selection?.data?.length
    const items: any[] = isPreview || !isSelected ? (openedShow ? [openedShow] : []) : selection!.data

    return items
        .map((item) => {
            const path: string = item?.path || item?.id || ""
            const type = getMediaType(getExtension(path))
            if (!path || path.startsWith("data:") || !["video", "image", "audio"].includes(type)) return null
            return { path, type, placed: type === "audio" ? null : getPlace(item, isPreview || selection?.id === "show") } as InspectorFile
        })
        .filter((a): a is InspectorFile => !!a)
}

function getPlace(item: any, isPlaylistItem: boolean): PlacedMediaRef | null {
    if (item.mediaIds?.length) return { type: "show", showId: get(activeShow)?.id || "", mediaIds: item.mediaIds }
    return isPlaylistItem ? getOpenedProjectRef(item) : null
}

// SETTINGS

export function getSettings(file: InspectorFile, _updater: any = null): MediaStyle {
    const data = get(media)[file.path]
    return (file.placed ? resolveSettings(data, getOwnSettings(file.placed)) : data) || {}
}

/** a value that is undefined goes back to the default */
export function changeSettings(file: InspectorFile, changes: Partial<MediaStyle>) {
    if (file.placed) {
        setOwnSettings(file.placed, withChanges(getSettings(file), changes) as MediaSettings)
        return
    }

    if (file.type !== "audio") keepPlacedSettings([file.path])
    changeLibrary(file.path, changes)

    if (file.type === "audio") applyToAudio(file.path, changes)
    else if (file.type === "video") {
        const playing = VideoPlayer.getPlaying(file.path)
        if (playing && !playing.settings) VideoPlayer.applySettings(file.path)
    }
}

/** things that are the same everywhere the file is used, for example its thumbnail */
export function changeLibrary(path: string, changes: Partial<MediaStyle>) {
    media.update((a) => ({ ...a, [path]: withChanges(a[path] || {}, changes) }))
}

function withChanges(data: MediaStyle, changes: Partial<MediaStyle>): MediaStyle {
    const result: any = clone({ ...data, ...changes })
    Object.keys(changes).forEach((key) => changes[key] === undefined && delete result[key])
    return result
}

function applyToAudio(path: string, changes: Partial<MediaStyle>) {
    if (!AudioPlayer.audioExists(path)) return
    if ("volume" in changes) AudioPlayer.updateVolume(path)
    if ("pitch" in changes) AudioPlayer.setPitch(path, changes.pitch ?? 0)
    if ("tempo" in changes) AudioPlayer.setTempo(path, changes.tempo ?? 1)
    if ("channels" in changes) AudioAnalyser.updateChannels(path, changes.channels || [])
}

// REPEAT

export type PlayMode = "stop" | "loop" | "count" | "time" | "next"

function getProjectItem(ref: PlacedMediaRef | null) {
    if (ref?.type !== "project") return null
    return get(ref.template ? projectTemplates : projects)[ref.projectId]?.shows?.[ref.index] || null
}

function getShowMedia(ref: PlacedMediaRef | null): Media | null {
    return ref?.type === "show" ? get(showsCache)[ref.showId]?.media?.[ref.mediaIds[0]] || null : null
}

function isRepeating(file: InspectorFile, settings: MediaStyle): boolean {
    if (file.type === "audio") return !!settings.loop

    const setting = get(special).backgroundVideoEnd
    const isBackground = getMediaLayerType(file.path, settings) === "background"
    const showMedia = getShowMedia(file.placed)
    if (showMedia) return resolveRepeat(getPlacedRepeat(showMedia), showMedia.loop !== false, setting)
    const item = getProjectItem(file.placed)
    if (item) return resolveRepeat(getPlacedRepeat(item, true), typeof item.loop === "boolean" ? item.loop : isBackground, setting)
    return resolveRepeat(get(media)[file.path]?.loop, isBackground, setting)
}

export function getPlayMode(file: InspectorFile, settings: MediaStyle, _updater: any = null): PlayMode {
    if (!isRepeating(file, settings)) return file.type === "audio" && settings.playNext ? "next" : "stop"
    return settings.playCount ? "count" : settings.playTime ? "time" : "loop"
}

export function setPlayMode(file: InspectorFile, mode: PlayMode) {
    if (file.type === "audio") {
        changeSettings(file, { loop: mode === "loop", playNext: mode === "next" || undefined })
        return
    }

    setRepeat(file, mode !== "stop")
    changeSettings(file, { playCount: mode === "count" ? 2 : undefined, playTime: mode === "time" ? 60 : undefined })
}

function setRepeat(file: InspectorFile, repeat: boolean) {
    const ref = file.placed
    if (ref?.type === "project") {
        // a video of the type "background" is still a background when it does not repeat
        const isBackground = getMediaLayerType(file.path, getSettings(file)) === "background"
        changeProjectItem(ref, isBackground ? { repeat } : { repeat, loop: repeat })
    } else if (ref?.type === "show") {
        if (repeat && getShowMedia(ref)?.loop === false) changeShowMedia(ref, "loop", undefined)
        changeShowMedia(ref, "repeat", repeat)
    } else setFileRepeat([file.path], repeat)

    // the same video on the screen
    Object.entries(get(outputs)).forEach(([outputId, output]) => {
        const background = output?.out?.background
        if (!background || (background.path || background.id) !== file.path) return
        if (JSON.stringify(background.placed || null) !== JSON.stringify(ref)) return
        VideoPlayer.setLoop(file.path, repeat, outputId)
    })
}

function changeProjectItem(ref: PlacedMediaRef, changes: object) {
    if (ref.type !== "project") return
    const store = ref.template ? projectTemplates : projects
    store.update((a) => {
        if (!a[ref.projectId]?.shows?.[ref.index]) return a
        Object.assign(a[ref.projectId].shows[ref.index], changes)
        a[ref.projectId].modified = Date.now()
        return a
    })
}

function changeShowMedia(ref: PlacedMediaRef, key: string, value: any) {
    if (ref.type !== "show" || get(showsCache)[ref.showId]?.locked) return
    _show(ref.showId)
        .media([...ref.mediaIds])
        .set({ key, value })
}

// NAME

/** the name in the playlist or in the song, the name of the file stays the same */
export function getPlacedName(file: InspectorFile, _updater: any = null): string {
    return getProjectItem(file.placed)?.name || getShowMedia(file.placed)?.name || ""
}

export function setPlacedName(file: InspectorFile, name: string) {
    if (file.placed?.type === "project") changeProjectItem(file.placed, { name })
    else if (file.placed) changeShowMedia(file.placed, "name", name)
}

// MARKERS

export const MARKER_COLORS = ["#ffd166", "#69a3f1", "#5fd08a", "#ff8a5c", "#c792ea", "#e6e8eb"]

export function setMarkers(path: string, markers: MediaMarker[]) {
    videoMarkers.update((a) => {
        const updated = { ...a, [path]: sortMarkers(markers) }
        if (!markers.length) delete updated[path]
        return updated
    })
}
