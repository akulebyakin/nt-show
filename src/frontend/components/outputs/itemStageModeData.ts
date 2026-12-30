// NT Show: which item of the service is on the screen (kept free of stores, tested in itemStageModeData.test.ts)

import type { OutData } from "../../../types/Output"
import type { ProjectShowRef } from "../../../types/Projects"

export type ShownItem = { id: string; type: "show" | "file"; index?: number }

export const isShow = (type: string | undefined) => !type || type === "show"

/** the slide or, when a video or picture fills the screen, the file */
export function getShownItem(out: Partial<OutData> | undefined): ShownItem | null {
    const slide = out?.slide
    // "temp" is text that is not saved anywhere, for example the Bible
    if (slide?.id && !slide.id.startsWith("temp")) return { id: slide.id, type: slide.type === "pdf" || slide.type === "ppt" ? "file" : "show", index: slide.projectIndex }

    const background: any = out?.background
    if (!slide && background && background.isStandalone !== false) {
        const id = background.path || background.id
        if (id) return { id, type: "file" }
    }
    return null
}

/** the same file can be in the playlist more than once: the opened one is meant */
export function findProjectItem(items: ProjectShowRef[], shown: ShownItem, openedIndex?: number) {
    const isSame = (a: ProjectShowRef | undefined) => a?.id === shown.id && !isShow(a.type)
    const index = [shown.index, openedIndex].find((i) => i !== undefined && isSame(items[i]))
    return index === undefined ? items.find(isSame) : items[index]
}
