// NT Show: the parts of a song in the order they are played, and their place in the arrangement of Church Planning.
// Without any app state.

import { getLabelGroup, getLabelNumber } from "../../electron/contentProviders/churchPlanning/chart"
import type { PlannedSection } from "../../types/Projects"

type SlideRef = { type: "parent" | "child"; id: string; data?: { disabled?: boolean } }
type GroupSlide = { group?: string | null; globalGroup?: string }

/** One verse, one chorus... A chorus that is played again is another part. */
export type SongPart = {
    start: number // index of its first slide in the arrangement
    end: number // the last one
    name: string
    group: string // global group id, or ""
    turn: number // which time a part with this name is played, from 1
    turns: number
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase()

export function getParts(ref: SlideRef[], slides: { [id: string]: GroupSlide | undefined }): SongPart[] {
    const parts: SongPart[] = []
    let isSkipped = false
    ref.forEach(({ type, id, data }, index) => {
        if (type === "parent") {
            const slide = slides[id]
            isSkipped = !!data?.disabled || slide?.group === undefined
            if (isSkipped) return
            const name = slide!.group || ""
            parts.push({ start: index, end: index, name, group: slide!.globalGroup || getLabelGroup(name), turn: 1, turns: 1 })
        } else if (!isSkipped && parts.length) parts[parts.length - 1].end = index
    })

    const counts: { [name: string]: number } = {}
    parts.forEach((a) => (a.turn = counts[normalize(a.name)] = (counts[normalize(a.name)] || 0) + 1))
    parts.forEach((a) => (a.turns = counts[normalize(a.name)]))
    return parts
}

export const findPart = (parts: SongPart[], slideIndex: number) => parts.findIndex((a) => slideIndex >= a.start && slideIndex <= a.end)

// THE PLAN

export type PlannedPlace = { sectionPosition: number; turn: number; label: string }

const MATCH_LABEL = 3
const MATCH_GROUP = 2

function getScore(part: SongPart, section: PlannedSection): number {
    if (normalize(part.name) === normalize(section.label)) return MATCH_LABEL
    if (!part.group || part.group !== section.group) return 0
    const numbers = [getLabelNumber(part.name), getLabelNumber(section.label)]
    // verse 2 is not verse 3. "Припев II" is still the chorus when the plan has just "Припев".
    return numbers[0] && numbers[1] && numbers[0] !== numbers[1] ? 0 : MATCH_GROUP
}

/**
 * Where every part of the song is in the plan. The song can be an older one with other names, or without some repeats,
 * so this is the best match that keeps the order. null: the part is not in the plan, or it is not clear.
 */
export function getPlannedPlaces(parts: SongPart[], plan: PlannedSection[] | undefined): (PlannedPlace | null)[] {
    const none = parts.map(() => null)
    const places = (plan || []).flatMap((section) => Array.from({ length: section.repeats }, (_, i) => ({ section, turn: i + 1 })))
    if (!places.length || !parts.length) return none

    // best[i][j]: the best score of the parts from i on with the places from j on
    const best = Array.from({ length: parts.length + 1 }, () => new Array<number>(places.length + 1).fill(0))
    for (let i = parts.length - 1; i >= 0; i--) {
        for (let j = places.length - 1; j >= 0; j--) {
            const score = getScore(parts[i], places[j].section)
            best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], score ? score + best[i + 1][j + 1] : 0)
        }
    }

    const found: (PlannedPlace | null)[] = []
    let j = 0
    parts.forEach((part, i) => {
        const isBetterLeftOut = best[i][j] === best[i + 1][j]
        const place = isBetterLeftOut
            ? -1
            : places.findIndex(({ section }, k) => {
                  const score = k >= j ? getScore(part, section) : 0
                  // the first place that is as good as any
                  return !!score && score + best[i + 1][k + 1] === best[i][j]
              })
        if (place < 0) return found.push(null)

        j = place + 1
        const { section, turn } = places[place]
        return found.push({ sectionPosition: section.position, turn, label: section.label })
    })

    // another song, or another version of it
    return found.filter(Boolean).length * 2 >= parts.length ? found : none
}
