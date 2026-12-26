// Countdown slides made by AI agents (tools create_countdown and update_countdown in agent.ts).
//
// A countdown is a normal show with one slide: an optional text and a timer item. Timers themselves are not
// synced: NT Show keeps its own list, and adds a timer from the data inside the slide item when its id is
// new there (createGlobalTimerFromLocalTimer in drawer/timers/timers.ts). An id that is known is left alone,
// so a changed countdown always needs a new id.

export interface CountdownTime {
    type: "counter" | "clock"
    /** seconds (counter) */
    start?: number
    end?: number
    /** HH:MM or HH:MM:SS on the clock of the computer (clock) */
    time?: string
}

const DAY = 24 * 60 * 60

/** "10" (minutes), "5:30" or "1:15:00" to seconds, null if it is something else */
export function parseDuration(value: unknown): number | null {
    const text = String(value ?? "").trim()
    if (!/^\d+(:[0-5]?\d){0,2}$/.test(text)) return null
    const parts = text.split(":").map(Number)
    const seconds = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + (parts[1] || 0)
    return seconds > 0 && seconds <= DAY ? seconds : null
}

/** "9:30" or "18:00:00" (24 hours) to HH:MM[:SS], null if it is something else */
export function parseClock(value: unknown): string | null {
    const match = String(value ?? "")
        .trim()
        .match(/^([01]?\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/)
    return match ? `${match[1].padStart(2, "0")}:${match[2]}${match[3] || ""}` : null
}

function formatDuration(seconds: number) {
    const pad = (n: number) => String(n).padStart(2, "0")
    const hours = Math.floor(seconds / 3600)
    const rest = `${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`
    return hours ? `${hours}:${rest}` : rest
}

export function timerItem(slide: any): any {
    return (slide?.items || []).find((item: any) => item?.type === "timer")
}

/** what the agent sees: { duration: "05:00" } or { until: "10:30" }; null if the slide has no countdown */
export function describeCountdown(slide: any): { duration?: string; until?: string } | null {
    const timer = timerItem(slide)?.timer
    if (timer?.type === "clock" && timer.time) return { until: timer.time }
    if (timer?.type === "counter" && Number(timer.start) > Number(timer.end || 0)) return { duration: formatDuration(Number(timer.start) - Number(timer.end || 0)) }
    return null
}

/** the first slide of a show with a timer */
export function countdownSlide(show: any): string | null {
    return Object.keys(show?.slides || {}).find((id) => timerItem(show.slides[id])) || null
}

const PLACE_BELOW_TEXT = "top:400px;left:160px;height:480px;width:1600px;"
const PLACE_ALONE = "top:240px;left:160px;height:600px;width:1600px;"

/** makes room for the text or takes it back; a timer that was moved by hand stays where it is */
export function placeTimer(item: any, withText: boolean) {
    item.style = String(item.style || "").replace(withText ? PLACE_ALONE : PLACE_BELOW_TEXT, withText ? PLACE_BELOW_TEXT : PLACE_ALONE)
}

/** the timer looks like the text of the church's songs: same font, color and shadow */
export function makeTimerItem(textStyle: string, withText: boolean) {
    const look = textStyle
        .split(";")
        .map((rule) => rule.trim())
        .filter((rule) => /^(font-family|font-weight|font-style|color|text-shadow)\s*:/i.test(rule))
        .map((rule) => rule + ";")
        .join("")
    return { type: "timer", style: (withText ? PLACE_BELOW_TEXT : PLACE_ALONE) + look }
}

export const TITLE_STYLE = "top:160px;left:50px;height:220px;width:1820px;"

/** every use of a slide in the arrangements, also as a child slide of a group: change() edits its data */
export function updateSlideRefs(show: any, slideId: string, change: (ref: any) => void) {
    const parentId = Object.keys(show.slides).find((id) => (show.slides[id].children || []).includes(slideId))
    Object.values<any>(show.layouts || {}).forEach((layout) =>
        (layout.slides || []).forEach((ref: any) => {
            if (ref.id === slideId) change(ref)
            else if (parentId && ref.id === parentId) {
                ref.children = { ...(ref.children || {}) }
                ref.children[slideId] = { ...(ref.children[slideId] || {}) }
                change(ref.children[slideId])
            }
        })
    )
}

/** a duration starts when the slide is shown; a countdown to a time of day always runs */
export function setAutoStart(ref: any, type: CountdownTime["type"], id: string) {
    const actions = { ...(ref.actions || {}) }
    const list: any[] = actions.slideActions || []
    const starts = !!actions.startTimer || list.some((a) => a?.triggers?.includes("start_slide_timers"))
    if (type === "counter" && !starts) actions.slideActions = [...list, { id, triggers: ["start_slide_timers"], actionValues: {} }]
    if (type === "clock") {
        delete actions.startTimer
        actions.slideActions = list.filter((a) => !a?.triggers?.includes("start_slide_timers"))
    }
    ref.actions = actions
}
