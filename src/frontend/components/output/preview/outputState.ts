import { get } from "svelte/store"
import type { Output } from "../../../../types/Output"
import { ndiData, outputs, outputState } from "../../../stores"
import { newToast } from "../../../utils/common"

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
