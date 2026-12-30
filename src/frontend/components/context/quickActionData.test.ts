import { describe, expect, it } from "vitest"
import type { SlideAction } from "../../../types/Show"
import { getStageQuickAction, hasQuickAction, opensSlide, replaceQuickAction, setQuickAction, setStageQuickAction } from "./quickActionData"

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

describe("stage mode of a slide", () => {
    const STAGE = "change_stage_output_layout"
    const stage = (id: string, stageLayoutId: string, extra = {}): SlideAction => ({ id, triggers: [`${STAGE}:${id}`], actionValues: { [`${STAGE}:${id}`]: { stageLayoutId, ...extra } } })

    it("keeps one mode, in the same place", () => {
        const list = [stage("a", "text"), music("b", "/song.mp3"), stage("c", "old")]
        const updated = setStageQuickAction(list, STAGE, stage("d", "mirror"))
        expect(updated).toHaveLength(2)
        expect(getStageQuickAction(updated, STAGE)).toBe("mirror")
        expect(updated[1].id).toBe("b")
    })

    it("removes the mode and nothing else", () => {
        const list = [stage("a", "text"), music("b", "/song.mp3")]
        expect(setStageQuickAction(list, STAGE, null)).toEqual([list[1]])
        expect(getStageQuickAction(undefined, STAGE)).toBe("")
    })

    it("leaves an action for one of several screens alone", () => {
        const list = [stage("a", "text", { outputId: "left" })]
        expect(getStageQuickAction(list, STAGE)).toBe("")
        expect(setStageQuickAction(list, STAGE, stage("b", "mirror"))).toHaveLength(2)
        expect(setStageQuickAction(list, STAGE, null)).toEqual(list)
    })
})
