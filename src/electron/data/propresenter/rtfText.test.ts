import { describe, expect, it } from "vitest"
import { buildRTF, getTextStyle } from "./proExport"
import { rtfToText } from "./rtfText"

const HEADER = "{\\rtf1\\ansi\\ansicpg1252\\cocoartf2639\n\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fnil\\fcharset0 Montserrat-Medium;\\f1\\fswiss\\fcharset204 Arial;}\n{\\colortbl;\\red255\\green255\\blue255;}\n{\\*\\expandedcolortbl;;}\n\\deftab1680\n\\pard\\pardeftab1680\\pardirnatural\\qc\\partightenfactor0\n\n"

describe("RTF text", () => {
    it("keeps the character after \\uN when \\uc0 says there is no fallback", () => {
        expect(rtfToText(HEADER + "\\f0\\fs200 \\cf2 \\uc0\\u1050 \\u1090 \\u1086 ? \\u1044 \\u1072 , \\u1085 \\u1077 \\u1090 }")).toBe("Кто? Да, нет")
    })

    it("skips one fallback character by default (\\uc1)", () => {
        expect(rtfToText("{\\rtf1\\ansi \\u1050 ?\\u1090 ?}")).toBe("Кт")
        expect(rtfToText("{\\rtf1\\ansi \\u1050\\'3f\\u1090\\'3f!}")).toBe("Кт!")
    })

    it("keeps empty lines, tabs and exact spaces", () => {
        expect(rtfToText(HEADER + "\\f0 \\cf2 Line one!\\\n\\\n\\cf3 Line  two\\tab end\\~x}")).toBe("Line one!\n\nLine  two\tend x")
    })

    it("does not turn header tables into text in an empty block", () => {
        expect(rtfToText(HEADER + "\\f0\\fs200 \\cf2 }")).toBe("")
    })

    it("ignores line breaks in the RTF source before a formatting change", () => {
        expect(rtfToText(HEADER + "\\f0 \\cf2 Hel\n\\f1\\b lo wor\n\\fs100 ld}")).toBe("Hello world")
    })

    it("decodes \\'xx bytes with the font's charset", () => {
        expect(rtfToText(HEADER + "\\f1 \\'cf\\'f0\\'e8\\'e2\\'e5\\'f2 \\f0 ok}")).toBe("Привет ok")
    })

    it("turns U+2028 into a new line and keeps list markers", () => {
        expect(rtfToText(HEADER + "\\f0 a\\uc0\\u8232 b\\\n{\\listtext\t\\uc0\\u8226 \t}c}")).toBe("a\nb\n\t•\tc")
    })

    it("reads back what the export writes", () => {
        const style = getTextStyle({ style: "font-size: 90px;font-family: Montserrat;", lines: [] } as any)
        const lines = ["Кто? Ты, Господь!", "", "  {скобки} \\ слэш\tтаб", "😀 emoji"]
        expect(rtfToText(buildRTF(lines, style))).toBe(lines.join("\n"))
    })
})
