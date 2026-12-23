import { describe, expect, it } from "vitest"
import type { SlideAction } from "../../../types/Show"
import { hasQuickAction, opensSlide, replaceQuickAction, setQuickAction } from "./quickActionData"

const macro = (id: string, macroId: string, trigger = "run_action"): SlideAction => ({ id, triggers: [trigger], actionValues: { [trigger]: { id: macroId } } })
const music = (id: string, path: string): SlideAction => ({ id, triggers: ["start_music"], actionValues: { start_music: { path } } })

describe("quick actions of a slide", () => {
    it("adds a macro once and removes only that macro", () => {
        const one = setQuickAction(undefined, macro("a", "light"), true)
        const two = setQuickAction(one, macro("b", "stage"), true)
        expect(setQuickAction(two, macro("c", "light"), true)).toEqual(two)
        expect(setQuickAction(two, macro("d", "light"), false)).toEqual([macro("b", "stage")])
    })

    it("recognizes a macro that was added in the macro window", () => {
        const list = [macro("a", "light", "run_action:x1y2z")]
        expect(hasQuickAction(list, "run_action", "light")).toBe(true)
        expect(hasQuickAction(list, "run_action", "stage")).toBe(false)
        expect(setQuickAction(list, macro("b", "light"), false)).toEqual([])
    })

    it("replaces the music and keeps the rest", () => {
        const list = [macro("a", "light"), music("b", "one.mp3")]
        expect(replaceQuickAction(list, music("c", "two.mp3"))).toEqual([macro("a", "light"), music("b", "two.mp3")])
        expect(replaceQuickAction([], music("c", "two.mp3"))).toEqual([music("c", "two.mp3")])
    })

    it("finds a macro that opens the same slide", () => {
        const action = { triggers: ["clear_audio", "index_select_slide"], actionValues: { index_select_slide: { index: 2 } } }
        expect(opensSlide(action, [0, 2])).toBe(true)
        expect(opensSlide(action, [1])).toBe(false)
    })
})
