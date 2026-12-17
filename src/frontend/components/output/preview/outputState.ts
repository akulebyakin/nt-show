import { get } from "svelte/store"
import type { Output, Outputs } from "../../../../types/Output"
import { activePage, currentOutputSettings, ndiData, outputs, outputState, settingsTab } from "../../../stores"
import { newToast } from "../../../utils/common"
import { keysToID } from "../../helpers/array"
import { startRtmpStreaming, startStreaming, stopRtmpStreaming, stopStreaming } from "../../helpers/output"
import { hasStreamableDestination } from "../../helpers/rtmpDestinations"

type OutputWithId = Output & { id: string }

/** the output that is set up for streaming */
export function getStreamOutput(outputs: Outputs) {
    return (keysToID(outputs) as OutputWithId[]).find((a) => a.enabled && (a.rtmp || a.webrtc))
}
export function getStreamData(output: Output | undefined) {
    return output?.rtmp ? output.rtmpData : output?.webrtcData
}
export function canStream(output: Output | undefined) {
    if (!output) return false
    return output.rtmp ? hasStreamableDestination(output.rtmpData) : !!output.webrtcData?.url
}

/** starts or stops the stream, or opens the settings if it has no destination yet */
export function toggleStream(output: OutputWithId | undefined) {
    if (!output || !canStream(output)) return openOutputSettings(output?.id)

    // both stop functions ask for a confirmation
    const isStreaming = !!getStreamData(output)?.streaming
    if (output.rtmp) isStreaming ? stopRtmpStreaming(output.id, true) : startRtmpStreaming(output.id)
    else isStreaming ? stopStreaming(output.id, true) : startStreaming(output.id)
}

export function openOutputSettings(outputId = "") {
    if (outputId) currentOutputSettings.set(outputId)
    settingsTab.set("display_settings")
    activePage.set("settings")
}

/** the audience can see this output: its window is open or someone receives its signal */
export function isOutputShown(output: Output & { id: string }) {
    if (get(outputState).find((a) => a.id === output.id)?.active === true) return true
    if (get(ndiData)[output.id]?.connections > 0) return true
    return !!(output.rtmp ? output.rtmpData?.streaming : output.webrtcData?.streaming)
}

/** lock/unlock one output, with "only" lock every other one (or unlock all if it is the only active one) */
export function toggleOutputLock(id: string, only = false) {
    if (Object.values(get(outputs)).filter((a) => a.enabled).length <= 1) return

    outputs.update((a) => {
        if (!a[id]) return a

        if (only) {
            let newState = false
            const allActive = Object.values(a).filter((a) => !a.stageOutput && a.active)
            if ((allActive.length === 1 && a[id].active) || a[id].stageOutput) newState = true

            Object.keys(a).forEach((id) => {
                a[id].active = a[id].stageOutput ? true : newState
            })
            a[id].active = true
            return a
        }

        a[id].active = a[id].stageOutput ? true : !a[id].active

        const activeList = Object.values(a).filter((a) => !a.stageOutput && a.enabled && a.active === true)
        if (!activeList.length) {
            a[id].active = true
            newToast("toast.one_output")
        }

        return a
    })
}
