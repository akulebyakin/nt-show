import { describe, expect, it } from "vitest"
import { isHiddenBinTab, isHiddenEditSection, isHiddenPage, isHiddenSetting, simplifyMenu } from "./simpleModeParts"

describe("simple mode", () => {
    it("keeps what a presentation needs", () => {
        for (const page of ["show", "edit", "outputs", "settings"]) expect(isHiddenPage(page)).toBe(false)
        for (const section of ["default", "align", "list", "position"]) expect(isHiddenEditSection(section)).toBe(false)
        expect(isHiddenBinTab("media")).toBe(false)
    })

    it("always shows the settings with the switch back to the full mode", () => {
        expect(isHiddenSetting("general")).toBe(false)
        expect(isHiddenSetting("connection")).toBe(true)
    })

    it("removes advanced items from menus", () => {
        expect(simplifyMenu(["GROUP_edit", "quick_actions", "slideGroups", "format", "SEPARATOR", "duplicate"])).toEqual(["GROUP_edit", "format", "SEPARATOR", "duplicate"])
    })

    it("leaves no separators without neighbours", () => {
        expect(simplifyMenu(["GROUP_open", "tag_set", "SEPARATOR", "media_tag_set", "SEPARATOR", "system_open"])).toEqual(["GROUP_open", "SEPARATOR", "system_open"])
        expect(simplifyMenu(["tag_filter", "SEPARATOR", "delete", "SEPARATOR", "archive"])).toEqual(["delete"])
        expect(simplifyMenu(["enabledTabs"])).toEqual([])
    })
})
