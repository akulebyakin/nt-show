import { describe, expect, it } from "vitest"
import { actionData } from "./actionData"
import { actionGroups, actionPresets, getActionGroupId, groupActions, groupMacros, searchActions } from "./actionGroups"
import { READY_MODES } from "../outputs/screenModeData"

const translate = (key: string) => key
const all = Object.entries(actionData).map(([id, a]) => ({ id, name: a.name, icon: a.icon }))

describe("groups of functions", () => {
    it("has a place for every function, once", () => {
        const placed = actionGroups.filter((a) => a.id !== "popular").flatMap((a) => a.actions)
        const keys = [...Object.keys(actionData), ...actionPresets.map((a) => a.key)]
        expect([...placed].sort()).toEqual([...keys].sort())
    })

    it("repeats only existing functions in the popular ones", () => {
        const placed = actionGroups.filter((a) => a.id !== "popular").flatMap((a) => a.actions)
        actionGroups.find((a) => a.id === "popular")!.actions.forEach((id) => expect(placed).toContain(id))
    })

    it("has stage modes that exist", () => {
        actionPresets.forEach((a) => expect(READY_MODES[a.value.stageLayoutId]?.name).toBe(a.name))
    })

    it("shows nothing that is not available", () => {
        const groups = groupActions([all.find((a) => a.id === "start_music")!], translate)
        expect(groups.map((a) => a.id)).toEqual(["popular", "audio"])
    })

    it("keeps a function that has no group", () => {
        const groups = groupActions([{ id: "brand_new", name: "New", icon: "x" }], translate)
        expect(groups).toHaveLength(1)
        expect(groups[0].id).toBe("other")
    })

    it("offers the stage modes as separate choices with their value", () => {
        const stage = groupActions(all, translate).find((a) => a.id === "stage")!
        expect(stage.items[0]).toMatchObject({ id: "change_stage_output_layout", presetValue: { stageLayoutId: "nt_current_next" } })
        expect(stage.items[1]).toMatchObject({ id: "change_stage_output_layout", presetValue: { stageLayoutId: "nt_mirror" } })
    })

    it("finds by name first, then by group, without repeating", () => {
        const found = searchActions(groupActions(all, translate), (text) => text.includes("light"))
        expect(new Set(found.map((a) => a.key)).size).toBe(found.length)
        expect(found.map((a) => a.id)).toContain("light_scene")
    })
})

describe("list of macros", () => {
    const macros = [
        { id: "a", triggers: ["start_music"] },
        { id: "b", triggers: ["change_stage_output_layout:x1"] },
        { id: "c", triggers: ["start_music", "light_scene:1"] },
        { id: "d", triggers: ["start_music"], tags: ["t1"] },
        { id: "e", triggers: [], tags: ["deleted"] },
        { id: "f", triggers: ["wait:1", "fade_volume:2"] }
    ]

    it("uses tags, then what the macro controls", () => {
        const sections = groupMacros(macros, { t1: { name: "Sunday" } }, translate)
        expect(sections.map((a) => [a.name, a.macros.map((m) => m.id).join("")])).toEqual([
            ["Sunday", "d"],
            ["nt.actions_several", "c"],
            ["nt.actions_stage", "b"],
            ["nt.actions_audio", "af"],
            ["nt.actions_other", "e"]
        ])
    })

    it("knows the group of a function", () => {
        expect(getActionGroupId("mute")).toBe("audio")
        expect(getActionGroupId("missing")).toBe("other")
    })
})
