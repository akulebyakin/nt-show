import { describe, expect, it } from "vitest"
import { canCreateEvent, createEventData, getNewEventInput, getTimerEvents } from "./timerEvents"

const now = new Date(2026, 11, 30, 22, 15)
const event = (name: string, from: Date) => ({ type: "event" as const, name, color: null, from: from.toString(), to: from.toString(), time: true, repeat: false })
const events = {
    later: event("Later", new Date(2027, 0, 10, 11)),
    past: event("Past", new Date(2026, 11, 1, 11)),
    next: event("Next", new Date(2027, 0, 3, 11))
}

describe("Events of a timer", () => {
    it("lists upcoming events, the nearest first", () => {
        expect(getTimerEvents(events, now.getTime()).map((a) => a.id)).toEqual(["next", "later"])
    })

    it("keeps the chosen event after it has passed, but not a deleted one", () => {
        expect(getTimerEvents(events, now.getTime(), "past").map((a) => a.id)).toEqual(["past", "next", "later"])
        expect(getTimerEvents(events, now.getTime(), "deleted").map((a) => a.id)).toEqual(["next", "later"])
    })

    it("suggests the next full hour, also over midnight and new year", () => {
        expect(getNewEventInput(now)).toEqual({ name: "", date: "2026-12-30", time: "23:00" })
        expect(getNewEventInput(new Date(2026, 11, 31, 23, 30))).toEqual({ name: "", date: "2027-01-01", time: "00:00" })
    })

    it("needs a name and a time in the future", () => {
        const input = { name: "Service", date: "2027-01-03", time: "11:00" }
        expect(canCreateEvent(input, now.getTime())).toBe(true)
        expect(canCreateEvent({ ...input, name: " " }, now.getTime())).toBe(false)
        expect(canCreateEvent({ ...input, date: "" }, now.getTime())).toBe(false)
        expect(canCreateEvent({ ...input, date: "2026-12-30" }, now.getTime())).toBe(false)
    })

    it("makes a calendar event in local time", () => {
        const data = createEventData({ name: " Service ", date: "2027-01-03", time: "11:00" })!
        expect(data.name).toBe("Service")
        expect(new Date(data.from)).toEqual(new Date(2027, 0, 3, 11))
        expect(new Date(data.to)).toEqual(new Date(2027, 0, 3, 12))
    })
})
