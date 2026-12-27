import { describe, expect, it } from "vitest"
import { getPowerPointTransition, getProPresenterTransition } from "./slideTransition"

const pptTransition = (effect: any[], attributes = {}) => ({ "p:transition": effect, ":@": attributes })

describe("PowerPoint transitions", () => {
    it("keeps the effect, its speed and direction", () => {
        expect(getPowerPointTransition([{ "p:cSld": [] }, pptTransition([{ "p:fade": [] }], { spd: "slow" })])).toEqual({ type: "fade", duration: 1000, easing: "sine" })
        expect(getPowerPointTransition([pptTransition([{ "p:push": [], ":@": { dir: "u" } }], { spd: "med" })])).toMatchObject({ type: "slide", duration: 750, custom: { direction: "bottom_top" } })
        expect(getPowerPointTransition([pptTransition([{ "p:push": [] }])])).toMatchObject({ type: "slide", duration: 500, custom: { direction: "right_left" } })
    })

    it("reads newer effects and their exact length", () => {
        const wrapped = { "mc:AlternateContent": [{ "mc:Choice": [pptTransition([{ "p14:vortex": [] }], { spd: "slow", "p14:dur": "1600" })] }, { "mc:Fallback": [pptTransition([{ "p:fade": [] }])] }] }
        expect(getPowerPointTransition([wrapped])).toMatchObject({ type: "spin", duration: 1600 })
    })

    it("a cut is an instant change, no effect is no transition", () => {
        expect(getPowerPointTransition([pptTransition([{ "p:cut": [] }])])).toMatchObject({ type: "none", duration: 0 })
        expect(getPowerPointTransition([pptTransition([], { advTm: "3000" })])).toBeNull()
        expect(getPowerPointTransition([{ "p:cSld": [] }])).toBeNull()
    })
})

describe("ProPresenter transitions", () => {
    it("converts seconds, effects and directions", () => {
        expect(getProPresenterTransition({ duration: 0.7, effect: { name: "Dissolve" } })).toMatchObject({ type: "fade", duration: 700 })
        expect(getProPresenterTransition({ duration: 1, effect: { name: "Push", variables: [{ name: "Direction", direction: { direction: "EFFECT_DIRECTION_RIGHT" } }] } })).toMatchObject({ type: "slide", custom: { direction: "left_right" } })
        expect(getProPresenterTransition({ effect: { name: "Cut" } })).toMatchObject({ type: "none", duration: 0 })
    })

    it("nothing is set for an empty transition", () => {
        expect(getProPresenterTransition(undefined)).toBeNull()
        expect(getProPresenterTransition({})).toBeNull()
        expect(getProPresenterTransition({ duration: 1 })).toBeNull()
    })
})
