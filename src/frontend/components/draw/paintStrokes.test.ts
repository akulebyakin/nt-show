import { describe, expect, test } from "vitest"
import { getDots, splitByStyle, splitStrokes } from "./paintStrokes"

const point = (x: number, y = 0, extra = {}) => ({ x, y, size: 10, color: "#ffffff", ...extra })

describe("painted strokes", () => {
    test("splits at mouseup and skips empty points", () => {
        expect(splitStrokes([point(0, 0, { size: 0 }), "mouseup", point(1), point(2), "mouseup", point(3)])).toEqual([[point(1), point(2)], [point(3)]])
    })

    test("a style change starts a new part without a gap", () => {
        const runs = splitByStyle([point(0), point(10), point(20, 0, { size: 30 })])
        expect(runs).toEqual([
            [point(0), point(10)],
            [point(10, 0, { size: 30 }), point(20, 0, { size: 30 })]
        ])
    })

    test("dots are evenly spaced, however the line was painted", () => {
        const expected = [0, 20, 40, 60]
        expect(getDots([point(0), point(65)], 20).map((a) => a.x)).toEqual(expected)
        expect(getDots([point(0), point(7), point(7), point(33), point(65)], 20).map((a) => Math.round(a.x))).toEqual(expected)
    })
})
