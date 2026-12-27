import { describe, expect, it } from "vitest"
import { createThief, updateThief, type Point, type Thief } from "./cursorThief"

const viewport = { width: 1200 }

function play(thief: Thief, pointer: Point | null, ms: number) {
    const states: string[] = [thief.state]
    for (let time = 0; time < ms; time += 16) {
        thief = updateThief(thief, pointer, viewport, 16)
        if (states[states.length - 1] !== thief.state) states.push(thief.state)
    }
    return { thief, states }
}

describe("cursor thief", () => {
    const pointer = { x: 600, y: 300 }

    it("runs to the pointer, fails three times and falls asleep", () => {
        const { states } = play(createThief(pointer, viewport), pointer, 30000)
        expect(states).toEqual(["run", "tug", "fall", "rest", "tug", "fall", "rest", "tug", "fall", "rest", "sleep"])
    })

    it("holds on to a pointer that moves a little and chases one that moves away", () => {
        const { thief } = play(createThief(pointer, viewport), pointer, 3000)
        expect(thief.state).toBe("tug")

        const dragged = updateThief(thief, { x: 610, y: 305 }, viewport, 16)
        expect(dragged.state).toBe("tug")
        expect(dragged.x - thief.x).toBeCloseTo(10)

        expect(updateThief(thief, { x: 200, y: 300 }, viewport, 16)).toMatchObject({
            state: "run",
            facing: "left"
        })
    })

    it("wakes up when the pointer moves away", () => {
        const { thief } = play(createThief(pointer, viewport), pointer, 30000)
        expect(updateThief(thief, { x: 900, y: 500 }, viewport, 16).state).toBe("run")
    })

    it("stands inside of the window at both edges", () => {
        for (const x of [2, 1198]) {
            const { thief } = play(createThief({ x, y: 300 }, viewport), { x, y: 300 }, 3000)
            expect(thief.state).toBe("tug")
            expect(thief.x).toBeGreaterThanOrEqual(30)
            expect(thief.x).toBeLessThanOrEqual(1170)
        }
    })

    it("waits while the pointer is outside of the window", () => {
        const { thief } = play(createThief(pointer, viewport), pointer, 3000)
        expect(updateThief(thief, null, viewport, 16)).toMatchObject({
            state: "wait",
            x: thief.x
        })
    })

    it("is proud for a moment after a slide change, then runs to the pointer", () => {
        const proud: Thief = { state: "proud", x: 900, y: 200, side: 1, facing: "right", timeLeft: 700, attempts: 0 }
        const { states } = play(proud, pointer, 1000)
        expect(states).toEqual(["proud", "run"])
        expect(play(proud, null, 1000).states).toEqual(["proud", "wait"])
    })
})
