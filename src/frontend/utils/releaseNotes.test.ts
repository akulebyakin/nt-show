import { describe, expect, it } from "vitest"
import { releaseNotesToHtml } from "./releaseNotes"

describe("releaseNotesToHtml", () => {
    it("formats headings, lists and bold text", () => {
        expect(releaseNotesToHtml("## New\r\n\r\n- **Update.** Built-in `app`\n- Two\n\nEnd")).toBe("<h4>New</h4><ul><li><b>Update.</b> Built-in <code>app</code></li><li>Two</li></ul><p>End</p>")
    })

    it("leaves out pictures and never lets HTML through", () => {
        expect(releaseNotesToHtml('![a](https://example.com/a.png)\n<img src="x" onerror="alert(1)">\n[site](javascript:x) 1 < 2')).toBe("<p>site 1 &lt; 2</p>")
    })
})
