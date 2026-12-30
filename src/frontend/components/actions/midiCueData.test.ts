import { describe, expect, it } from "vitest"
import { assignNote, defaultMidiCues, findCueItem, getCueType, getNumberedItems, getPlayedSlide, readMidiCues, type PlayedSlide, type SelectedItem } from "./midiCueData"

describe("getCueType", () => {
    it("reads the note", () => {
        expect(getCueType({ channel: 5, note: 18, value: 2 }, defaultMidiCues)).toBe("item")
        expect(getCueType({ channel: 5, note: 19, value: 2 }, defaultMidiCues)).toBe("slide")
        expect(getCueType({ channel: 5, note: 60, value: 2 }, defaultMidiCues)).toBe("other")
    })

    it("ignores other channels when a channel is chosen", () => {
        const settings = { ...defaultMidiCues, channel: 2 }
        expect(getCueType({ channel: 1, note: 19, value: 2 }, settings)).toBe("other")
        expect(getCueType({ channel: 2, note: 19, value: 2 }, settings)).toBe("slide")
    })
})

describe("assignNote", () => {
    it("sets one note", () => {
        expect(assignNote(defaultMidiCues, "slide", 20)).toMatchObject({ itemNote: 18, slideNote: 20 })
    })

    it("swaps the notes instead of using one note for both", () => {
        expect(assignNote(defaultMidiCues, "item", 19)).toMatchObject({ itemNote: 19, slideNote: 18 })
    })
})

const items = [{ id: "intro", type: "section" }, { id: "a" }, { id: "b" }, { id: "photo", type: "image" }, { id: "a" }]

const isSong = (item: { type?: string }) => !item.type
describe("getNumberedItems", () => {
    it("counts only songs from top to bottom", () => {
        expect(getNumberedItems(items, "songs", isSong).map((a) => a.index)).toEqual([1, 2, 4])
    })

    it("can count everything but headings, or everything", () => {
        expect(getNumberedItems(items, "items", isSong).map((a) => a.index)).toEqual([1, 2, 3, 4])
        expect(getNumberedItems(items, "all", isSong)[0].item.id).toBe("intro")
    })

    it("does not change the numbers of a player that is already set up", () => {
        expect(readMidiCues(undefined).count).toBe("songs")
        expect(readMidiCues({ enabled: true, countSections: false }).count).toBe("items")
        expect(readMidiCues({ enabled: true, countSections: true })).toEqual({ ...defaultMidiCues, enabled: true, count: "all" })
        expect(readMidiCues({ countSections: true, count: "songs" }).count).toBe("songs")
    })
})

describe("findCueItem", () => {
    const selected: SelectedItem = { projectId: "p", index: 2, id: "b", liveId: "a" }

    it("uses the selected item while the previous song is still on the screen", () => {
        expect(findCueItem(items, selected, "a", 1)).toBe(2)
        expect(findCueItem(items, selected, "b", 1)).toBe(2)
        expect(findCueItem(items, selected, "", -1)).toBe(2)
    })

    it("keeps the same song apart when it is in the playlist twice", () => {
        expect(findCueItem(items, { ...selected, index: 4, id: "a", liveId: "" }, "a", 1)).toBe(4)
    })

    it("finds the selected item after the playlist has been reordered", () => {
        expect(findCueItem([items[2], items[1]], selected, "", -1)).toBe(0)
    })

    it("follows the operator who puts another item on the screen", () => {
        expect(findCueItem(items, selected, "photo", 3)).toBe(3)
    })

    it("goes on with the song after something that is not in the playlist", () => {
        expect(findCueItem(items, selected, "announcement", -1)).toBe(2)
    })

    it("uses what is on the screen, or else what is open, before the first cue", () => {
        expect(findCueItem(items, null, "b", 1)).toBe(2)
        expect(findCueItem(items, null, "", 1)).toBe(1)
        expect(findCueItem(items, null, "", -1)).toBe(-1)
    })
})

describe("getPlayedSlide", () => {
    // intro 1, verse 2-3, chorus 4-5, 6-7, 8-9, tag 10
    const parts = ["intro", "verse", "chorus", "chorus", "chorus", "tag"].map((id, i) => ({ id, start: [0, 1, 3, 5, 7, 9][i], end: [0, 2, 4, 6, 8, 9][i] }))
    function play(numbers: number[], step = 4000) {
        let last: PlayedSlide | null = null
        return numbers.map((number, i) => (last = getPlayedSlide(parts, number, "song", last, i * step)).index + 1)
    }

    it("follows the plan", () => {
        const plan = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
        expect(play(plan)).toEqual(plan)
    })

    it("goes to the next planned repeat when the same numbers come again, and stays on the last one", () => {
        expect(play([4, 5, 4, 5, 4, 5, 4, 5, 10])).toEqual([4, 5, 6, 7, 8, 9, 8, 9, 10])
    })

    it("goes back to the start of a part that has no repeat in the plan", () => {
        expect(play([2, 3, 2, 3, 4])).toEqual([2, 3, 2, 3, 4])
        expect(play([10, 10])).toEqual([10, 10])
    })

    it("does not count a cue that comes twice at once", () => {
        expect(play([4, 4, 5, 5], 100)).toEqual([4, 4, 5, 5])
    })

    it("follows a jump in the player, and starts over in another song", () => {
        expect(play([4, 5, 4, 2, 4])).toEqual([4, 5, 6, 2, 4])
        const last = getPlayedSlide(parts, 4, "song", null, 0)
        expect(getPlayedSlide(parts, 4, "other", last, 4000).index).toBe(3)
    })

    it("uses a number outside of the parts as it is", () => {
        expect(getPlayedSlide(parts, 40, "song", null, 0).index).toBe(39)
    })
})
