import { describe, expect, it, vi } from "vitest"

vi.mock("../../../audio/audioPlayer", () => ({ AudioPlayer: {} }))
vi.mock("../../../audio/musicControl", () => ({ pickMusicKey: () => "" }))
vi.mock("../../../stores", async () => {
    const { writable } = await import("svelte/store")
    return { activePlaylist: writable(null), playingAudio: writable({}) }
})

import { DEFAULT_PANEL_HEIGHT, getOpenTab, getQuickTabs, limitPanelHeight, MAX_PANEL_HEIGHT, MIN_PANEL_HEIGHT } from "./quickPanel"

describe("quick panel", () => {
    it("opens the chosen tab, or the first one when it is not available", () => {
        expect(getOpenTab(getQuickTabs({}), "music")).toBe("music")
        expect(getOpenTab(getQuickTabs({}), undefined)).toBe("stage_message")
        expect(getOpenTab(getQuickTabs({ tools: true }), "tools")).toBe("stage_message")
        expect(getOpenTab(getQuickTabs({ stage_message: true, lights: true }), "lights")).toBe("macros")
    })

    it("keeps the height in the column and snaps to the default", () => {
        expect(limitPanelHeight(undefined)).toBe(DEFAULT_PANEL_HEIGHT)
        expect(limitPanelHeight(NaN)).toBe(DEFAULT_PANEL_HEIGHT)
        expect(limitPanelHeight(0.35)).toBe(DEFAULT_PANEL_HEIGHT)
        expect(limitPanelHeight(0.45)).toBe(0.45)
        expect(limitPanelHeight(0)).toBe(MIN_PANEL_HEIGHT)
        expect(limitPanelHeight(2)).toBe(MAX_PANEL_HEIGHT)
    })
})
