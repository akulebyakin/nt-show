import { describe, expect, it } from "vitest"
import { getServicePartIcon, isServicePart } from "./servicePart"

const section = (id: string) => ({ id, type: "section" as const })

describe("isServicePart", () => {
    const items = [section("choir"), section("worship"), { id: "song" }, section("sermon")]

    it("is a section with nothing under it", () => {
        expect(items.map((_, i) => isServicePart(items, i))).toEqual([true, false, false, true])
    })

    it("becomes a heading when something is added under it", () => {
        expect(isServicePart([...items, { id: "/video.mp4", type: "video" }], 3)).toBe(false)
    })
})

describe("getServicePartIcon", () => {
    it.each([
        ["Объявления", "campaign"],
        ["Детский хор", "group"],
        ["Театр теней", "party"],
        ["Проповедь", "book"],
        ["Песня гостей", "song"],
        ["Рождественская программа", "star"],
        ["Вечеря Господня", "cup"],
        ["Dečiji hor", "group"],
        ["Kids program", "face"]
    ])("%s", (name, icon) => expect(getServicePartIcon(name)).toBe(icon))

    it("does not mistake other words", () => {
        expect(getServicePartIcon("Хорошие новости")).toBe("event")
        expect(getServicePartIcon("Вечернее собрание")).toBe("event")
        expect(getServicePartIcon("Особый случай")).toBe("event")
        expect(getServicePartIcon(undefined)).toBe("event")
    })
})
