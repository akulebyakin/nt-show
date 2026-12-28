import { describe, expect, it } from "vitest"
import { defaultThemes } from "./defaultThemes"

// contrast of two colors by WCAG 2.2: 4.5 is enough for text, 3 for icons and marks
function getLuminance(hex: string) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function getContrastRatio(a: string, b: string) {
    const [dark, light] = [getLuminance(a), getLuminance(b)].sort((x, y) => x - y)
    return (light + 0.05) / (dark + 0.05)
}

// --text-muted in public/global.css
function mix(a: string, b: string, share: number) {
    return (
        "#" +
        [1, 3, 5]
            .map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * share + parseInt(b.slice(i, i + 2), 16) * (1 - share)))
            .map((c) => c.toString(16).padStart(2, "0"))
            .join("")
    )
}

describe("NT Dark", () => {
    const colors = defaultThemes.default.colors as { [key: string]: string }
    const muted = mix(colors.text, colors.primary, 0.66)
    const panels = ["primary-darkest", "primary-darker", "primary"]

    it.each(panels)("texts are easy to read on %s", (panel) => {
        expect(getContrastRatio(colors.text, colors[panel])).toBeGreaterThan(7)
        expect(getContrastRatio(muted, colors[panel])).toBeGreaterThan(4.5)
        expect(getContrastRatio(colors.secondary, colors[panel])).toBeGreaterThan(4.5)
        expect(getContrastRatio("#ff453a", colors[panel])).toBeGreaterThan(3)
    })

    it("panels get lighter step by step", () => {
        const steps = [...panels, "primary-lighter"].map((id) => getLuminance(colors[id]))
        expect(steps).toEqual([...steps].sort((a, b) => a - b))
    })
})
