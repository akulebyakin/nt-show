import { describe, expect, it } from "vitest"
import type { Transition } from "../../types/Show"
import { changeTransitionType, getShowTransition, hasOwnTransitions } from "./showTransitions"

const none: Transition = { type: "none", duration: 0, easing: "linear" }
const fade: Transition = { type: "fade", duration: 500, easing: "sine" }

describe("changeTransitionType", () => {
    it("gives an imported slide without a transition a visible duration", () => {
        expect(changeTransitionType(none, "scale", 500)).toEqual({ type: "scale", duration: 500, easing: "linear" })
    })

    it("keeps the chosen duration", () => {
        expect(changeTransitionType({ ...fade, duration: 1200 }, "slide", 500).duration).toBe(1200)
    })

    it("does not touch the duration for none", () => {
        expect(changeTransitionType(fade, "none", 500)).toEqual({ ...fade, type: "none" })
    })
})

describe("getShowTransition", () => {
    it("has nothing for slides that follow the common transition", () => {
        expect(getShowTransition([{ data: {} }, { data: null }, {}], "transition")).toEqual({ first: null, mixed: false })
    })

    it("finds one transition shared by all slides", () => {
        expect(getShowTransition([{ data: { transition: none } }, { data: { transition: { ...none } } }], "transition")).toEqual({ first: none, mixed: false })
    })

    it("tells when the slides differ or only some have their own", () => {
        expect(getShowTransition([{ data: { transition: fade } }, { data: { transition: none } }], "transition").mixed).toBe(true)
        expect(getShowTransition([{ data: {} }, { data: { transition: none } }], "transition")).toEqual({ first: none, mixed: true })
    })
})

describe("hasOwnTransitions", () => {
    it("looks at both the slide and its background", () => {
        expect(hasOwnTransitions([{ data: {} }])).toBe(false)
        expect(hasOwnTransitions([{ data: { mediaTransition: none } }])).toBe(true)
    })
})
