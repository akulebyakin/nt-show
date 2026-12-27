import { createHash } from "crypto"
import type { Show, Slide, SlideData } from "../../../types/Show"
import { parseChart, type ChartSection } from "./chart"

export type ChurchPlanningSong = {
    id: number
    title: string
    artist: string | null
    ccliNumber: string | null
    defaultKey: string | null
    chordChart: string | null
}
export type ChurchPlanningArrangement = {
    id: number
    name: string
    isDefault: boolean
    // its own chart, when it has one, otherwise the chart of the song is used
    chordChart: string | null
    sections: { position: number; label: string; chordproLabel: string | null; repeatCount: number | null }[] | null
}

const LINES_PER_SLIDE = 2
const MAX_REPEATS = 16
const ITEM_STYLE = "top:88px;left:50px;height:904px;width:1820px;"
export const CATEGORY_NAME = "Church Planning"
const CATEGORY_ID = "church_planning"

/** Song numbers are only unique inside one church */
export const getSongShowId = (churchId: string, songId: number) => `churchplanning_${churchId}_${songId}`
export const getLayoutId = (arrangementId: number | null | undefined) => (arrangementId ? `cp_${arrangementId}` : "cp_song")

/**
 * One show per song with a layout for every arrangement, so services only point at a layout.
 * All the ids come from the content: building the same song again gives the same show, which is how a sync knows that nothing changed.
 */
export function buildSong(song: ChurchPlanningSong, arrangements: ChurchPlanningArrangement[]): Show {
    const slides: { [id: string]: Slide } = {}
    const layouts: Show["layouts"] = {}

    const addLayout = (id: string, name: string, chart: string | null, order: ChurchPlanningArrangement["sections"]) => {
        const sections = parseChart(chart).map((section) => ({ label: section.label, slideId: addSection(slides, song.id, section) }))
        layouts[id] = { name, notes: "", slides: getPlayedSlides(sections, order) }
    }

    // the default arrangement first, then always in the same order
    const sorted = [...arrangements].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.id - b.id)
    sorted.forEach((a) => addLayout(getLayoutId(a.id), a.name || "Default", a.chordChart?.trim() ? a.chordChart : song.chordChart, a.sections))
    // a service can have a song without an arrangement
    addLayout(getLayoutId(null), sorted.length ? CATEGORY_NAME : "Default", song.chordChart, null)

    const title = song.title || ""
    return {
        name: title,
        category: CATEGORY_ID,
        timestamps: { created: Date.now(), modified: null, used: null },
        meta: { title, artist: song.artist || "", CCLI: song.ccliNumber || "", key: song.defaultKey || "" },
        settings: { activeLayout: getLayoutId(sorted[0]?.id), template: null },
        layouts,
        slides,
        media: {}
    }
}

/** Adds the slides of a section if the same section is not there yet, and returns the id of its first slide */
function addSection(slides: { [id: string]: Slide }, songId: number, section: ChartSection): string {
    const words = section.lines.map((a) => normalize(a.text)).join("\n")
    const slideIds: string[] = []
    for (let i = 0; i < section.lines.length; i += LINES_PER_SLIDE) slideIds.push(createId(songId, normalize(section.label), words, i))

    const firstId = slideIds[0]
    if (slides[firstId]) return firstId

    slideIds.forEach((id, i) => {
        const lines = section.lines.slice(i * LINES_PER_SLIDE, (i + 1) * LINES_PER_SLIDE)
        slides[id] = {
            group: i === 0 ? section.label || "Verse" : null,
            ...(i === 0 && section.group ? { globalGroup: section.group } : {}),
            color: null,
            settings: {},
            notes: "",
            items: [
                {
                    style: ITEM_STYLE,
                    lines: lines.map(({ text, chords }, lineIndex) => ({
                        align: "",
                        text: [{ value: text, style: "" }],
                        ...(chords.length ? { chords: chords.map((a, j) => ({ id: createId(id, lineIndex, j).slice(0, 5), ...a })) } : {})
                    }))
                }
            ]
        }
    })
    if (slideIds.length > 1) slides[firstId].children = slideIds.slice(1)

    return firstId
}

function getPlayedSlides(sections: { label: string; slideId: string }[], order: ChurchPlanningArrangement["sections"]): SlideData[] {
    const played: SlideData[] = []
    ;[...(order || [])]
        .sort((a, b) => a.position - b.position)
        .forEach((step) => {
            const section = sections.find((a) => normalize(a.label) === normalize(step.chordproLabel || step.label))
            // for example an instrumental part: nothing to show
            if (!section) return
            const repeats = Math.min(MAX_REPEATS, Math.max(1, step.repeatCount || 1))
            for (let i = 0; i < repeats; i++) played.push({ id: section.slideId })
        })

    // without an order of its own the song goes as it is written
    return played.length ? played : sections.map((a) => ({ id: a.slideId }))
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase()

function createId(...parts: (string | number)[]): string {
    return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 11)
}
