import { expect, it } from "vitest"
import { formatTime, getFrameLength } from "./inspectorTime"

it("shows hundredths", () => {
    expect([0, 1.005, 59.999, 61.5, 3661.25, NaN].map(formatTime)).toEqual(["00:00.00", "00:01.00", "01:00.00", "01:01.50", "1:01:01.25", "00:00.00"])
    expect(getFrameLength(0)).toBe(0.04)
})
