// NT Show: while the main screen is locked, slides go to the stage screens only.
// What the stage shows instead of the main screen is kept here, "outputs" is never touched by it.

import { derived, get, writable } from "svelte/store"
import type { OutData, Outputs } from "../../../types/Output"
import { outLocked, outputs } from "../../stores"

/** layers the stage shows instead of the ones on this (main) output */
export type StageOnly = { [outputId: string]: Partial<Pick<OutData, "slide" | "background">> }

export const stageOnly = writable<StageOnly>({})

/** outputs as the stage screens see them */
export function withStageOnly(list: Outputs, layers: StageOnly): Outputs {
    const ids = Object.keys(layers).filter((id) => list[id])
    if (!ids.length) return list

    const seen = { ...list }
    ids.forEach((id) => (seen[id] = { ...list[id], out: { ...list[id].out, ...layers[id] } }))
    return seen
}

export const stageOutputs = derived([outputs, stageOnly], ([$outputs, $stageOnly]) => withStageOnly($outputs, $stageOnly))

/** what the operator is controlling: the stage while the main screen is locked */
export const controlledOutputs = derived([outputs, stageOutputs, outLocked], ([$outputs, $stageOutputs, $outLocked]) => ($outLocked ? $stageOutputs : $outputs))

// a deliberate click (double click or Alt) passes the lock
let passing = false
export function isPassingLock() {
    return passing
}
/** only covers what runs synchronously, so nothing else can slip through meanwhile */
export function passLock<T>(run: () => T, pass = true): T {
    const previous = passing
    passing = pass
    try {
        return run()
    } finally {
        passing = previous
    }
}

export function isMainLocked() {
    return get(outLocked) && !passing
}

/** the second click of a double click, or a click with Alt held */
export function isMainClick(e: { altKey?: boolean; detail?: any } | null | undefined) {
    return !!e?.altKey || Number(e?.detail) >= 2
}

// the stage follows the main screen again
outLocked.subscribe((locked) => {
    if (!locked && Object.keys(get(stageOnly)).length) stageOnly.set({})
})
