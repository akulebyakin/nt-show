import { describe, expect, it } from "vitest"
import { getPowerPointTransition, getProPresenterTransition } from "./slideTransition"

const pptTransition = (effect: any[], attributes = {}) => ({ "p:transition": effect, ":@": attributes })

describe("PowerPoint transitions", () => {
    it("keeps the effect, its speed and direction", () => {
        expect(getPowerPointTransition([{ "p:cSld": [] }, pptTransition([{ "p:fade": [] }], { spd: "slow" })])).toEqual({ type: "fade", duration: 1000, easing: "sine" })
        expect(getPowerPointTransition([pptTransition([{ "p:push": [], ":@": { dir: "u" } }], { spd: "med" })])).toMatchObject({ type: "push", duration: 750, custom: { direction: "bottom_top" } })
        expect(getPowerPointTransition([pptTransition([{ "p:push": [] }])])).toMatchObject({ type: "push", duration: 500, custom: { direction: "right_left" } })
    })

    it("reads newer effects and their exact length", () => {
        const wrapped = { "mc:AlternateContent": [{ "mc:Choice": [pptTransition([{ "p14:vortex": [] }], { spd: "slow", "p14:dur": "1600" })] }, { "mc:Fallback": [pptTransition([{ "p:fade": [] }])] }] }
        expect(getPowerPointTransition([wrapped])).toMatchObject({ type: "vortex", duration: 1600 })
    })

    it.each([
        ["p:fade", { thruBlk: "1" }, "fade_black", undefined],
        ["p:wipe", { dir: "d" }, "wipe", "top_bottom"],
        ["p:strips", { dir: "rd" }, "wipe", "to_bottom_right"],
        ["p:split", { orient: "vert" }, "split", "vertical_out"],
        ["p:split", { dir: "in" }, "split", "horizontal_in"],
        ["p:pull", { dir: "ru" }, "uncover", "to_top_right"],
        ["p:zoom", {}, "shape", "box_out"],
        ["p:wheel", { spokes: "1" }, "clock", "clockwise"],
        ["p:wheel", {}, "clock", "wheel_4"],
        ["p14:prism", {}, "cube", "right_left"],
        ["p14:prism", { isInverted: "1", dir: "u" }, "box", "bottom_top"],
        ["p14:prism", { isContent: "1" }, "rotate", "right_left"],
        ["p14:doors", { dir: "vert" }, "doors", "vertical"],
        ["p15:prstTrans", { prst: "curtains" }, "curtains", undefined],
        ["p15:prstTrans", { prst: "pageCurlDouble", invX: "1" }, "page_turn", "left_right"],
        ["p159:morph", { option: "byObject" }, "fade", undefined]
    ])("%s %j becomes %s", (tag, attributes, type, direction) => {
        const transition = getPowerPointTransition([pptTransition([{ [tag]: [], ":@": attributes }])])
        expect(transition?.type).toBe(type)
        expect(transition?.custom?.direction).toBe(direction)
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
        expect(getProPresenterTransition({ duration: 1, effect: { name: "Push", variables: [{ name: "Direction", direction: { direction: "EFFECT_DIRECTION_RIGHT" } }] } })).toMatchObject({ type: "push", custom: { direction: "left_right" } })
        expect(getProPresenterTransition({ effect: { name: "Cut" } })).toMatchObject({ type: "none", duration: 0 })
    })

    it("nothing is set for an empty transition", () => {
        expect(getProPresenterTransition(undefined)).toBeNull()
        expect(getProPresenterTransition({})).toBeNull()
        expect(getProPresenterTransition({ duration: 1 })).toBeNull()
    })
})
