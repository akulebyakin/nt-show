import type { Event } from "../../../../types/Calendar"

// The calendar events a timer can count down to, and new events made right in the timer window.

const ONE_HOUR = 3600000

export interface NewEventInput {
    name: string
    date: string // YYYY-MM-DD
    time: string // HH:MM
}

/** Events that have not started yet, the nearest first. The chosen event stays in the list when it has passed. */
export function getTimerEvents(events: { [key: string]: Event }, now: number, chosenId = "") {
    return Object.entries(events)
        .map(([id, event]) => ({ id, name: event?.name || "", from: new Date(event?.from) }))
        .filter(({ id, from }) => !isNaN(from.getTime()) && (from.getTime() > now || id === chosenId))
        .sort((a, b) => a.from.getTime() - b.from.getTime())
}

const twoDigits = (value: number) => value.toString().padStart(2, "0")

/** Starts with the next full hour. */
export function getNewEventInput(now: Date): NewEventInput {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1)
    return {
        name: "",
        date: `${next.getFullYear()}-${twoDigits(next.getMonth() + 1)}-${twoDigits(next.getDate())}`,
        time: `${twoDigits(next.getHours())}:00`
    }
}

/** Local start time, or null when the date or time is not filled in. */
export function getNewEventStart({ date, time }: NewEventInput) {
    if (!date || !time) return null
    const start = new Date(`${date}T${time}`)
    return isNaN(start.getTime()) ? null : start
}

export function canCreateEvent(input: NewEventInput, now: number) {
    return !!input.name.trim() && (getNewEventStart(input)?.getTime() || 0) > now
}

/** A normal one hour calendar event, the same as from the calendar. */
export function createEventData(input: NewEventInput): Event | null {
    const start = getNewEventStart(input)
    if (!start) return null

    return {
        type: "event",
        name: input.name.trim(),
        color: "#FFFFFF",
        time: true,
        from: start.toString(),
        to: new Date(start.getTime() + ONE_HOUR).toString(),
        repeat: false,
        location: "",
        notes: "",
        notesInternal: ""
    }
}
