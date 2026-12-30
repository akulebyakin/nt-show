import { describe, expect, it } from "vitest"
import { getDestination, getSlideshow, toggleScreen } from "./headerTools"

const slide = (data: any) => ({ data })
const isBound = (bindings: string[], id: string) => bindings.includes(id)
const outputs = ["hall", "lobby", "stream"]

describe("getSlideshow", () => {
    it("is off without timers", () => {
        expect(getSlideshow([slide({}), slide({ nextTimer: 0 })])).toEqual({ isOn: false, seconds: 0 })
        expect(getSlideshow([])).toEqual({ isOn: false, seconds: 0 })
    })

    it("gives the time when it is the same, disabled slides do not count", () => {
        expect(getSlideshow([slide({ nextTimer: 5 }), slide({ nextTimer: 5 }), slide({ disabled: true })])).toEqual({ isOn: true, seconds: 5 })
    })

    it("is on but has no common time when the slides differ", () => {
        expect(getSlideshow([slide({ nextTimer: 5 }), slide({})])).toEqual({ isOn: true, seconds: 0 })
    })
})

describe("getDestination", () => {
    it("is all screens without a choice", () => {
        expect(getDestination([slide({}), slide({ bindings: [] })], outputs, isBound)).toEqual({ screens: outputs, isAll: true, mixed: false })
    })

    it("gives the chosen screens", () => {
        expect(getDestination([slide({ bindings: ["lobby"] }), slide({ bindings: ["lobby"] })], outputs, isBound)).toEqual({ screens: ["lobby"], isAll: false, mixed: false })
    })

    it("notices slides with different choices", () => {
        expect(getDestination([slide({ bindings: ["lobby"] }), slide({})], outputs, isBound)).toEqual({ screens: ["lobby"], isAll: false, mixed: true })
    })

    it("ignores screens that are not on this computer", () => {
        expect(getDestination([slide({ bindings: ["gone"] })], outputs, isBound).isAll).toBe(true)
    })
})

describe("toggleScreen", () => {
    it("chooses only one screen from all", () => {
        expect(toggleScreen({ screens: outputs, isAll: true }, "lobby", outputs)).toEqual(["lobby"])
    })

    it("adds and removes screens", () => {
        expect(toggleScreen({ screens: ["lobby"], isAll: false }, "hall", outputs)).toEqual(["hall", "lobby"])
        expect(toggleScreen({ screens: ["hall", "lobby"], isAll: false }, "hall", outputs)).toEqual(["lobby"])
    })

    it("goes back to all screens when none or all are chosen", () => {
        expect(toggleScreen({ screens: ["lobby"], isAll: false }, "lobby", outputs)).toBeUndefined()
        expect(toggleScreen({ screens: ["hall", "lobby"], isAll: false }, "stream", outputs)).toBeUndefined()
    })
})
