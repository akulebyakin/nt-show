import { describe, expect, it } from "vitest"
import { addRecent, clampTime, matchesSearch, pickMusicKey, stepSpeed } from "./musicControl"

const audio = {}

describe("pickMusicKey", () => {
    const noEffects = () => false

    it("prefers the playlist song, then the one started last", () => {
        const playing = { "a.mp3::0": { audio }, "b.mp3": { audio } }
        expect(pickMusicKey(playing, "a.mp3::0", noEffects)).toBe("a.mp3::0")
        expect(pickMusicKey(playing, "", noEffects)).toBe("b.mp3")
        expect(pickMusicKey(playing, "gone.mp3::3", noEffects)).toBe("b.mp3")
    })

    it("never picks a microphone, and an effect only when it is alone", () => {
        const isEffect = (path: string) => path === "bell.mp3"
        expect(pickMusicKey({ mic: { audio, isMic: true } }, "", isEffect)).toBe("")
        expect(pickMusicKey({ "a.mp3": { audio }, "bell.mp3": { audio } }, "", isEffect)).toBe("a.mp3")
        expect(pickMusicKey({ "bell.mp3": { audio } }, "", isEffect)).toBe("bell.mp3")
    })
})

describe("stepSpeed", () => {
    it("moves by 5% and lands on the grid", () => {
        expect(stepSpeed(1, 1)).toBe(1.05)
        expect(stepSpeed(1.05, -1)).toBe(1)
        expect(stepSpeed(0.97, 1)).toBe(1)
        expect(stepSpeed(0.97, -1)).toBe(0.95)
    })

    it("walks the whole range without rounding errors", () => {
        let speed = 0.5
        for (let i = 0; i < 20; i++) speed = stepSpeed(speed, 1)
        expect(speed).toBe(1.5)
        expect(stepSpeed(speed, 1)).toBe(1.5)
        expect(stepSpeed(0.5, -1)).toBe(0.5)
    })
})

describe("clampTime", () => {
    it("stays inside the played part and never reaches the end", () => {
        expect(clampTime(-5, 0, 100)).toBe(0)
        expect(clampTime(5, 10, 100)).toBe(10)
        expect(clampTime(105, 0, 100)).toBe(99.5)
        expect(clampTime(50, 0, 0)).toBe(50)
    })
})

describe("addRecent", () => {
    it("puts the newest first, without duplicates, and keeps 15", () => {
        expect(addRecent(["a", "b"], "b")).toEqual(["b", "a"])
        expect(addRecent(undefined, "a")).toEqual(["a"])
        expect(
            addRecent(
                Array.from({ length: 15 }, (_, i) => `${i}`),
                "new"
            )
        ).toHaveLength(15)
    })
})

describe("matchesSearch", () => {
    it("ignores case and word order, also for names from a Mac", () => {
        expect(matchesSearch("Великий Бог.mp3", "бог вел")).toBe(true)
        expect(matchesSearch("Великий Бог.mp3".normalize("NFD"), "великий")).toBe(true)
        expect(matchesSearch("Великий Бог.mp3", "свят")).toBe(false)
        expect(matchesSearch("a.mp3", "")).toBe(true)
    })
})
