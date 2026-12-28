// NT Show: what can go wrong with a song of the service. Without any app state (see ServiceCheck.svelte).

import type { PlannedSection } from "../../types/Projects"
import { getPlannedPlaces, type SongPart } from "./songPlan"

/** `key`: nt.check_<key>, `value` goes into its text */
export type SongProblem = { key: "no_song" | "no_words" | "part_missing" | "part_extra" | "part_slides" | "disabled" | "too_long"; value?: string }

export const MAX_CUE = 127
// an intro or an instrumental has no words
const GROUPS_WITH_WORDS = ["verse", "pre_chorus", "chorus", "bridge"]

const unique = (names: string[]) => [...new Set(names)].join(", ")

/** `words`: the words of every slide of the arrangement, `disabled`: slides that are left out, `useNumbers`: a multitrack player shows the slides by number */
export function findSongProblems(parts: SongPart[], words: string[], plan: PlannedSection[] | undefined, { disabled = 0, useNumbers = false } = {}): SongProblem[] {
    if (!words.some(Boolean)) return [{ key: "no_words" }]

    const problems: SongProblem[] = []
    const isEmpty = ({ start, end }: SongPart) => !words.slice(start, end + 1).some(Boolean)
    const empty = parts.filter((a) => GROUPS_WITH_WORDS.includes(a.group) && isEmpty(a))
    if (empty.length) problems.push({ key: "no_words", value: unique(empty.map((a) => a.name)) })

    if (plan?.length) {
        const places = getPlannedPlaces(parts, plan)
        const has = (position: number, turn: number) => places.some((a) => a?.sectionPosition === position && a.turn === turn)
        const missing = plan.filter((a) => Array.from({ length: a.repeats }, (_, i) => i + 1).some((turn) => !has(a.position, turn)))
        const extra = parts.filter((_, i) => !places[i])
        const changed = parts.filter((part, i) => {
            const slides = plan.find((a) => a.position === places[i]?.sectionPosition)?.slides
            return !!slides && slides !== part.end - part.start + 1
        })

        if (missing.length) problems.push({ key: "part_missing", value: unique(missing.map((a) => a.label)) })
        if (extra.length) problems.push({ key: "part_extra", value: unique(extra.map((a) => a.name)) })
        if (changed.length) problems.push({ key: "part_slides", value: unique(changed.map((a) => a.name)) })
    }

    if (useNumbers && disabled) problems.push({ key: "disabled", value: disabled.toString() })
    if (useNumbers && words.length > MAX_CUE) problems.push({ key: "too_long", value: words.length.toString() })
    return problems
}
