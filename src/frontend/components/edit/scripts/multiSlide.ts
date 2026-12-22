// NT Show: edit all the selected slides at once

import { get } from "svelte/store"
import { activeEdit, activeShow, selected, showsCache } from "../../../stores"
import { clone } from "../../helpers/array"
import { history } from "../../helpers/history"
import { getLayoutRef, isSlideLocked } from "../../helpers/show"
import { getStyles } from "../../helpers/style"
import { getCounterpart, getMatchingItems, getMatchingPositions } from "./matchItems"
import { addFilterString, addStyleString } from "./textStyle"

export type SlideTarget = { id: string; items: number[] }

// layout indexes of the slides that are edited: the opened one first, then the rest of the selected ones (locked slides are left out)
export function getEditIndexes(_updater: any = null): number[] {
    const edit = get(activeEdit)
    if (edit.id || typeof edit.slide !== "number") return []

    const selection = get(selected)
    const selectedIndexes: number[] = selection.id === "slide" && Array.isArray(selection.data) ? selection.data.map((a) => a?.index).filter((a) => typeof a === "number") : []
    // the opened slide is the only one that is edited if nothing is selected
    const indexes = [...new Set([edit.slide, ...selectedIndexes])]
    if (indexes.length < 2) return indexes

    const ref = getLayoutRef()
    const showId = get(activeShow)?.id || ""
    return indexes.filter((index) => index === edit.slide || (ref[index] && !isSlideLocked(showId, ref[index].id)))
}

// the slides to change & the items on each of them: the opened slide is always first
// a slide that is used many times in the layout is only returned once
export function getEditTargets(items: number[]): SlideTarget[] {
    const ref = getLayoutRef()
    const slides = get(showsCache)[get(activeShow)?.id || ""]?.slides || {}
    const ids: string[] = [...new Set<string>(getEditIndexes().map((index) => ref[index]?.id))].filter((id) => slides[id])

    const openedItems = slides[ids[0]]?.items || []
    return ids.map((id, i) => ({ id, items: i === 0 ? items : getMatchingItems(openedItems, items, slides[id].items || []) }))
}

// new value of an item key, everything else already set on that item is kept
export function getItemKeyValue(item: any, input: { id: string; key?: string; value: any }) {
    if (input.id === "filter") return addFilterString(item?.filter || "", [input.key, input.value])
    if (input.id === "align") return addStyleString(item?.align || "", [input.key, input.value])
    if (input.id.includes(".")) {
        const [parent, child] = input.id.split(".")
        const current = item?.[parent]
        return { ...(typeof current === "object" && current !== null ? current : {}), [child]: input.value }
    }
    if (input.key) return { ...(item?.[input.key] || {}), [input.key]: input.value }
    return input.value
}

// copy style values (position, size, rotation etc.) from the items on the opened slide to the same items on the other slides
const positionKeys = ["left", "top", "width", "height"]
export function copyItemStyleToTargets(targets: SlideTarget[], keys: string[], group: string | undefined) {
    const show = get(activeShow)
    const slides = get(showsCache)[show?.id || ""]?.slides || {}
    const openedItems = slides[targets[0]?.id]?.items
    if (!show || !openedItems) return

    targets.slice(1).forEach(({ id, items }) => {
        const targetItems = slides[id]?.items
        if (!targetItems || !items.length) return

        const newItems = clone(targetItems)
        keys.forEach((key) => {
            const getNumber = (item: any) => Number(getStyles(item?.style, true)[key] || "0")
            const positions = positionKeys.includes(key) ? getMatchingPositions(openedItems, targetItems, items, getNumber, (index) => getNumber(openedItems[index])) : null

            items.forEach((index, i) => {
                const source = openedItems[getCounterpart(openedItems, targetItems, index) ?? targets[0].items[0]]
                const value = positions ? positions[i] + "px" : getStyles(source?.style)[key]
                if (value !== undefined) newItems[index].style = addStyleString(newItems[index].style, [key, value])
            })
        })

        history({
            id: "setStyle",
            newData: { style: { key: "style", values: items.map((index) => newItems[index].style) } },
            location: { page: "edit", show, slide: id, items },
            group
        })
    })
}
