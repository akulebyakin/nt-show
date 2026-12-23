import { describe, expect, it } from "vitest"
import { createMessage, FLASH_MS, formatTime, fromClient, getMessageName, getMessageState, toClient } from "./screenMessage"

describe("stage message", () => {
    it("only goes to the main screen when asked to", () => {
        expect(createMessage({ text: "Hi" }, "a", 0)?.main).toBe(false)
        expect(createMessage({ text: "Hi", main: "false" as any }, "a", 0)?.main).toBe(false)
        expect(createMessage({ text: "Hi", main: true }, "a", 0)?.main).toBe(true)
    })

    it("needs a text or a timer and survives wrong values", () => {
        expect(createMessage(undefined, "a", 0)).toBe(null)
        expect(createMessage({ text: "  " }, "a", 0)).toBe(null)
        expect(createMessage({ countdown: 60 }, "a", 0)).toMatchObject({ text: "", countdown: 60, seconds: 10 })
        expect(createMessage({ text: "Hi", seconds: "20" as any, countdown: "x" as any }, "a", 0)).toMatchObject({ seconds: 20, countdown: 0 })
    })

    it("flashes, stays and disappears", () => {
        const message = createMessage({ text: "Hi", seconds: 10 }, "a", 1000)!
        expect(getMessageState(message, 1000)).toMatchObject({ visible: true, flashing: true })
        expect(getMessageState(message, 1000 + FLASH_MS)).toMatchObject({ visible: true, flashing: false })
        expect(getMessageState(message, 1000 + FLASH_MS + 10000).visible).toBe(false)
    })

    it("stays until hidden", () => {
        expect(getMessageState(createMessage({ text: "Hi", seconds: 0 }, "a", 0)!, 1e9).visible).toBe(true)
    })

    it("counts down and flashes again at zero", () => {
        const message = createMessage({ countdown: 60, seconds: 5 }, "a", 0)!
        expect(getMessageState(message, 0).time).toBe("1:00")
        expect(getMessageState(message, 30500)).toMatchObject({ time: "0:30", flashing: false, ended: false })
        expect(getMessageState(message, 60000)).toMatchObject({ time: "0:00", flashing: true, ended: true, visible: true })
        expect(getMessageState(message, 60000 + FLASH_MS + 5000).visible).toBe(false)
    })

    it("does not depend on the clock of the tablet", () => {
        const message = createMessage({ countdown: 60 }, "a", 5000)!
        const received = fromClient(toClient(message, 15000), 999000)!
        expect(getMessageState(received, 999000).time).toBe("0:50")
        expect(fromClient(toClient(null, 0), 0)).toBe(null)
    })

    it("formats", () => {
        expect(formatTime(3725)).toBe("1:02:05")
        expect(getMessageName({ text: "End", countdown: 300 })).toBe("End · 5:00")
    })
})
