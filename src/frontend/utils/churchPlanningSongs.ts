// NT Show: songs of Church Planning that are already in NT Show. Without any app state.

import type { PlannedSection } from "../../types/Projects"
import type { Show, SlideData } from "../../types/Show"
import { getParts, getPlannedPlaces } from "./songPlan"

/** "01. Весь мой путь!" and "Весь мой путь" are the same song */
export function getTitleKey(title: string | undefined): string {
    const words = (title || "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/^\s*\d{1,3}\s*[-._)]\s*/, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
    // a title of signs only
    return words || (title || "").trim().toLowerCase()
}

/** An updated song keeps what was set in NT Show: the light and actions of its slides, the stage mode, the template... */
export function keepLocalData(show: Show, previous: Show | undefined): Show {
    if (!previous) return show

    const activeLayout = show.layouts[previous.settings?.activeLayout] ? previous.settings.activeLayout : show.settings.activeLayout
    const layouts = Object.fromEntries(
        Object.entries(show.layouts).map(([id, layout]) => {
            const old = previous.layouts?.[id]
            return [
                id,
                old
                    ? {
                          ...old,
                          ...layout,
                          notes: layout.notes || old.notes,
                          slides: keepSlideData(
                              layout.slides,
                              old.slides || [],
                              (slideId) => show.slides[slideId]?.group,
                              (slideId) => previous.slides?.[slideId]?.group
                          )
                      }
                    : layout
            ]
        })
    )
    return { ...show, settings: { ...show.settings, ...previous.settings, activeLayout }, media: { ...previous.media, ...show.media }, layouts }
}

type GetName = (slideId: string) => string | null | undefined
function keepSlideData(slides: SlideData[], oldSlides: SlideData[], getName: GetName, getOldName: GetName): SlideData[] {
    // the second chorus keeps the data of the second chorus, also when its words were corrected
    const counts: { [name: string]: number } = {}
    return slides.map((slide) => {
        const name = getName(slide.id)
        const turn = (counts[name || ""] = (counts[name || ""] || 0) + 1)
        const old = oldSlides.filter((a) => a && getOldName(a.id) === name)[turn - 1]
        return old ? { ...old, ...slide } : slide
    })
}

/** The arrangement of an older song that is the closest to the plan of the service, or "" */
export function findLayout(show: Show, plan: PlannedSection[] | undefined): string {
    let best = { id: "", score: 0 }
    const planned = (plan || []).reduce((sum, a) => sum + a.repeats, 0)
    Object.entries(show.layouts || {}).forEach(([id, layout]) => {
        const ref = (layout.slides || []).filter((a) => show.slides?.[a?.id]).map((data) => ({ type: "parent" as const, id: data.id, data }))
        const parts = getParts(ref, show.slides)
        const found = getPlannedPlaces(parts, plan).filter(Boolean).length
        // parts that are missing and parts that are too many count the same
        const score = found / Math.max(planned, parts.length, 1)
        if (score > best.score) best = { id, score }
    })
    return best.id
}
