import { describe, expect, it } from "vitest"
import { getLightSettings, getSceneMessages, parseAddress, readScenes, toLevel } from "./lightData"

const scenes = [
    { id: "a", name: "Worship", address: "/live/Main/cue/Worship/activate" },
    { id: "b", name: "Sermon", address: "/live/Main/cue/Sermon" },
    { id: "c", name: "Fog", address: "/fixture/Fog/overrides/fogAmount 0.5" }
]
const settings = getLightSettings({ host: "10.0.0.2", scenes })

describe("Lightkey addresses", () => {
    it("never toggles, whatever was copied", () => {
        for (const end of ["", "/", "/activate", "/deactivate", "/toggle"]) {
            expect(parseAddress(`/live/Main/cue/Warm_white${end}`)).toMatchObject({
                on: { address: "/live/Main/cue/Warm_white/activate" },
                off: { address: "/live/Main/cue/Warm_white/deactivate" },
                name: "Warm white"
            })
        }
    })

    it("knows frames, presets and sequences", () => {
        expect(parseAddress("/live/Main/frame/Left/cue/Red/activate")?.off?.address).toBe("/live/Main/frame/Left/cue/Red/deactivate")
        expect(parseAddress("/palette/Movers/Colors/Indigo")).toMatchObject({
            on: { address: "/palette/Movers/Colors/Indigo/activate" },
            name: "Indigo"
        })
        expect(parseAddress("/palette/Circle/start")?.off?.address).toBe("/palette/Circle/stop")
    })

    it("sends other commands as they are", () => {
        expect(parseAddress("/beat/tempo 120")).toMatchObject({
            on: { address: "/beat/tempo", args: [120] },
            off: null
        })
        expect(parseAddress("/live/nextCue")?.on).toEqual({
            address: "/live/nextCue"
        })
        expect(parseAddress("hello")).toBe(null)
        expect(parseAddress("")).toBe(null)
    })

    it("reads names and addresses, one per line", () => {
        expect(readScenes("Тёплый свет\n\n/live/Main/cue/Red/activate\n/", "Зал 1")).toEqual([
            { name: "Тёплый свет", address: "/live/Зал_1/cue/Тёплый_свет" },
            { name: "Red", address: "/live/Main/cue/Red/activate" }
        ])
        expect(readScenes("What? [2]")[0].address).toBe("/live/*/cue/What?_?2?")
    })
})

describe("scenes", () => {
    it("turns the previous scene off after the new one is on", () => {
        const result = getSceneMessages(scenes[1], true, settings, ["a"])
        expect(result.messages.map((a) => a.address)).toEqual(["/live/Main/cue/Sermon/activate", "/live/Main/cue/Worship/deactivate"])
        expect(result.active).toEqual(["b"])
    })

    it("keeps the others when many are allowed", () => {
        const result = getSceneMessages(scenes[1], true, { ...settings, oneAtATime: false }, ["a"])
        expect(result.messages).toHaveLength(1)
        expect(result.active).toEqual(["a", "b"])
    })

    it("does not turn off a scene with the same address", () => {
        const same = { id: "d", name: "Copy", address: scenes[0].address }
        expect(getSceneMessages(same, true, { ...settings, scenes: [...scenes, same] }, ["a"]).messages).toHaveLength(1)
    })

    it("adds the fade time only when it is set", () => {
        expect(getSceneMessages(scenes[0], true, settings, []).messages[0].args).toBeUndefined()
        expect(getSceneMessages(scenes[0], false, { ...settings, fade: 0 }, ["a"])).toEqual({
            messages: [{ address: "/live/Main/cue/Worship/deactivate", args: [0] }],
            active: []
        })
    })

    it("a single command does not replace the scene", () => {
        expect(getSceneMessages(scenes[2], true, settings, ["a"])).toEqual({
            messages: [{ address: "/fixture/Fog/overrides/fogAmount", args: [0.5] }],
            active: ["a"]
        })
    })

    it("survives wrong saved values", () => {
        expect(getLightSettings(undefined)).toEqual({
            host: "",
            port: 21600,
            fade: null,
            oneAtATime: true,
            scenes: [],
            moments: {}
        })
        expect(getLightSettings({ fade: "x", port: "abc" })).toMatchObject({
            fade: null,
            port: 21600
        })
        expect([toLevel(undefined), toLevel(2), toLevel("0.5"), toLevel("x"), toLevel(0)]).toEqual([1, 1, 0.5, 1, 0])
    })
})
