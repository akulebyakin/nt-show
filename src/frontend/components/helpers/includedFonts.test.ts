import { existsSync, readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"

const fonts = join(__dirname, "../../../../public/fonts")

describe("included Montserrat", () => {
    const css = readFileSync(join(fonts, "montserrat.css"), "utf8")

    it("has every font file and the license", () => {
        const files = [...css.matchAll(/url\("\.\/(.+?)"\)/g)].map((a) => a[1])
        expect(files.length).toBe(8)
        files.forEach((file) => expect(existsSync(join(fonts, file)), file).toBe(true))
        expect(existsSync(join(fonts, "Montserrat-OFL.txt"))).toBe(true)
    })
})
