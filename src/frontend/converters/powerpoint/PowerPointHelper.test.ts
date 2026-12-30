import { XMLParser } from "fast-xml-parser"
import { describe, expect, it, vi } from "vitest"
import { PowerPointPackage } from "./PowerPointHelper"

// loads the whole app otherwise
vi.mock("../../components/edit/scripts/textStyle", () => ({ getItemText: (item: any) => (item.lines || []).flatMap((line: any) => line.text.map(({ value }: any) => value)).join("") }))
vi.mock("../../components/helpers/array", () => ({ clone: (value: any) => structuredClone(value) }))

// the same options as in pptToShow.ts
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", preserveOrder: true, allowBooleanAttributes: true, ignoreDeclaration: true, trimValues: false, parseTagValue: false })
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

function getItems(shapes: string, extraParts: { [path: string]: string } = {}, slideRels = "") {
    const parts: { [path: string]: string } = {
        "ppt/presentation.xml": `<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="18288000" cy="10287000"/></p:presentation>`,
        "ppt/_rels/presentation.xml.rels": `<Relationships><Relationship Id="rId1" Type="${REL}/slide" Target="slides/slide1.xml"/></Relationships>`,
        "ppt/slides/slide1.xml": `<p:sld><p:cSld><p:spTree>${shapes}</p:spTree></p:cSld></p:sld>`,
        "ppt/slides/_rels/slide1.xml.rels": `<Relationships>${slideRels}</Relationships>`,
        ...extraParts
    }
    const json = Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, parser.parse(xml)]))
    return new PowerPointPackage(json).getSlides()[0]!.items
}

const xfrm = (x: number, y: number, cx: number, cy: number) => `<a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/>`
const textBox = (paragraphs: string, bodyPr = "<a:bodyPr/>") => `<p:sp><p:nvSpPr/><p:spPr><a:xfrm>${xfrm(952500, 952500, 4762500, 952500)}</a:xfrm></p:spPr><p:txBody>${bodyPr}${paragraphs}</p:txBody></p:sp>`
const paragraph = (text: string, pPr = "", rPr = "") => `<a:p><a:pPr ${pPr}<a:r><a:rPr sz="1800">${rPr}</a:rPr><a:t>${text}</a:t></a:r></a:p>`

describe("PowerPoint slides", () => {
    it("wrapped bullet lines start under the text and paragraphs keep their space", () => {
        const bullet = `marL="381000" indent="-381000"><a:spcBef><a:spcPts val="900"/></a:spcBef><a:buChar char="•"/></a:pPr>`
        const [first, second] = getItems(textBox(paragraph("One", bullet) + paragraph("Two", bullet)))[0].lines!
        expect(first.align).toContain("padding-inline-start: 40px;text-indent: -40px;")
        // no space above the first paragraph
        expect(first.align).not.toContain("padding-top")
        expect(second.align).toContain("padding-top: 12px;")
        expect(first.text[0]).toMatchObject({ value: "•" })
        expect(first.text[0].style).toContain("min-width: 40px;text-indent: 0;")
    })

    it("numbers every level on its own", () => {
        const numbered = (lvl: number) => `lvl="${lvl}"><a:buAutoNum type="arabicPeriod"/></a:pPr>`
        const lines = getItems(textBox([0, 1, 1, 0, 1].map((lvl) => paragraph("a", numbered(lvl))).join("")))[0].lines!
        expect(lines.map((line) => line.text[0].value)).toEqual(["1.", "1.", "2.", "2.", "1."])
    })

    it("keeps the weight of the font", () => {
        const style = (font: string) => getItems(textBox(paragraph("a", "/>", `<a:latin typeface="${font}"/>`)))[0].lines![0].text[0].style
        expect(style("Montserrat Light")).toContain("font-family: Montserrat, Calibri;font-size: 24px;font-weight: 300;")
        expect(style("Montserrat ExtraBold")).toContain("font-weight: 800;")
        expect(style("Arial Black")).toContain("font-family: Arial Black, Calibri;")
        expect(style("Arial Narrow")).toContain("font-family: Arial Narrow, Calibri;")
    })

    it("reads new elements from their simple version", () => {
        const content = (requires: string) => `<mc:AlternateContent><mc:Choice Requires="${requires}">${textBox(paragraph("new", "/>"))}</mc:Choice><mc:Fallback>${textBox(paragraph("simple", "/>"))}</mc:Fallback></mc:AlternateContent>`
        expect(getItems(content("a14")).map((item) => item.lines![0].text[0].value)).toEqual(["simple"])
        expect(getItems(content("cx1"))).toEqual([])
    })

    it("reads the drawing of SmartArt", () => {
        const frame = `<p:graphicFrame><p:nvGraphicFramePr/><p:xfrm>${xfrm(952500, 952500, 9525000, 4762500)}</p:xfrm><a:graphic><a:graphicData uri="diagram"><dgm:relIds r:dm="rId5"/></a:graphicData></a:graphic></p:graphicFrame>`
        const drawing = `<dsp:drawing><dsp:spTree><dsp:nvGrpSpPr/><dsp:grpSpPr/><dsp:sp><dsp:nvSpPr/><dsp:spPr><a:xfrm>${xfrm(95250, 190500, 952500, 952500)}</a:xfrm></dsp:spPr><dsp:txBody><a:bodyPr/>${paragraph("Step", "/>")}</dsp:txBody></dsp:sp></dsp:spTree></dsp:drawing>`
        const items = getItems(frame, { "ppt/diagrams/drawing1.xml": drawing }, `<Relationship Id="rId5" Type="${REL}/diagramData" Target="../diagrams/data1.xml"/>`)
        expect(items).toHaveLength(1)
        expect(items[0].lines![0].text[0].value).toBe("Step")
        expect(items[0].style).toContain("left: 110px;top: 120px;width: 100px;height: 100px;")
    })

    it("tables use the built-in style of PowerPoint", () => {
        const cell = (text: string) => `<a:tc><a:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></a:txBody></a:tc>`
        const table = (styleId: string) => `<p:graphicFrame><p:nvGraphicFramePr/><p:xfrm>${xfrm(0, 0, 9525000, 952500)}</p:xfrm><a:graphic><a:graphicData><a:tbl><a:tblPr firstRow="1" bandRow="1"><a:tableStyleId>${styleId}</a:tableStyleId></a:tblPr><a:tblGrid><a:gridCol w="9525000"/></a:tblGrid><a:tr h="476250">${cell("Head")}</a:tr><a:tr h="476250">${cell("Row")}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
        const [head, row] = getItems(table("{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"))[0].table!.rows
        expect(head.cells[0].style).toContain("font-weight: bold;")
        expect(row.cells[0].style).toContain("font-weight: normal;")
        // without lines
        expect(getItems(table("{2D5ABB26-0587-4C30-8999-92F81FD0307C}"))[0].table).toMatchObject({ borderWidth: 0 })
    })
})
