import { readFileSync } from "fs"
import { describe, expect, it } from "vitest"
import type { TransitionType } from "../../types/Show"
import { getEffectFrame, getEffectVariant, slideEffects } from "./slideEffects"

const box = { width: 1920, height: 1080, solid: true }
const types = Object.keys(slideEffects) as TransitionType[]
const all = types.flatMap((type) => (slideEffects[type]!.variants || [""]).map((variant) => [type, variant] as const))

describe("slide effects", () => {
    it.each(all)("%s %s has valid styles all the way", (type, variant) => {
        // elastic easing goes a bit under 0 and over 1
        for (const progress of [-0.1, 0, 0.01, 0.37, 0.5, 0.99, 1, 1.1]) {
            for (const role of ["in", "out"] as const) {
                const css = getEffectFrame(type, progress, role, { direction: variant }, box, slideEffects[type]!.parts ? 0 : undefined)
                expect(css).not.toMatch(/NaN|undefined|Infinity|e-/)
            }
        }
    })

    it("the order of appearing stays between 0 and 1", () => {
        for (const [type, variant] of all) {
            const order = slideEffects[type]!.order
            if (!order) continue
            for (let i = 0; i < 200; i++) {
                const value = order((i % 20) / 20, Math.floor(i / 20) / 10, variant)
                expect(value).toBeGreaterThanOrEqual(0)
                expect(value).toBeLessThanOrEqual(1)
            }
        }
    })

    it("a direction of another effect is replaced by the default one", () => {
        expect(getEffectVariant("push", { direction: "left_right" })).toBe("left_right")
        expect(getEffectVariant("push", { direction: "wheel_4" })).toBe("right_left")
        expect(getEffectVariant("push", undefined)).toBe("right_left")
    })

    it.each(["en", "ru"])("every effect and variant has a name in %s", (language) => {
        const { transition } = JSON.parse(readFileSync(`public/lang/${language}.json`, "utf8"))
        for (const [type, variant] of all) {
            expect(transition[type]).toBeTruthy()
            if (variant && !/^(left|right|top|bottom)_/.test(variant)) expect(transition[`variant_${variant}`]).toBeTruthy()
        }
    })
})
