// NT Show: which display an output is on, what it shows, and switching the stage screens between modes

import { get } from "svelte/store"
import { uid } from "uid"
import { OUTPUT } from "../../../types/Channels"
import type { Styles } from "../../../types/Settings"
import { actions, outputDisplay, outputs, stageShows, styles } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { send } from "../../utils/request"
import type { API_stage_output_layout } from "../actions/api"
import { clone, keysToID, sortByName, sortObject } from "../helpers/array"
import { changeStageOutputLayout, defaultLayers, enableStageOutput, refreshOut, toggleOutputs } from "../helpers/output"
import { changeSingleOutputStyle } from "../helpers/showActions"
import { createReadyMode, findFreeDisplay, listModes, toggleLayer, type ConnectedDisplay } from "./screenModeData"

const STAGE_ACTION = "change_stage_output_layout"

// MODES

/** a ready-made mode is saved as a stage layout the first time it is used */
export function ensureMode(modeId: string) {
    if (get(stageShows)[modeId]) return true
    const layout = createReadyMode(modeId, translateText)
    if (!layout) return false

    stageShows.update((a) => ({ ...a, [modeId]: { ...layout, modified: Date.now() } }))
    return true
}

export function getModes(layouts = get(stageShows)) {
    return listModes(layouts, translateText)
}
export function getModeName(modeId: string, layouts = get(stageShows)) {
    return getModes(layouts).find((a) => a.id === modeId)?.name || ""
}

export function setScreenMode(outputId: string, modeId: string) {
    if (!ensureMode(modeId)) return

    outputs.update((a) => {
        if (a[outputId]?.stageOutput) a[outputId].stageOutput = modeId
        return a
    })
}

/** a macro that switches the stage screens to this mode, ready to be dragged onto a slide */
export function createModeMacro(modeId: string) {
    if (!ensureMode(modeId)) return

    const exists = Object.values(get(actions)).some((a) => a.triggers?.length === 1 && a.triggers[0].startsWith(STAGE_ACTION) && a.actionValues?.[a.triggers[0]]?.stageLayoutId === modeId && !a.actionValues[a.triggers[0]].outputId)
    if (exists) {
        newToast("nt.mode_macro_exists")
        return
    }

    const trigger = `${STAGE_ACTION}:${uid(5)}`
    const name = getModeName(modeId)
    actions.update((a) => ({ ...a, [uid()]: { name, triggers: [trigger], actionValues: { [trigger]: { stageLayoutId: modeId } } } }))
    newToast("nt.mode_macro_created")
}

// the mode each stage screen had before the last switch
const previousModes: { [outputId: string]: string } = {}

/** turn on a mode on one stage screen, or on all of them */
export function switchStageMode(data: API_stage_output_layout) {
    ensureMode(data.stageLayoutId)

    const before = getStageModes()
    changeStageOutputLayout(data)
    Object.entries(getStageModes()).forEach(([id, modeId]) => {
        // the same mode again (every slide of a song can have the macro) changes nothing
        if (before[id] && before[id] !== modeId) previousModes[id] = before[id]
    })
}

/** back to what the stage screens showed before the last switch */
export function previousStageMode() {
    Object.entries({ ...previousModes }).forEach(([outputId, stageLayoutId]) => {
        if (get(outputs)[outputId]?.stageOutput && get(stageShows)[stageLayoutId]) switchStageMode({ outputId, stageLayoutId })
    })
}

function getStageModes() {
    const stageScreens = Object.entries(get(outputs)).filter(([_id, a]) => a.stageOutput)
    return Object.fromEntries(stageScreens.map(([id, a]) => [id, a.stageOutput!]))
}

// PHONE

/** screens and modes for the phone app */
export function getScreens() {
    const layouts = get(stageShows)
    const list = sortObject(sortByName(keysToID(get(outputs))), "stageOutput").filter((a: any) => a.enabled) as any[]
    return {
        screens: list.map((a) => ({ id: a.id, name: a.name, stage: !!a.stageOutput, mode: a.stageOutput || "", modeName: a.stageOutput ? getModeName(a.stageOutput, layouts) : "" })),
        modes: getModes(layouts)
    }
}

// DISPLAYS

export const NO_DISPLAY = "none"

export function setOutputDisplay(outputId: string, display: ConnectedDisplay | null) {
    const output = get(outputs)[outputId]
    if (!output) return

    const wasInvisible = !!output.invisible
    outputs.update((a) => {
        a[outputId].invisible = !display
        if (display) {
            const { x, y, width, height } = display.bounds
            a[outputId].bounds = { x, y, width, height }
            a[outputId].screen = display.id.toString()
        }
        return a
    })

    const updated = { ...clone(get(outputs)[outputId]), id: outputId }
    if (!updated.enabled) return
    // the window type is chosen when it is created
    if (wasInvisible !== !display) send(OUTPUT, ["CREATE"], updated)
    if (!display) return

    setTimeout(() => {
        toggleOutputs([outputId], { state: true })
        send(OUTPUT, ["UPDATE_BOUNDS"], updated)
    }, 100)
}

/**
 * A new screen for the musicians goes to a free display.
 * Without one it has no window until a display is chosen, so it never covers the main screen.
 */
export function addStageScreen(displays: ConnectedDisplay[], modeId = "nt_current_next") {
    if (!ensureMode(modeId)) return ""

    const appCenter = { x: window.screenX + window.outerWidth / 2, y: window.screenY + window.outerHeight / 2 }
    const display = findFreeDisplay(get(outputs), displays, appCenter)

    const options: any = { stageOutput: modeId, name: translateText("nt.stage"), invisible: !display }
    if (display) {
        const { x, y, width, height } = display.bounds
        options.bounds = { x, y, width, height }
        options.screen = display.id.toString()
    } else options.bounds = { x: 0, y: 0, width: 1920, height: 1080 }

    const id = enableStageOutput(options)
    if (display && get(outputDisplay)) setTimeout(() => toggleOutputs([id], { state: true }), 500)
    return id
}

// LAYERS

export function getOutputLayers(styleId: string | undefined, stylesList = get(styles)): string[] {
    const layers = stylesList[styleId || ""]?.layers
    return Array.isArray(layers) ? layers : defaultLayers
}

export function setOutputLayer(outputId: string, layer: string, isOn: boolean) {
    const layers = toggleLayer(getOutputLayers(get(outputs)[outputId]?.style), layer, isOn)
    updateOutputStyle(outputId, { layers })
}

// EMPTY EDGES

/** are the empty edges around pictures and videos filled with a blurred copy */
export function hasBlurFill(styleId: string | undefined, stylesList = get(styles)) {
    return stylesList[styleId || ""]?.fit === "blur"
}

export function setBlurFill(outputId: string, isOn: boolean) {
    updateOutputStyle(outputId, { fit: isOn ? "blur" : "contain" })
}

/** these settings belong to the style: an output that shares its style with another one gets its own copy */
function updateOutputStyle(outputId: string, changes: Partial<Styles>) {
    const output = get(outputs)[outputId]
    if (!output) return

    const style = get(styles)[output.style || ""]
    const isShared = Object.entries(get(outputs)).some(([id, a]) => id !== outputId && !a.stageOutput && a.style === output.style)

    if (style && !isShared) {
        styles.update((a) => ({ ...a, [output.style!]: { ...a[output.style!], ...changes } }))
        refreshOut([outputId])
        return
    }

    const styleId = uid()
    const newStyle: Styles = { ...(style ? clone(style) : {}), name: output.name || translateText("main.unnamed"), ...changes }
    styles.update((a) => ({ ...a, [styleId]: newStyle }))
    changeSingleOutputStyle(outputId, styleId)
}
