import { describe, expect, it } from "vitest"
import { assignKeys, getConflicts, removeKeys, resetKeys, resolveKeys, type CustomBindings, type ShortcutHandler } from "./bindings"
import { eventToCombo, eventToCombos, formatCombo, isSafeWhileTyping, parseHint } from "./combos"

const press = (key: string, code = "", modifiers = "") => ({ key, code, ctrlKey: modifiers.includes("c"), metaKey: modifiers.includes("m"), altKey: modifiers.includes("a"), shiftKey: modifiers.includes("s") })

const action = (id: string, defaults: string[], handler: ShortcutHandler = "global", single = false) => ({ id, defaults, handlers: [handler], single })
const actions = [action("next", ["ArrowRight", "Space"], "preview"), action("save", ["Mod+S"]), action("rename", ["F2"]), action("clear", ["F2"], "preview"), action("redo", ["Mod+Y", "Mod+Shift+Z"]), action("undo", ["Mod+Z"]), action("macro:1", [], "global", true)]

describe("key combinations", () => {
    it("are the same in every keyboard language", () => {
        expect(eventToCombo(press("s", "KeyS", "c"), null)).toBe("Mod+S")
        expect(eventToCombo(press("ы", "KeyS", "c"), null)).toBe("Mod+S")
        expect(eventToCombo(press("s", "KeyS", "m"), null)).toBe("Mod+S")
        expect(eventToCombo(press("ß", "KeyS", "a"), null)).toBe("Alt+S")
    })

    it("follow the letters of the layout", () => {
        const azerty = new Map([["KeyQ", "a"]])
        expect(eventToCombo(press("a", "KeyQ", "c"), azerty)).toBe("Mod+A")
    })

    it("read symbols and digits typed with Shift", () => {
        expect(eventToCombos(press("?", "Slash", "cs"), null)).toEqual(["Mod+Shift+/", "Mod+?"])
        expect(eventToCombos(press("!", "Digit1", "s"), null)).toEqual(["Shift+1", "!"])
        expect(eventToCombos(press(" ", "Space"), null)).toEqual(["Space"])
    })

    it("wait for a key while modifiers are held", () => {
        expect(eventToCombo(press("Control", "ControlLeft", "c"), null)).toBe("")
    })

    it("are shown for the platform", () => {
        expect(formatCombo("Mod+Alt+ArrowLeft")).toBe("Ctrl + Alt + ←")
        expect(formatCombo("Mod+Alt+I", true)).toBe("Cmd + Option + I")
        expect(formatCombo("Mod++")).toBe("Ctrl + +")
        expect(formatCombo("+")).toBe("+")
    })

    it("are read from tooltips", () => {
        expect(parseHint("Ctrl+Arrow Left")).toBe("Mod+ArrowLeft")
        expect(parseHint("esc")).toBe("Escape")
    })

    it("don't get in the way of typing", () => {
        expect(["Mod+S", "F5", "Shift+F5"].every(isSafeWhileTyping)).toBe(true)
        expect(["S", "Shift+S", "Alt+S", "Space", "F"].some(isSafeWhileTyping)).toBe(false)
    })
})

describe("bindings", () => {
    it("leave the default keys alone when nothing is changed", () => {
        expect(resolveKeys(["Mod+S"], actions, {})).toMatchObject({ owner: null, blocked: [] })
    })

    it("run the action on its new keys and not on the old ones", () => {
        const custom = assignKeys("save", "Mod+J", actions, {}, "Mod+S")
        expect(custom).toEqual({ save: ["Mod+J"] })
        expect(resolveKeys(["Mod+J"], actions, custom).owner?.id).toBe("save")
        expect(resolveKeys(["Mod+S"], actions, custom)).toMatchObject({ owner: null, blocked: ["global"] })
        // the app ignores Shift for this one
        expect(resolveKeys(["Mod+Shift+S"], actions, custom).blocked).toEqual(["global"])
    })

    it("keep the default keys that were not removed", () => {
        const custom = assignKeys("next", "N", actions, {})
        expect(custom.next).toEqual(["ArrowRight", "Space", "N"])
        expect(resolveKeys(["Space"], actions, custom)).toMatchObject({ owner: null, blocked: [] })
    })

    it("only block one of two actions with the same keys", () => {
        const custom = removeKeys("rename", "F2", actions, {})
        expect(resolveKeys(["F2"], actions, custom).blocked).toEqual(["global"])
    })

    it("don't mix up keys that differ by Shift", () => {
        const custom = removeKeys("undo", "Mod+Z", actions, {})
        expect(resolveKeys(["Mod+Shift+Z"], actions, custom).blocked).toEqual([])
    })

    it("move the keys from the action that had them", () => {
        expect(getConflicts("macro:1", "Space", actions, {}).map((a) => a.id)).toEqual(["next"])
        const custom = assignKeys("macro:1", "Space", actions, {})
        expect(custom).toEqual({ next: ["ArrowRight"], "macro:1": ["Space"] })
        expect(resolveKeys(["Space"], actions, custom)).toMatchObject({ owner: { id: "macro:1" }, blocked: ["preview"] })
    })

    it("don't treat shared default keys as a conflict", () => {
        expect(getConflicts("rename", "F2", actions, {})).toEqual([])
        expect(getConflicts("save", "F2", actions, {}).length).toBe(2)
    })

    it("have one combination per macro", () => {
        const custom = assignKeys("macro:1", "B", actions, { "macro:1": ["A"] })
        expect(custom).toEqual({ "macro:1": ["B"] })
        expect(removeKeys("macro:1", "B", actions, custom)).toEqual({})
    })

    it("go back to default, also when the keys were given away", () => {
        const custom: CustomBindings = assignKeys("macro:1", "Mod+S", actions, {})
        expect(custom.save).toEqual([])
        expect(resetKeys("save", actions, custom)).toEqual({})
    })
})
