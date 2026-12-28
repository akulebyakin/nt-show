// NT Show: the names of the parts of a song as the operator sees them under the slides, one for every slide of the arrangement

import { get } from "svelte/store"
import { groups, showsCache } from "../../stores"
import { translateText } from "../../utils/language"
import { getGroupName } from "./show"
import { _show } from "./shows"

export function getSongGroups(showId: string, layoutId = "") {
    const show = get(showsCache)[showId]
    if (!show) return []

    const ref =
        _show(showId)
            .layouts([layoutId || show.settings?.activeLayout])
            .ref()[0] || []
    return ref.map((entry) => {
        const parent = entry.parent || entry
        const slide = show.slides?.[parent.id]
        if (!slide || entry.data?.disabled || slide.group?.startsWith("~")) return { name: "—", hide: true }

        const global = slide.globalGroup ? get(groups)[slide.globalGroup] : null
        const group = global ? (global.default ? translateText(`groups.${global.name}`) : global.name) : slide.group || "—"
        const name = getGroupName({ show, showId }, parent.id, group, parent.layoutIndex, false, false)
        return { name: name || "—", index: parent.layoutIndex, child: entry.type === "child" ? 1 : 0 }
    })
}
