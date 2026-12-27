// NT Show: "Quick actions" in the right-click menu of a slide. Everything chosen here runs when the slide is shown.

import { get } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../../types/IPC/Main"
import { ToMain } from "../../../types/IPC/ToMain"
import type { SlideAction } from "../../../types/Show"
import { destroyMain, receiveToMain, sendMain } from "../../IPC/main"
import { actions, activePopup, activeShow, media, popupData, selected, special } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { getAccess } from "../../utils/profile"
import { audioExtensions, mediaExtensions } from "../../values/extensions"
import { getActionIcon } from "../actions/actions"
import { getMusicName } from "../actions/music"
import { clone, keysToID, sortByName } from "../helpers/array"
import { history } from "../helpers/history"
import { getExtension, getFileName, getMediaLayerType, getMediaStyle, getMediaType, removeExtension } from "../helpers/media"
import { getLayoutRef, isSlideLocked } from "../helpers/show"
import { _show } from "../helpers/shows"
import { withPlaceSettings } from "../helpers/placedMedia"
import { isSameSettings } from "../helpers/placedMediaData"
import { getLightSettings } from "../light/lightData"
import type { ContextMenuItem } from "./contextMenus"
import { STAGE_MODE_ACTION } from "../actions/actionGroups"
import { ensureMode, getModeName } from "../outputs/screenModes"
import { READY_MODES } from "../outputs/screenModeData"
import { getStageQuickAction, hasQuickAction, opensSlide, replaceQuickAction, setQuickAction, setStageQuickAction } from "./quickActionData"

const MACRO = "macro_"
const STAGE_MODE = "stage_mode_"
// more macros than this are chosen in the window
const MACROS_IN_MENU = 5

// these open the window with the settings of the action
const WINDOW_ACTIONS = {
    all_macros: { trigger: "run_action", name: "actions.run_action" },
    // NT Show is connected to Lightkey, or any other desk or program
    light_scene: { trigger: "light_scene", name: "nt.light" },
    light: { trigger: "emit_action", name: "nt.quick_light_name" },
    stage: { trigger: STAGE_MODE_ACTION, name: "actions.change_stage_output_layout" },
    timer: { trigger: "id_start_timer", name: "actions.id_start_timer" }
}

// MENU

export function getQuickActionItems(): (ContextMenuItem | "SEPARATOR")[] {
    const slide = getLayoutRef()?.[get(selected).data?.[0]?.index]
    const current: SlideAction[] = slide?.data?.actions?.slideActions || []

    const macros = getMacros()
    // the ones on this slide are always in the menu, so they can be turned off
    const isOn = (id: string) => hasQuickAction(current, "run_action", id)
    const shown = [...macros.filter((a) => isOn(a.id)), ...macros.filter((a) => !isOn(a.id))].slice(0, Math.max(MACROS_IN_MENU, macros.filter((a) => isOn(a.id)).length))

    const macroItems: (ContextMenuItem | "SEPARATOR")[] = sortByName(shown).map((a) => ({ id: MACRO + a.id, label: a.name || "", translate: false, icon: getActionIcon(a.id), iconColor: "#d497ff", enabled: isOn(a.id) }))
    if (macros.length > shown.length) macroItems.push({ id: "all_macros", label: "nt.quick_all_macros", icon: "actions", iconColor: "#d497ff" })
    if (macroItems.length) macroItems.push("SEPARATOR")

    const stageMode = getStageQuickAction(current, STAGE_MODE_ACTION)
    const stageItems: ContextMenuItem[] = Object.keys(READY_MODES).map((id) => ({ id: STAGE_MODE + id, label: `${translateText("nt.stage")}: ${getModeName(id)}`, translate: false, icon: "stage", iconColor: "#6effbe", enabled: stageMode === id }))

    return [
        ...macroItems,
        { id: "background", label: "nt.quick_background", icon: "video", iconColor: "#7d81ff" },
        { id: "music", label: "nt.quick_music", icon: "music", iconColor: "#7d81ff", enabled: hasQuickAction(current, "start_music") },
        { id: "light", label: "nt.quick_light", tooltip: "nt.quick_light_tip", icon: "light", iconColor: "#fff1ad" },
        { id: "timer", label: "nt.quick_timer", icon: "timer", iconColor: "#fca4ff" },
        "SEPARATOR",
        ...stageItems,
        { id: "stage", label: "nt.quick_stage", icon: "stage", iconColor: "#6effbe" },
        "SEPARATOR",
        { id: "clear_background", label: "clear.background", icon: "image", iconColor: "#ff5454", enabled: hasQuickAction(current, "clear_background") },
        { id: "clear_audio", label: "clear.audio", icon: "audio", iconColor: "#ff5454", enabled: hasQuickAction(current, "clear_audio") },
        "SEPARATOR",
        { id: "other", label: "nt.quick_other", icon: "add", iconColor: "var(--secondary)" }
    ]
}

function getMacros() {
    const profile = getAccess("actions")
    if (profile.global === "none") return []
    return sortByName(keysToID(get(actions))).filter((a) => !a.tags?.some((tagId) => profile[tagId] === "none"))
}

// CLICK

/** "other" is not handled here: it opens the list with all the actions */
export function runQuickAction(id: string, selectedIndexes: number[], wasOn: boolean) {
    const indexes = getEditableSlides(selectedIndexes)
    if (!indexes.length) return

    if (id === "background") return pickFile("Media", mediaExtensions, (path) => setBackground(path, indexes))
    if (id === "music") return pickFile("Audio", audioExtensions, (path) => updateActions(indexes, (list) => replaceQuickAction(list, createAction("start_music", { path }, getMusicName(path)))))
    if (id === "light" && getLightSettings(get(special).lightkey).host) id = "light_scene"
    if (WINDOW_ACTIONS[id]) return openWindow(WINDOW_ACTIONS[id], indexes)

    if (id.startsWith(STAGE_MODE)) {
        const modeId = id.slice(STAGE_MODE.length)
        if (!ensureMode(modeId)) return

        const action = wasOn ? null : createStageAction(modeId)
        updateActions(indexes, (list) => setStageQuickAction(list, STAGE_MODE_ACTION, action && clone(action)))
        return
    }

    if (id.startsWith(MACRO)) {
        const macroId = id.slice(MACRO.length)
        const macro = get(actions)[macroId]
        if (!macro) return
        if (!wasOn && opensSlide(macro, indexes)) {
            newToast("nt.quick_loop")
            return
        }

        updateActions(indexes, (list) => setQuickAction(list, createAction("run_action", { id: macroId }, macro.name), !wasOn))
        return
    }

    updateActions(indexes, (list) => setQuickAction(list, createAction(id), !wasOn))
}

function getEditableSlides(indexes: number[]) {
    const showId = get(activeShow)?.id || ""
    const ref = getLayoutRef()
    return indexes.filter((i) => ref[i] && !isSlideLocked(showId, ref[i].id))
}

function createAction(trigger: string, value?: any, name = ""): SlideAction {
    return { id: uid(), triggers: [trigger], ...(name ? { name } : {}), actionValues: value ? { [trigger.split(":")[0]]: value } : {} }
}

// like in the window with the settings: the value belongs to the unique trigger
function createStageAction(modeId: string): SlideAction {
    const trigger = `${STAGE_MODE_ACTION}:${uid(5)}`
    return { id: uid(), triggers: [trigger], name: getModeName(modeId), actionValues: { [trigger]: { stageLayoutId: modeId } } }
}

function updateActions(indexes: number[], update: (list: SlideAction[] | undefined) => SlideAction[]) {
    const ref = getLayoutRef()
    const data = indexes.map((i) => {
        const slideData = clone(ref[i]?.data?.actions) || {}
        return { ...slideData, slideActions: update(slideData.slideActions) }
    })

    history({ id: "SHOW_LAYOUT", newData: { key: "actions", data, indexes } })
}

function openWindow({ trigger, name }: { trigger: string; name: string }, indexes: number[]) {
    // the window expects a unique trigger for actions that can be added many times
    const action = createAction(`${trigger}:${uid(5)}`, undefined, translateText(name))
    updateActions(indexes, (list) => [...(list || []), clone(action)])

    // closed without choosing anything: the action is removed again
    popupData.set({ id: action.id, mode: "slide", indexes, existing: [], removeIfEmpty: action.triggers[0] })
    activePopup.set("action")
}

function setBackground(path: string, indexes: number[]) {
    const type = getMediaType(getExtension(path))
    const isForeground = getMediaLayerType(path, getMediaStyle(get(media)[path], undefined)) === "foreground"

    // the same as dropping the file onto the slide
    let newMedia: any = { path, name: removeExtension(getFileName(path)), type }
    if (type === "video") Object.assign(newMedia, { muted: !isForeground, loop: !isForeground })
    if (isForeground) newMedia.videoType = "foreground"
    newMedia = withPlaceSettings(newMedia, path)

    const existing = _show()
        .media()
        .get()
        .find((a) => a.path === path && isSameSettings(a.settings, newMedia.settings) && (a.repeat ?? null) === (newMedia.repeat ?? null))
    const mediaId = existing?.key || _show().media().add(newMedia)

    history({ id: "SHOW_LAYOUT", newData: { key: "background", data: mediaId, indexes } })
}

let fileListener = ""
function pickFile(name: string, extensions: string[], picked: (path: string) => void) {
    if (fileListener) destroyMain(fileListener)

    const id = uid()
    const showId = get(activeShow)?.id
    const layoutId = _show().get("settings.activeLayout")

    fileListener = receiveToMain(ToMain.OPEN_FILE2, (data) => {
        if (data.id !== id || data.channel !== "MEDIA") return
        destroyMain(fileListener)
        fileListener = ""

        // another song was opened in the meantime
        if (get(activeShow)?.id !== showId || _show().get("settings.activeLayout") !== layoutId) return
        if (data.files?.[0]) picked(data.files[0])
    })
    sendMain(Main.OPEN_FILE, { channel: "MEDIA", id, filter: { name, extensions }, multiple: false })
}
