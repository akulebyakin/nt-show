import { get } from "svelte/store"
import { beforeEach, describe, expect, it } from "vitest"
import { outLocked, outputs } from "../../stores"
import { controlledOutputs, isMainClick, isMainLocked, passLock, stageOnly, stageOutputs, withStageOnly } from "./mainLock"

const list = () =>
    ({
        main: {
            name: "Main",
            out: { slide: { id: "a", index: 0 }, background: { path: "video.mp4" } }
        },
        stage: { name: "Stage", stageOutput: "x" }
    }) as any

describe("main screen lock", () => {
    beforeEach(() => {
        outLocked.set(false)
        stageOnly.set({})
        outputs.set(list())
    })

    it("gives the stage its own slide and leaves the main screen alone", () => {
        outLocked.set(true)
        stageOnly.set({ main: { slide: { id: "b", index: 3 } } })

        expect(get(stageOutputs).main.out?.slide?.id).toBe("b")
        expect(get(stageOutputs).main.out?.background?.path).toBe("video.mp4")
        expect(get(outputs)).toEqual(list())
    })

    it("can show nothing on the stage", () => {
        expect(withStageOnly(list(), { main: { slide: null } }).main.out?.slide).toBeNull()
    })

    it("does not copy anything when the stage follows the main screen", () => {
        const outs = list()
        expect(withStageOnly(outs, {})).toBe(outs)
        expect(withStageOnly(outs, { removed: { slide: null } })).toBe(outs)
    })

    it("follows the main screen again after unlocking", () => {
        outLocked.set(true)
        stageOnly.set({ main: { slide: { id: "b", index: 3 } } })
        expect(get(controlledOutputs).main.out?.slide?.id).toBe("b")

        outLocked.set(false)
        expect(get(stageOnly)).toEqual({})
        expect(get(controlledOutputs).main.out?.slide?.id).toBe("a")
    })

    it("passes the lock only for the deliberate click itself", () => {
        outLocked.set(true)
        expect(passLock(() => isMainLocked())).toBe(false)
        expect(isMainLocked()).toBe(true)
        expect(() =>
            passLock(() => {
                throw new Error()
            })
        ).toThrow()
        expect(isMainLocked()).toBe(true)
    })

    it("knows a double click and a click with Alt", () => {
        expect(isMainClick({ detail: 1 })).toBe(false)
        expect(isMainClick({ detail: 2 })).toBe(true)
        expect(isMainClick({ altKey: true, detail: 1 })).toBe(true)
        expect(isMainClick(null)).toBe(false)
    })
})
