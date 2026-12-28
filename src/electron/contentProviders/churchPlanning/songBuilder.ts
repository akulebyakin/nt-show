import { createHash } from "crypto"
import type { Show, Slide, SlideData } from "../../../types/Show"
import type { PlannedSection } from "../../../types/Projects"
import { getLabelGroup, getLabelNumber, parseChart, parseLine, type ChartLine, type ChartSection } from "./chart"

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
    sections: { position: number; label: string; type?: string | null; chordproLabel: string | null; repeatCount: number | null }[] | null
}

/** The slides of one arrangement, cut and numbered by Church Planning (docs/CHURCH_PLANNING_SYNC.md) */
export type SlideMap = {
    parts: { part: number; label: string; type: string | null }[]
    // ChordPro lines, none on an empty slide
    slides: { number: number; part: number; lines: string[] }[]
}

export const LINES_PER_SLIDE = 2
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
export function buildSong(song: ChurchPlanningSong, arrangements: ChurchPlanningArrangement[], maps: { [arrangementId: number]: SlideMap } = {}): Show {
    const slides: { [id: string]: Slide } = {}
    const layouts: Show["layouts"] = {}

    const addLayout = (id: string, name: string, chart: string | null, order: ChurchPlanningArrangement["sections"]) => {
        layouts[id] = { name, notes: "", slides: getPlayedSlides(slides, song.id, parseChart(chart, true), order) }
    }

    // the default arrangement first, then always in the same order
    const sorted = [...arrangements].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.id - b.id)
    sorted.forEach((a) => {
        const layoutId = getLayoutId(a.id)
        if (maps[a.id]) layouts[layoutId] = { name: a.name || "Default", notes: "", slides: getMappedSlides(slides, song.id, maps[a.id]) }
        else addLayout(layoutId, a.name || "Default", a.chordChart?.trim() ? a.chordChart : song.chordChart, a.sections)
    })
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

type CutSection = { label: string; group: string; slides: ChartLine[][] }
function cut({ label, group, lines }: ChartSection): CutSection {
    const slides: ChartLine[][] = []
    for (let i = 0; i < lines.length; i += LINES_PER_SLIDE) slides.push(lines.slice(i, i + LINES_PER_SLIDE))
    return { label, group, slides }
}

/** Adds the slides of a section if the same section is not there yet, and returns the id of its first slide */
function addSection(slides: { [id: string]: Slide }, songId: number, section: CutSection): string {
    if (!section.slides.length) return addEmptySlide(slides, songId, section)

    const words = section.slides
        .flat()
        .map((a) => normalize(a.text))
        .join("\n")
    let firstLine = 0
    const slideIds = section.slides.map((lines) => {
        const id = createId(songId, normalize(section.label), words, firstLine)
        firstLine += lines.length
        return id
    })

    const firstId = slideIds[0]
    if (slides[firstId]) return firstId

    slideIds.forEach((id, i) => {
        slides[id] = {
            group: i === 0 ? section.label || "Verse" : null,
            ...(i === 0 && section.group ? { globalGroup: section.group } : {}),
            color: null,
            settings: {},
            notes: "",
            items: [
                {
                    style: ITEM_STYLE,
                    lines: section.slides[i].map(({ text, chords }, lineIndex) => ({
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

/** All the words of a part, "" for a slide that is not the first one of a part, or is empty */
function getWords(slides: { [id: string]: Slide }, firstId: string): string {
    if (slides[firstId].group === null) return ""
    return [firstId, ...(slides[firstId].children || [])]
        .flatMap((id) => slides[id].items[0]?.lines || [])
        .map((line) => normalize(line.text[0].value))
        .join("\n")
}

/** An intro or an instrumental part: nothing to sing, but the musicians see where they are */
function addEmptySlide(slides: { [id: string]: Slide }, songId: number, { label, group }: { label: string; group: string }): string {
    const id = createId(songId, normalize(label), "empty")
    slides[id] = { group: label || "Instrumental", ...(group ? { globalGroup: group } : {}), color: null, settings: {}, notes: "", items: [] }
    return id
}

// docs/CHURCH_PLANNING_SYNC.md: Church Planning counts the slides in the same way
function getPlayedSlides(slides: { [id: string]: Slide }, songId: number, sections: ChartSection[], order: ChurchPlanningArrangement["sections"]): SlideData[] {
    // a song without any words is not ready, empty slides would hide that
    if (!sections.some((a) => a.lines.length)) return []

    const steps = getSteps(order)
    // without an order of its own the song goes as it is written, with the slides that an arrangement already has
    if (!steps.length) {
        const known = new Map(Object.keys(slides).map((id) => [getWords(slides, id), id]))
        return sections.map((a) => ({ id: known.get(a.lines.map(({ text }) => normalize(text)).join("\n") || "-") || addSection(slides, songId, cut(a)) }))
    }

    const played: SlideData[] = []
    const used: { [group: string]: number } = {}
    steps.forEach((step) => {
        const found = findSection(sections, step, used)
        const id = addSection(slides, songId, cut({ label: step.label || found.label, group: step.group || found.group, lines: found.lines }))
        for (let i = 0; i < step.repeats; i++) played.push({ id })
    })
    return played
}

function getMappedSlides(slides: { [id: string]: Slide }, songId: number, map: SlideMap): SlideData[] {
    const parts = map.parts.map(({ part, label, type }) => {
        const own = map.slides.filter((a) => a.part === part).map((a) => a.lines.map(parseLine).filter((line): line is ChartLine => !!line))
        return { label, group: getGroup(type, label), slides: own.filter((a) => a.length) }
    })
    if (!parts.some((a) => a.slides.length)) return []
    return parts.map((a) => ({ id: addSection(slides, songId, a) }))
}

type Step = PlannedSection & { chartLabel: string }
function getSteps(order: ChurchPlanningArrangement["sections"]): Step[] {
    return [...(order || [])].sort((a, b) => a.position - b.position).map((a) => ({ position: a.position, label: a.label, group: getGroup(a.type, a.label), repeats: Math.min(MAX_REPEATS, Math.max(1, a.repeatCount || 1)), chartLabel: a.chordproLabel || a.label }))
}

/** The order a service plays the song in, for the playlist item */
export function getPlan(arrangement: ChurchPlanningArrangement | undefined, show?: Show): PlannedSection[] {
    const played = arrangement ? show?.layouts[getLayoutId(arrangement.id)]?.slides || [] : []
    let index = 0
    return getSteps(arrangement?.sections || null).map(({ chartLabel: _, ...step }) => {
        const slide = show?.slides[played[index]?.id]
        index += step.repeats
        return { ...step, ...(slide ? { slides: 1 + (slide.children?.length || 0) } : {}) }
    })
}

const TYPE_GROUPS: { [type: string]: string } = { INTRO: "intro", VERSE: "verse", PRE_CHORUS: "pre_chorus", CHORUS: "chorus", BRIDGE: "bridge", TAG: "tag", INSTRUMENTAL: "break", INTERLUDE: "break", OUTRO: "outro" }

const getGroup = (type: string | null | undefined, label: string) => TYPE_GROUPS[type || ""] || getLabelGroup(label)

/** `used`: how many parts of each group without a number have been found so far */
function findSection(sections: ChartSection[], step: Step, used: { [group: string]: number }): ChartSection {
    const number = getLabelNumber(step.label)
    const nth = number ? number - 1 : (used[step.group] ??= 0)
    if (!number) used[step.group]++

    const named = sections.filter((a) => normalize(a.label) === normalize(step.chartLabel))
    const sameLabel = named.find((a) => a.lines.length) || named[0]
    if (sameLabel) return sameLabel

    // "2 куплет" in the arrangement is often "Куплет II" in the chart
    const sameGroup = step.group ? sections.filter((a) => a.group === step.group && a.lines.length) : []
    const found = number ? sameGroup.find((a) => getLabelNumber(a.label) === number) || (sameGroup.some((a) => getLabelNumber(a.label)) ? undefined : sameGroup[nth]) : sameGroup[Math.min(nth, sameGroup.length - 1)]
    return found || { label: step.label, group: step.group, lines: [] }
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase()

function createId(...parts: (string | number)[]): string {
    return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 11)
}
