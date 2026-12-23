import type { Show, SlideRef } from "./types"

// Group colours when a song does not carry its own (the same defaults as the Mac app).
const DEFAULT_GROUP_COLORS: { [key: string]: string } = {
    verse: "#5b9bff",
    chorus: "#f0a742",
    pre_chorus: "#e0607e",
    bridge: "#4fb3bf",
    break: "#8d8d93",
    intro: "#8d8d93",
    outro: "#8d8d93",
    tag: "#b07cff"
}
const NAME_TO_GLOBAL: [RegExp, string][] = [
    [/^(куплет|verse|стих)/i, "verse"],
    [/^(пре-?припев|pre-?chorus)/i, "pre_chorus"],
    [/^(припев|chorus)/i, "chorus"],
    [/^(бридж|мост|bridge)/i, "bridge"],
    [/^(проигрыш|break|interlude)/i, "break"],
    [/^(вступление|интро|intro)/i, "intro"],
    [/^(концовка|окончание|аутро|outro|ending)/i, "outro"],
    [/^(тег|tag)/i, "tag"]
]
const GLOBAL_NAMES: { [key: string]: string } = {
    verse: "Куплет",
    chorus: "Припев",
    pre_chorus: "Пре-припев",
    bridge: "Бридж",
    break: "Проигрыш",
    intro: "Вступление",
    outro: "Концовка",
    tag: "Тег"
}

export function groupColor(color: string | null | undefined, group: string | null | undefined, globalGroup?: string): string {
    if (color) return color
    if (globalGroup && DEFAULT_GROUP_COLORS[globalGroup]) return DEFAULT_GROUP_COLORS[globalGroup]
    const match = NAME_TO_GLOBAL.find(([re]) => re.test(group || ""))
    return match ? DEFAULT_GROUP_COLORS[match[1]] : "#5b9bff"
}

/** Dark or white letters, whichever can be read on this group colour. */
export function textOn(color: string): string {
    const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(color)
    if (!hex) return "#0c0c0d"
    const [r, g, b] = hex.slice(1).map((v) => parseInt(v, 16))
    return r * 0.299 + g * 0.587 + b * 0.114 < 110 ? "#fff" : "#0c0c0d"
}

export function groupName(group: string | null | undefined, globalGroup?: string): string {
    // standard groups are stored in English in the cloud: show them in Russian
    if (group !== null && globalGroup && GLOBAL_NAMES[globalGroup]) return GLOBAL_NAMES[globalGroup]
    if (group) return group
    return "—"
}

/** The show's active layout flattened into the slide order the Mac uses for slide indexes. */
export function layoutRefs(show: Show | null | undefined, layoutId?: string | null): SlideRef[] {
    const refs: SlideRef[] = []
    if (!show) return refs
    const layout = show.layouts?.[layoutId || show.settings?.activeLayout]
    if (!layout || !Array.isArray(layout.slides)) return refs

    layout.slides.forEach((ls) => {
        const slide = show.slides?.[ls.id]
        if (!slide) return
        const color = groupColor(slide.color, slide.group, slide.globalGroup)
        const name = groupName(slide.group, slide.globalGroup)
        // pages of a presentation have no names ("."): number them
        const group = () => (/[\p{L}\p{N}]/u.test(name) ? name : `Слайд ${refs.length + 1}`)
        refs.push({ id: ls.id, index: refs.length, disabled: ls.disabled, end: ls.end, background: ls.background, group: group(), color })
        ;(slide.children || []).forEach((childId) => {
            if (Array.isArray(childId)) childId = childId[0]
            const data = ls.children?.[childId] || {}
            refs.push({ id: childId, index: refs.length, parent: ls.id, disabled: data.disabled, end: data.end, background: data.background || ls.background, group: group(), color })
        })
    })
    return refs
}

/** Same rule as the Mac: skip disabled slides, wrap to the start after an "end" slide. */
export function nextIndex(refs: SlideRef[], current: number, previous = false): number | null {
    let index = previous ? current - 1 : current + 1
    while ((previous ? index > -1 : index < refs.length) && (refs[index]?.disabled || (!previous && refs[index - 1]?.end))) {
        if (!previous && refs[index - 1]?.end) index = 0
        else index = previous ? index - 1 : index + 1
    }
    return refs[index] && !refs[index].disabled ? index : null
}

/** Coloured strip segments for a song: one per group run, sized by the number of slides. */
export function groupStrip(show: Show | null | undefined): { color: string; size: number }[] {
    const refs = layoutRefs(show).filter((r) => !r.disabled)
    const strip: { color: string; size: number; key: string }[] = []
    refs.forEach((r) => {
        const key = r.parent || r.id
        const last = strip[strip.length - 1]
        if (last && last.key === key) last.size++
        else strip.push({ color: r.color, size: 1, key })
    })
    return strip.map(({ color, size }) => ({ color, size }))
}

/** Plain text of one slide, lines separated by \n (used by the text editor). */
export function slidePlainText(show: Show, slideId: string): string {
    const item = textItem(show, slideId)
    if (!item) return ""
    return (item.lines || []).map((line) => (line.text || []).map((t) => (t.value || "").replace(/<br\s*\/?>/gi, "\n")).join("")).join("\n")
}

/** The slide is a picture (PDF, PowerPoint, a photo) and not just words: it has to be drawn as it is. */
export function isPictureSlide(show: Show | null, slideId: string): boolean {
    const slide = show?.slides?.[slideId]
    const items = slide?.items || []
    // a page of an imported PDF: only a background
    if (slide && !items.length) return layoutRefs(show).some((ref) => ref.id === slideId && !!ref.background)
    return items.some((item) => (item.type || "text") !== "text") || (items.length > 0 && !slideWords(show, slideId))
}

/** All the words of a slide, also from several text boxes. */
export function slideWords(show: Show | null, slideId: string): string {
    return (show?.slides?.[slideId]?.items || [])
        .filter((item) => (item.type || "text") === "text" && Array.isArray(item.lines))
        .map((item) => (item.lines || []).map((line) => (line.text || []).map((t) => (t.value || "").replace(/<br\s*\/?>/gi, "\n")).join("")).join("\n"))
        .join("\n")
        .trim()
}

export function textItem(show: Show, slideId: string) {
    const items = show.slides?.[slideId]?.items || []
    return items.find((i) => (i.type || "text") === "text" && Array.isArray(i.lines)) || null
}

/** Writes edited text back into the slide, keeping each line's style. */
export function setSlidePlainText(show: Show, slideId: string, value: string): Show {
    const copy: Show = JSON.parse(JSON.stringify(show))
    const item = textItem(copy, slideId)
    if (!item || !item.lines) return copy

    const oldLines = item.lines
    const newTexts = value.replace(/\r/g, "").split("\n")
    item.lines = newTexts.map((text, i) => {
        const template = oldLines[Math.min(i, oldLines.length - 1)] || { align: "", text: [{ value: "", style: "" }] }
        const firstPart = template.text?.[0] || { value: "", style: "" }
        return { ...template, text: [{ ...firstPart, value: text }] }
    })
    return copy
}
