import { describe, expect, it } from "vitest"
import { insertTimerSlides, isEmptySlide, putTimersOnSlide } from "./timerDrop"

const text = (value: string, style = "top:88px;left:50px;height:904px;width:1820px;"): any => ({ type: "text", style, lines: [{ align: "", text: [{ value, style: "" }] }] })
const slide = (group: string | null, items: any[], children?: string[]): any => ({ group, color: null, settings: {}, notes: "", items, ...(children ? { children } : {}) })
const counter = { id: "t1", name: "Break", type: "counter", start: 300, end: 0 }
const clock = { id: "t2", name: "Start", type: "clock" }

// slide 1 with the children 2 and 3, then slide 4
const getShow = () => ({ slides: { a: slide("Verse", [text("one")], ["b", "c"]), b: slide(null, []), c: slide(null, [text("three")]), d: slide("End", [text("")]) } as any, layout: [{ id: "a" }, { id: "d" }] as any[] })
const ref: any[] = [
    { type: "parent", id: "a", index: 0 },
    { type: "child", id: "b", index: 0, parent: { id: "a", index: 0 } },
    { type: "child", id: "c", index: 1, parent: { id: "a", index: 0 } },
    { type: "parent", id: "d", index: 1 }
]

describe("drop a timer on a slide", () => {
    it("a slide with an empty text box is empty", () => {
        expect(isEmptySlide(slide("", []))).toBe(true)
        expect(isEmptySlide(slide("", [text(" ")]))).toBe(true)
        expect(isEmptySlide(slide("", [text("a")]))).toBe(false)
        expect(isEmptySlide(slide("", [{ type: "media", style: "", src: "a.jpg" }]))).toBe(false)
    })

    it("an empty slide in a group gets the timer and starts it, no slide is added", () => {
        const show = getShow()
        expect(putTimersOnSlide(show, ref[1], [counter])).toEqual([])
        expect(show.slides.b.items).toMatchObject([{ type: "timer", timer: { id: "t1" } }])
        expect(show.layout[0].children.b.actions.slideActions[0].triggers).toEqual(["start_slide_timers"])
        expect(Object.keys(show.slides)).toHaveLength(4)
    })

    it("the timer area keeps its place and look", () => {
        const show = getShow()
        show.slides.d.items.push({ type: "timer", style: "top:1px;color:red;", timerId: "old", autoFontSize: 200, timer: { id: "old", type: "clock", viewType: "circle" } })
        expect(putTimersOnSlide(show, ref[3], [counter, clock])).toEqual([clock])
        expect(show.slides.d.items[1]).toEqual({ type: "timer", style: "top:1px;color:red;", timer: { ...counter, viewType: "circle" } })

        // the start action is only added once
        putTimersOnSlide(show, ref[3], [counter])
        expect(show.layout[1].actions.slideActions).toHaveLength(1)
    })

    it("next to text the timer is small and takes a free place", () => {
        const show = getShow()
        show.slides.c.items = [text("three", "top:0px;left:0px;height:500px;width:1920px;")]
        putTimersOnSlide(show, ref[2], [clock])
        expect(show.slides.c.items[1].style).toBe("top:860px;left:1320px;height:180px;width:560px;")
        expect(show.layout[0].children).toBeUndefined()
    })
})

describe("new timer slides", () => {
    it("stay in the middle of a group", () => {
        const show = getShow()
        insertTimerSlides(show, ref, 2, [counter, clock])
        const [b, first, second, c] = show.slides.a.children
        expect([b, c]).toEqual(["b", "c"])
        expect([show.slides[first].items[0].timer.id, show.slides[second].items[0].timer.id]).toEqual(["t1", "t2"])
        expect(show.layout[0].children[first].actions).toBeDefined()
        expect(show.layout).toHaveLength(2)
    })

    it("are a group of their own between groups and at the end", () => {
        const show = getShow()
        insertTimerSlides(show, ref, 3, [clock])
        insertTimerSlides(show, [], 0, [counter])
        expect(show.layout.map(({ id }) => show.slides[id].group)).toEqual(["Verse", "Start", "End", "Break"])
    })
})
