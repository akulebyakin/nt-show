import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getFadedVolume, startFade } from "./fadeVolume"

describe("smooth change of the volume", () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())

    it("goes from one volume to the other", () => {
        expect(getFadedVolume(1, 0, 0, 1000)).toBe(1)
        expect(getFadedVolume(1, 0, 500, 1000)).toBe(0.5)
        expect(getFadedVolume(0.2, 0.8, 5000, 1000)).toBe(0.8)
    })

    it("ends exactly at the target and stops", () => {
        const set = vi.fn()
        startFade("main", 1, 0.3, 1, set)
        vi.advanceTimersByTime(1100)
        expect(set).toHaveBeenLastCalledWith(0.3)
        const calls = set.mock.calls.length
        vi.advanceTimersByTime(1000)
        expect(set).toHaveBeenCalledTimes(calls)
    })

    it("changes at once without a time", () => {
        const set = vi.fn()
        startFade("main", 1, 0, 0, set)
        expect(set).toHaveBeenCalledWith(0)
    })

    it("lets the last fade win", () => {
        const first = vi.fn()
        const second = vi.fn()
        startFade("main", 1, 0, 2, first)
        vi.advanceTimersByTime(500)
        const calls = first.mock.calls.length
        startFade("main", 0.75, 1, 1, second)
        vi.advanceTimersByTime(3000)
        expect(first).toHaveBeenCalledTimes(calls)
        expect(second).toHaveBeenLastCalledWith(1)
    })
})
