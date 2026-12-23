import { describe, expect, it } from "vitest"
import type { MediaStyle } from "../../../types/Main"
import { isSameSettings, pickSettings, resolveSettings, settingsForNewPlace, withSettings } from "./placedMediaData"

// the same steps as in the app: keep the old settings, then change
function change(data: MediaStyle, changes: MediaStyle): MediaStyle {
    return { ...data, placedSettings: data.placedSettings || pickSettings(data), ...changes }
}

describe("settings of placed backgrounds", () => {
    it("doesn't store a copy until the file is changed", () => {
        expect(settingsForNewPlace(undefined)).toBeUndefined()
        expect(settingsForNewPlace({ volume: 0.5, tags: ["a"] })).toBeUndefined()
    })

    it("keeps old places as they were and gives new places the change", () => {
        let file: MediaStyle = { volume: 0.8, tags: ["a"] }
        const oldPlace = settingsForNewPlace(file)

        file = change(file, { volume: 0.2, speed: "0.5" })
        const newPlace = settingsForNewPlace(file)

        file = change(file, { speed: "2" })
        const newestPlace = settingsForNewPlace(file)

        expect(resolveSettings(file, oldPlace)).toEqual({ volume: 0.8 })
        expect(resolveSettings(file, newPlace)).toEqual({ volume: 0.2, speed: "0.5" })
        expect(resolveSettings(file, newestPlace)).toEqual({ volume: 0.2, speed: "2" })
    })

    it("keeps places of a file that had no settings at the default", () => {
        const file = change({}, { volume: 0 })
        expect(resolveSettings(file, undefined)).toEqual({})
        expect(settingsForNewPlace(file)).toEqual({ volume: 0 })
    })

    it("replaces only the settings", () => {
        expect(withSettings({ volume: 1, flipped: true, tags: ["a"], subtitle: "en" }, { volume: 0.3 })).toEqual({ volume: 0.3, tags: ["a"], subtitle: "en" })
        expect(withSettings({ volume: 1 }, undefined)).toEqual({ volume: 1 })
    })

    it("copies nested values", () => {
        const file: MediaStyle = { cropping: { top: 5 } }
        const copy = pickSettings(file)
        file.cropping!.top = 10
        expect(copy.cropping).toEqual({ top: 5 })
    })

    it("compares without looking at the key order", () => {
        expect(isSameSettings({ volume: 1, speed: "2" }, { speed: "2", volume: 1 })).toBe(true)
        expect(isSameSettings({}, undefined)).toBe(false)
        expect(isSameSettings(undefined, undefined)).toBe(true)
    })
})
