import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ChurchPlanningCue, ChurchPlanningLiveStatus } from "../../../types/ChurchPlanning"
import { LiveReporter, type LiveAnswer } from "./live"

const cue = (group: string): ChurchPlanningCue => ({ presentation: "Song", group, bridge: "NT Show" })

let sent: string[] = []
let statuses: ChurchPlanningLiveStatus[] = []
let answer: LiveAnswer = { status: "live" }
let takes = 0
let reporter: LiveReporter

beforeEach(() => {
    vi.useFakeTimers()
    sent = []
    statuses = []
    answer = { status: "live" }
    takes = 0
    reporter = new LiveReporter(
        async (serviceId, data) => {
            sent.push(`${serviceId} ${data ? data.group : "end"}`)
            if (takes) await new Promise((resolve) => setTimeout(resolve, takes))
            return answer
        },
        (status) => statuses.push(status)
    )
})
afterEach(() => vi.useRealTimers())

describe("What is live, for Church Planning", () => {
    it("sends a change at once and repeats it every 10 seconds", async () => {
        reporter.set({ serviceId: 9, cue: cue("verse") })
        expect(sent).toEqual(["9 verse"])
        await vi.advanceTimersByTimeAsync(20_500)
        expect(sent).toEqual(["9 verse", "9 verse", "9 verse"])
        expect(statuses).toEqual(["live"])
    })

    it("sends only the last slide when somebody goes through them quickly, and stays under 60 a minute", async () => {
        for (let i = 0; i < 100; i++) {
            reporter.set({ serviceId: 9, cue: cue(`${i}`) })
            await vi.advanceTimersByTimeAsync(100)
        }
        await vi.advanceTimersByTimeAsync(1100)
        expect(sent.length).toBeLessThanOrEqual(11)
        expect(sent.at(-1)).toBe("9 99")
    })

    it("never has two requests at once", async () => {
        takes = 3000
        reporter.set({ serviceId: 9, cue: cue("a") })
        await vi.advanceTimersByTimeAsync(1500)
        reporter.set({ serviceId: 9, cue: cue("b") })
        reporter.set({ serviceId: 9, cue: cue("c") })
        expect(sent).toEqual(["9 a"])
        await vi.advanceTimersByTimeAsync(1600)
        expect(sent).toEqual(["9 a", "9 c"])
    })

    it("ends the service at once, and the old one before a new one", async () => {
        await reporter.set({ serviceId: 9, cue: cue("a") })
        reporter.set({ serviceId: 10, cue: cue("b") })
        await vi.advanceTimersByTimeAsync(1200)
        expect(sent).toEqual(["9 a", "9 end", "10 b"])
        await reporter.set(null)
        expect(sent.at(-1)).toBe("10 end")
        await vi.advanceTimersByTimeAsync(60_000)
        expect(sent).toHaveLength(4)
        expect(statuses).toEqual(["live", "off"])
    })

    it("waits as long as the server asks", async () => {
        answer = { status: "live", retryAfter: 20 }
        reporter.set({ serviceId: 9, cue: cue("a") })
        await vi.advanceTimersByTimeAsync(5000)
        reporter.set({ serviceId: 9, cue: cue("b") })
        await vi.advanceTimersByTimeAsync(14_000)
        expect(sent).toEqual(["9 a"])
        await vi.advanceTimersByTimeAsync(1100)
        expect(sent).toEqual(["9 a", "9 b"])
    })

    it("tries again without internet, but not without permission", async () => {
        answer = { status: "offline" }
        reporter.set({ serviceId: 9, cue: cue("a") })
        await vi.advanceTimersByTimeAsync(10_500)
        expect(sent).toHaveLength(2)
        answer = { status: "denied" }
        await vi.advanceTimersByTimeAsync(60_000)
        expect(sent).toHaveLength(3)
        expect(statuses).toEqual(["offline", "denied"])
    })
})
