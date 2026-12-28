import { describe, expect, it } from "vitest"
import { findScene, hasOwnLight, readMoments } from "./lightAutoData"

describe("lights that follow the song", () => {
    const moments = readMoments({ chorus: "a", song: "b", empty: "c", verse: "deleted", other: "a" }, [{ id: "a" }, { id: "b" }, { id: "c" }])

    it("forgets deleted scenes and unknown moments", () => {
        expect(moments).toEqual({ chorus: "a", song: "b", empty: "c" })
        expect(readMoments(undefined, [])).toEqual({})
    })

    it("takes the scene of the part, or the common one of the songs", () => {
        expect(findScene(moments, "song", "chorus")).toBe("a")
        expect(findScene(moments, "song", "verse")).toBe("b")
        expect(findScene(moments, "song", "own-group")).toBe("b")
        expect(findScene(moments, "empty")).toBe("c")
        expect(findScene(moments, "video")).toBe("")
    })

    it("a part named like another moment is still a part of the song", () => {
        expect(findScene({ empty: "c", song: "b" }, "song", "")).toBe("b")
    })

    it("finds the light action of a slide, also inside a macro", () => {
        const macros = { m: { triggers: ["wait", "light_scene:1"] }, loop: { triggers: ["run_action"], actionValues: { run_action: { id: "loop" } } } }
        expect(hasOwnLight([{ triggers: ["light_scene:x"] }] as any, {})).toBe(true)
        expect(hasOwnLight([{ triggers: ["run_action:2"], actionValues: { "run_action:2": { id: "m" } } }] as any, macros)).toBe(true)
        expect(hasOwnLight([{ triggers: ["run_action"], actionValues: { run_action: { id: "loop" } } }] as any, macros)).toBe(false)
        expect(hasOwnLight([{ triggers: ["clear_background"] }] as any, macros)).toBe(false)
        expect(hasOwnLight(undefined, macros)).toBe(false)
    })
})
