// NT Show: what Church Planning hears about the screen (docs/CHURCH_PLANNING_SYNC.md, part 3). Without any app state.

import type { ChurchPlanningCue } from "../../types/ChurchPlanning"
import type { ProjectShowRef } from "../../types/Projects"
import type { Item } from "../../types/Show"
import { findPart, getPlannedPlaces, type SongPart } from "./songPlan"

const BRIDGE = "NT Show"

/** The number of the service in Church Planning, or null for any other playlist */
export function getServiceId(projectId: string | null | undefined): number | null {
    const id = projectId?.match(/^churchplanning_.+_service_(\d+)$/)?.[1]
    return id ? Number(id) : null
}

const isShow = (item: ProjectShowRef | undefined) => (item?.type || "show") === "show"
export const getItemNumber = (item: ProjectShowRef | undefined): number | null => Number(item?.providerItemId?.match(/^item_(\d+)$/)?.[1]) || null

/**
 * Which song of the service is on the screen, or -1. The same song can be there twice:
 * the one that is open, otherwise the first one from the last known place on.
 */
export function findServiceItem(items: ProjectShowRef[], showId: string, openIndex: number, lastIndex: number): number {
    const isSong = (item: ProjectShowRef | undefined) => isShow(item) && item?.id === showId && !!getItemNumber(item)
    if (isSong(items[openIndex])) return openIndex
    const next = items.findIndex((a, i) => i >= lastIndex && isSong(a))
    return next > -1 ? next : items.findIndex(isSong)
}

/** The words as they are on the slide, one line under another */
export function getSlideLines(items: Item[] | undefined): string {
    return (items || [])
        .flatMap((item) => item?.lines || [])
        .map((line) => (line.text || []).map((a) => a.value || "").join(""))
        .filter((a) => a.trim())
        .join("\n")
}

/** What is there when no song of the service is on the screen: nothing, or a sermon, a picture... */
export const getOtherCue = (name: string): ChurchPlanningCue => ({ ...(name ? { presentation: name } : {}), bridge: BRIDGE })

export function getSongCue(item: ProjectShowRef, name: string, parts: SongPart[], slideIndex: number, text: string): ChurchPlanningCue {
    const partIndex = findPart(parts, slideIndex)
    const part = parts[partIndex]
    const place = part && getPlannedPlaces(parts, item.plan)[partIndex]

    return {
        itemId: getItemNumber(item)!,
        ...(place ? { sectionPosition: place.sectionPosition, turn: place.turn, group: place.label } : {}),
        ...(part && !place ? { group: part.name, turn: part.turn } : {}),
        presentation: name,
        ...(text ? { text } : {}),
        slideIndex,
        bridge: BRIDGE
    }
}
