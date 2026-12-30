// NT Show: drop a timer on a slide, or between two slides
// Only plain data in and out, so it can be tested without the program (see dropActions.ts "global_timer")

import { uid } from "uid"
import type { Item, Slide } from "../../../../types/Show"

type TimerData = { id: string; name?: string; type?: string; [key: string]: any }
type LayoutRef = { type: "parent" | "child"; id: string; index: number; parent?: { id: string; index: number } }
export type ShowSlides = { slides: { [key: string]: Slide }; layout: any[] }

const FULL_SLIDE_STYLE = "top:88px;left:50px;height:904px;width:1820px;"

// how the timer looks is a part of the area, not of the timer
const viewKeys = ["viewType", "circleMask", "showHours", "padding"]

export function getTimerAreas(slide: Slide | undefined): number[] {
    return (slide?.items || []).map((item, i) => (item?.type === "timer" ? i : -1)).filter((i) => i > -1)
}

// text boxes without any text don't count, as new slides often have one
export function isEmptySlide(slide: Slide | undefined): boolean {
    return (slide?.items || []).every((item) => !item || ((item.type || "text") === "text" && !item.lines?.some((line) => line.text?.some((a) => a.value?.trim()))))
}

// the timers go into the timer areas of the slide, or one timer into a new area. Returns the timers there was no place for
export function putTimersOnSlide({ slides, layout }: ShowSlides, target: LayoutRef, timers: TimerData[]): TimerData[] {
    const slide = slides[target.id]
    if (!slide || !timers.length) return timers

    if (!slide.items) slide.items = []
    const areas = getTimerAreas(slide)
    if (!areas.length) {
        const style = isEmptySlide(slide) ? FULL_SLIDE_STYLE : getSmallAreaStyle(slide.items)
        areas.push(slide.items.push({ type: "timer", style }) - 1)
    }

    const placed = timers.slice(0, areas.length)
    placed.forEach((timer, i) => {
        const item = slide.items[areas[i]]
        const view = Object.fromEntries(viewKeys.filter((key) => item.timer?.[key] !== undefined).map((key) => [key, item.timer![key]]))
        item.timer = { ...timer, ...view, id: timer.id }
        delete item.timerId
        // the text size is measured again, the new time can be longer
        delete item.autoFontSize
    })

    if (placed.some(isCounter)) {
        const layoutSlide = getLayoutData(layout, target)
        if (layoutSlide) layoutSlide.actions = addStartAction(layoutSlide.actions)
    }

    return timers.slice(areas.length)
}

// new slides exactly at this place, also in the middle of a group
export function insertTimerSlides({ slides, layout }: ShowSlides, ref: LayoutRef[], index: number, timers: TimerData[]) {
    const next = ref[index]
    const group = next?.type === "child" ? next.parent : undefined

    timers.forEach((timer, i) => {
        const id = uid()
        const items: Item[] = [{ type: "timer", style: FULL_SLIDE_STYLE, timer: { ...timer } }]
        const data = isCounter(timer) ? { actions: addStartAction(undefined) } : {}

        if (group) {
            slides[id] = { group: null, color: null, settings: {}, notes: "", items }
            slides[group.id].children!.splice(next.index + i, 0, id)
            const parent = layout[group.index]
            parent.children = { ...(parent.children || {}), [id]: data }
            return
        }

        slides[id] = { group: timer.name || "", color: null, settings: {}, notes: "", items }
        layout.splice((next ? next.index : layout.length - i) + i, 0, { id, ...data })
    })
}

function isCounter(timer: TimerData) {
    return timer.type === "counter"
}

function getLayoutData(layout: any[], target: LayoutRef) {
    if (target.type === "parent") return layout[target.index]

    const parent = layout[target.parent?.index ?? -1]
    if (!parent) return null
    if (!parent.children) parent.children = {}
    if (!parent.children[target.id]) parent.children[target.id] = {}
    return parent.children[target.id]
}

// a countdown starts when its slide is shown
function addStartAction(actions: any) {
    const slideActions = actions?.slideActions || []
    if (actions?.startTimer || slideActions.some((a) => a.triggers?.includes("start_slide_timers"))) return actions
    return { ...(actions || {}), slideActions: [...slideActions, { id: uid(), triggers: ["start_slide_timers"], actionValues: {} }] }
}

// a small area next to the content: the first free place, or the top right corner
function getSmallAreaStyle(items: Item[]) {
    const width = 560
    const height = 180
    const margin = 40
    const right = 1920 - width - margin
    const bottom = 1080 - height - margin
    const center = (1920 - width) / 2
    const places = [
        { left: right, top: margin },
        { left: center, top: margin },
        { left: margin, top: margin },
        { left: right, top: bottom },
        { left: center, top: bottom },
        { left: margin, top: bottom }
    ]

    const boxes = items.map((item) => ({ left: getPx(item, "left"), top: getPx(item, "top"), width: getPx(item, "width"), height: getPx(item, "height") }))
    const isFree = ({ left, top }) => boxes.every((a) => left + width <= a.left || left >= a.left + a.width || top + height <= a.top || top >= a.top + a.height)
    const place = places.find(isFree) || places[0]

    return `top:${place.top}px;left:${place.left}px;height:${height}px;width:${width}px;`
}

function getPx(item: Item | undefined, key: string) {
    return Number(item?.style?.match(new RegExp(`(?:^|[;\\s])${key}:\\s*(-?[\\d.]+)`))?.[1] || 0)
}
