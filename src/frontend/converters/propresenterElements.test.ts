import { describe, expect, it } from "vitest"
import { convertElement, getSlideFit } from "./propresenterElements"

const HD = getSlideFit({ width: 1920, height: 1080 })
const bounds = { origin: { x: 100, y: 50 }, size: { width: 400, height: 200 } }
const line = (value: string) => () => ({ lines: [{ align: "", text: [{ value, style: "" }] }] })
const convert = (element: any, { fit = HD, media = "", isVideo = false, text = "" } = {}) => convertElement({ element, media, isVideo }, fit, "", line(text))

describe("ProPresenter elements", () => {
    it("fits slides of another size into 1920x1080", () => {
        expect(convert({ bounds }, { fit: getSlideFit({ width: 3840, height: 2160 }), text: "a" })[0].style).toBe("left:50px;top:25px;width:200px;height:100px;")
        // 4:3 is centered
        expect(getSlideFit({ width: 1024, height: 768 })).toMatchObject({ scale: 1.40625, left: 240, top: 0 })
    })

    it("leaves out hidden elements", () => {
        expect(convert({ bounds, hidden: true }, { text: "note" })).toEqual([])
    })

    it("keeps rotation, opacity, fill, outline and margins", () => {
        const element = { bounds, rotation: 15, opacity: 0.5, fill: { enable: true, color: { red: 1, alpha: 1 } }, stroke: { enable: true, width: 4, color: { blue: 1, alpha: 1 } }, path: { shape: { type: "TYPE_ELLIPSE" } }, text: { margins: { left: 10 } } }
        const style = convert(element, { text: "a" })[0].style
        for (const part of ["transform:rotate(15deg);", "opacity:0.5;", "background-color:", "border:4px solid", "border-radius:50%;", "padding:0px 0px 0px 10px;"]) expect(style).toContain(part)
    })

    it("draws other shapes from their points, with the text on top", () => {
        const points = [{ point: { x: 0.5 } }, { point: { x: 1, y: 1 } }, { point: { y: 1 } }]
        const items = convert({ bounds, fill: { enable: true, color: { red: 1, alpha: 1 } }, path: { closed: true, points, shape: { type: "TYPE_ISOSCELES_TRIANGLE" } } }, { text: "a" })
        expect(items.map((item) => item.type)).toEqual(["icon", undefined])
        expect(items[0].customSvg).toContain('d="M 200 0 L 400 200 L 0 200 L 200 0 Z"')
    })

    it("keeps how a picture fills its box", () => {
        const fill = { enable: true, media: { image: { drawing: { scaleBehavior: "SCALE_BEHAVIOR_FILL", flippedHorizontally: true } } } }
        const items = convert({ bounds, fill }, { media: "/a.jpg" })
        expect(items).toHaveLength(1)
        expect(items[0]).toMatchObject({ type: "media", src: "/a.jpg", fit: "cover", flipped: true })
    })
})
