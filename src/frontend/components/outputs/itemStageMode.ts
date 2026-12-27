// NT Show: a song, presentation or file can have its own stage mode, it is turned on when the item goes on the screen.
// A song keeps it in its own file (works in every service), other items keep it in the playlist.

import { get } from "svelte/store"
import type { Selected } from "../../../types/Main"
import type { Outputs } from "../../../types/Output"
import type { ProjectShowRef } from "../../../types/Projects"
import { activeProject, activeShow, projects, showsCache, stageShows } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import type { ContextMenuItem } from "../context/contextMenus"
import { loadShows } from "../helpers/setShow"
import { stageOutputs } from "../output/mainLock"
import { findProjectItem, getShownItem, isShow, type ShownItem } from "./itemStageModeData"
import { ensureMode, getModes, switchStageMode } from "./screenModes"

// ON THE SCREEN

let shownKey = ""
export function startItemStageModes() {
    // the stage has its own slide while the main screen is locked
    stageOutputs.subscribe((list: Outputs) => {
        const item = getShownItem(Object.values(list).find((a) => a.enabled && a.active !== false && !a.stageOutput)?.out)
        const key = item ? `${item.type}_${item.id}_${item.index ?? ""}` : ""
        if (key === shownKey) return
        shownKey = key

        const modeId = item && getShownMode(item)
        // after this change of the outputs, but before the macros of the slide: they can choose another mode
        if (modeId) queueMicrotask(() => switchStageMode({ stageLayoutId: modeId }))
    })
}

function getShownMode(item: ShownItem) {
    if (item.type === "show") return get(showsCache)[item.id]?.settings?.stageMode || ""

    const items = get(projects)[get(activeProject) || ""]?.shows || []
    return findProjectItem(items, item, get(activeShow)?.index)?.stageMode || ""
}

// MENU

type SelectedItem = { id: string; type?: string; index?: number }

export function getItemStageMode(item: SelectedItem | undefined) {
    if (!item) return ""
    if (isShow(item.type)) return get(showsCache)[item.id]?.settings?.stageMode || ""
    return get(projects)[get(activeProject) || ""]?.shows?.[item.index ?? -1]?.stageMode || ""
}

export function getItemStageModeItems(selected: Selected): (ContextMenuItem | "SEPARATOR")[] {
    const items = getSelectedItems(selected)
    const current = getItemStageMode(items[0])
    // a song that was not opened yet is not loaded, the check mark is there the next time
    const toLoad = items.filter((a) => isShow(a.type) && !get(showsCache)[a.id]).map((a) => a.id)
    if (toLoad.length) loadShows(toLoad)

    return [{ id: "", label: "nt.stage_mode_keep", icon: "stage", enabled: !current }, "SEPARATOR", ...getModes(get(stageShows)).map((a) => ({ id: a.id, label: a.name, translate: false, icon: "stage", iconColor: "#6effbe", enabled: a.id === current }))]
}

function getSelectedItems(selected: Selected | null): SelectedItem[] {
    return (selected?.data || []).filter((a) => a?.id)
}

export async function setItemStageMode(selected: Selected | null, modeId: string) {
    const items = getSelectedItems(selected)
    if (!items.length || (modeId && !ensureMode(modeId))) return

    const projectId = get(activeProject) || ""
    const showIds = items.filter((a) => isShow(a.type)).map((a) => a.id)
    const indexes = items.filter((a) => !isShow(a.type) && a.index !== undefined).map((a) => a.index!)

    if (showIds.length) {
        await loadShows(showIds)
        const locked = showIds.some((id) => get(showsCache)[id]?.locked)
        showsCache.update((a) => {
            showIds.forEach((id) => {
                if (a[id]?.settings && !a[id].locked) a[id].settings = withMode(a[id].settings, modeId)
            })
            return a
        })
        if (locked) newToast("show.locked")
    }

    if (indexes.length) {
        projects.update((a) => {
            const list = a[projectId]?.shows
            if (!list) return a
            indexes.forEach((index) => {
                if (list[index]) list[index] = withMode<ProjectShowRef>(list[index], modeId)
            })
            return a
        })
    }

    if (modeId) newToast(`${translateText("nt.stage_mode_set")} ${getModes().find((a) => a.id === modeId)?.name || ""}`)
}

function withMode<T extends { stageMode?: string }>(item: T, modeId: string): T {
    const updated = { ...item }
    if (modeId) updated.stageMode = modeId
    else delete updated.stageMode
    return updated
}
