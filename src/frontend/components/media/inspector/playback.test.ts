import { describe, expect, it } from "vitest"
import { canRepeat, getChannelMap, getMarkersAround, getObjectPosition, getPassedMarkers, getPlacementCss, getRemainingTime, getRotation, hasRepeatLimit } from "./playback"

describe("repeat", () => {
    it("plays the chosen number of times", () => {
        expect([0, 1, 2, 3].map((played) => canRepeat({ playCount: 3 }, played))).toEqual([true, true, false, false])
        expect(canRepeat({}, 100)).toBe(true)
        expect(hasRepeatLimit({ playCount: 0, playTime: 0 })).toBe(false)
    })

    it("knows how long is left", () => {
        const data = { time: 8, end: 10, speed: 2, played: 0, playedTime: 4 }
        expect(getRemainingTime({}, data)).toBe(1)
        expect(getRemainingTime({ loop: true }, data)).toBe(Infinity)
        expect(getRemainingTime({ loop: true, playCount: 1 }, data)).toBe(1)
        expect(getRemainingTime({ loop: true, playTime: 7 }, data)).toBe(3)
    })
})

describe("markers", () => {
    const markers = [
        { name: "a", time: 0 },
        { name: "b", time: 5 }
    ]
    const names = (...args: [number | null, number, number?]) => getPassedMarkers(markers, ...args).map((a) => a.name)

    it("runs a marker once, when it is passed", () => {
        expect(names(null, 0.05)).toEqual(["a"])
        expect(names(0.05, 0.15)).toEqual([])
        expect(names(4.95, 5)).toEqual(["b"])
        expect(names(5, 5.1)).toEqual([])
    })
    it("runs again when the video repeats", () => expect(names(9.9, 0.1)).toEqual(["a"]))
    it("does not run what the slider jumped over", () => {
        expect(names(1, 8)).toEqual([])
        expect(names(9, 7)).toEqual([])
        expect(names(null, 5, 5)).toEqual(["b"])
    })
    it("finds the current and the next one", () => {
        expect(getMarkersAround(markers, 3)).toEqual({ current: markers[0], next: markers[1] })
        expect(getMarkersAround(markers, 6).next).toBe(null)
    })
})

describe("channels", () => {
    it("does nothing until something is changed", () => expect(getChannelMap([{}, { volume: 1 }], 2)).toBe(null))
    it("mutes, plays one, and swaps", () => {
        expect(getChannelMap([{ muted: true }], 2)).toEqual([
            { gain: 0, to: 0 },
            { gain: 1, to: 1 }
        ])
        expect(getChannelMap([{ solo: true, to: 1 }, { volume: 0.5 }], 2)).toEqual([
            { gain: 1, to: 1 },
            { gain: 0, to: 1 }
        ])
    })
})

describe("place on the screen", () => {
    it("rotates by quarter turns", () => {
        expect([undefined, 90, -90, 360].map((rotation) => getRotation({ rotation }))).toEqual([0, 90, 270, 0])
        expect(getPlacementCss({ rotation: 90 })).toContain("width: 100cqh")
    })
    it("crops videos with css only", () => {
        const style = { cropping: { top: 10, left: 5 } }
        expect(getPlacementCss(style, true)).toContain("inset(10px 0px 0px 5px)")
        expect(getPlacementCss(style)).not.toContain("inset")
    })
})

it("keeps the chosen side of the screen when the file is turned or mirrored", () => {
    const left = { fitPosition: "0% 50%" }
    expect(getObjectPosition(left)).toBe("0% 50%")
    expect(getObjectPosition({ ...left, rotation: 90 })).toBe("50% 100%")
    expect(getObjectPosition({ ...left, rotation: 270 })).toBe("50% 0%")
    expect(getObjectPosition({ ...left, flipped: true })).toBe("100% 50%")
})
