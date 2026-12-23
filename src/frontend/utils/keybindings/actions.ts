/// // THE ACTIONS THAT CAN HAVE THEIR OWN KEYS /////

import { get } from "svelte/store"
import type { TopViews } from "../../../types/Tabs"
import { runAction } from "../../components/actions/actions"
import { selectProjectShow } from "../../components/helpers/showActions"
import { clearTimers } from "../../components/output/clear"
import { activePage, activePopup, activeProject, actions, drawer, os, outLocked, quickSearchActive, refreshEditSlide, special } from "../../stores"
import { binTabs, openBinTab, type BinTab } from "../binTabs"
import { triggerFunction } from "../common"
import { getAccess } from "../profile"
import { altKeys, ctrlKeys, keys, previewCtrlShortcuts, previewShortcuts, shiftCtrlKeys, togglePlayingMedia } from "../shortcuts"
import { openViewMode, type ViewMode } from "../viewModes"
import type { CustomBindings, ShortcutAction } from "./bindings"

// the default handlers read the pressed key from the event
const keyEvent = (key: string, options = {}): any => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, custom: true, preview: true, preventDefault: () => null, ...options })
const preview = (key: string) => () => void previewShortcuts[key](keyEvent(key))

const openPage = (page: TopViews) => () => activePage.set(page)
const openMode = (mode: ViewMode) => () => openViewMode(mode)

function openDrawerTab(tab: BinTab) {
    if (getAccess(tab.drawerTab).global === "none") return
    openBinTab(tab)
    if (get(drawer).height < 300) drawer.set({ height: get(drawer).stored || 300, stored: null })
}

function selectProjectItem(direction: "next" | "previous") {
    if (get(activeProject) !== null) selectProjectShow(direction)
}

function editHistory(action: () => void) {
    action()
    if (get(activePage) === "edit") refreshEditSlide.set(true)
}

// text formatting is done by the text box itself
export const formatEvents = new WeakSet<Event>()
function formatText(key: string) {
    const e = new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true })
    formatEvents.add(e)
    document.activeElement?.dispatchEvent(e)
}

type ActionData = Omit<ShortcutAction, "category" | "handlers"> & { handlers?: ShortcutAction["handlers"] }
const createCategory = (category: string, handlers: ShortcutAction["handlers"], list: ActionData[]): ShortcutAction[] => list.map((a) => ({ handlers, ...a, category }))

export const shortcutActions: ShortcutAction[] = [
    ...createCategory(
        "nt.keys_show",
        ["preview"],
        [
            { id: "next_slide", label: "preview._next_slide", defaults: ["ArrowRight", "Space", "PageDown", "F5"], repeat: true, run: preview("ArrowRight") },
            { id: "previous_slide", label: "preview._previous_slide", defaults: ["ArrowLeft", "PageUp"], repeat: true, run: preview("ArrowLeft") },
            { id: "first_slide", label: "nt.keys_first_slide", defaults: ["Home"], run: preview("Home") },
            { id: "last_slide", label: "nt.keys_last_slide", defaults: ["End"], run: preview("End") },
            { id: "next_item", label: "nt.keys_next_item", defaults: ["ArrowDown"], handlers: ["project"], repeat: true, run: () => selectProjectItem("next") },
            { id: "previous_item", label: "nt.keys_previous_item", defaults: ["ArrowUp"], handlers: ["project"], repeat: true, run: () => selectProjectItem("previous") },
            { id: "play_media", label: "nt.keys_play_media", defaults: [], run: () => void togglePlayingMedia(null, false, true) },
            { id: "clear_all", label: "clear.all", defaults: ["Escape", "."], typing: true, run: preview("Escape") },
            { id: "clear_background", label: "clear.background", defaults: ["F1"], typing: true, run: preview("F1") },
            { id: "clear_slide", label: "clear.slide", defaults: ["F2"], typing: true, run: preview("F2") },
            { id: "clear_overlays", label: "clear.overlays", defaults: ["F3"], typing: true, run: preview("F3") },
            { id: "clear_audio", label: "clear.audio", defaults: ["F4"], typing: true, run: preview("F4") },
            { id: "clear_next_timer", label: "clear.nextTimer", defaults: [], typing: true, run: () => (get(outLocked) ? null : clearTimers()) },
            { id: "lock_output", label: "preview._lock", defaults: ["Mod+L"], typing: true, run: () => previewCtrlShortcuts.l() },
            { id: "update_output", label: "preview._update", defaults: ["Mod+R"], typing: true, run: () => previewCtrlShortcuts.r() },
            { id: "toggle_outputs", label: "actions.toggle_output_windows", defaults: ["Mod+O"], handlers: ["global"], typing: true, run: () => ctrlKeys.o() },
            { id: "mute", label: "actions.mute", defaults: ["Mod+M"], handlers: ["global"], typing: true, run: () => ctrlKeys.m() }
        ]
    ),
    ...createCategory(
        "nt.keys_pages",
        ["global"],
        [
            { id: "page_show", label: "nt.show", defaults: ["1"], run: openMode("show") },
            { id: "page_edit", label: "nt.edit", defaults: ["2"], run: openMode("edit") },
            { id: "page_stage", label: "nt.stage", defaults: ["3"], run: openMode("stage") },
            { id: "page_draw", label: "menu.draw", defaults: ["4"], run: openPage("draw") },
            { id: "page_settings", label: "menu.settings", defaults: ["5"], run: openPage("settings") },
            { id: "page_text", label: "nt.reflow", defaults: ["Mod+Shift+T"], typing: true, run: () => shiftCtrlKeys.t() },
            { id: "page_scripture", label: "nt.scripture", defaults: [], run: openMode("scripture") }
        ]
    ),
    ...createCategory("nt.keys_drawer", ["global"], [{ id: "toggle_drawer", label: "nt.keys_toggle_drawer", defaults: ["Mod+D"], handlers: ["drawer"], run: () => triggerFunction("drawer_toggle") }, { id: "drawer_search", label: "main.search", defaults: ["Mod+F"], handlers: ["drawer"], typing: true, run: () => triggerFunction("drawer_search") }, ...binTabs.map((tab, i) => ({ id: "drawer_" + tab.id, label: tab.label, defaults: [`Mod+${i + 1}`], run: () => openDrawerTab(tab) }))]),
    ...createCategory(
        "nt.keys_edit",
        ["global"],
        [
            { id: "undo", label: "actions.undo", defaults: ["Mod+Z"], repeat: true, run: () => editHistory(ctrlKeys.z) },
            { id: "redo", label: "actions.redo", defaults: ["Mod+Y", "Mod+Shift+Z"], repeat: true, run: () => editHistory(ctrlKeys.y) },
            { id: "copy", label: "actions.copy", defaults: ["Mod+C"], run: () => ctrlKeys.c() },
            { id: "cut", label: "actions.cut", defaults: ["Mod+X"], run: () => ctrlKeys.x() },
            { id: "paste", label: "actions.paste", defaults: ["Mod+V"], run: () => ctrlKeys.v() },
            { id: "duplicate", label: "actions.duplicate", defaults: ["Mod+D"], run: () => ctrlKeys.d() },
            { id: "select_all", label: "actions.selectAll", defaults: ["Mod+A"], run: () => ctrlKeys.a() },
            { id: "rename", label: "actions.rename", defaults: ["F2"], run: () => keys.F2() },
            { id: "find_replace", label: "actions.find_replace", defaults: ["Mod+F"], typing: true, run: () => ctrlKeys.f() },
            { id: "cut_in_half", label: "actions.cut_in_half", defaults: ["Alt+Enter"], run: () => altKeys.Enter() },
            { id: "next_timer", label: "popup.next_timer", defaults: ["Mod+Shift+D"], run: () => shiftCtrlKeys.d() },
            { id: "bold", label: "edit._title_bold", defaults: ["Mod+B"], handlers: ["format"], typing: true, run: () => formatText("b") },
            { id: "italic", label: "edit._title_italic", defaults: ["Mod+I"], handlers: ["format"], typing: true, run: () => formatText("i") },
            { id: "underline", label: "edit._title_underline", defaults: ["Mod+U"], handlers: ["format"], typing: true, run: () => formatText("u") }
        ]
    ),
    ...createCategory(
        "nt.keys_program",
        ["global"],
        [
            { id: "save", label: "actions.save", defaults: ["Mod+S"], typing: true, run: () => ctrlKeys.s() },
            { id: "quick_search", label: "main.quick_search", defaults: ["Mod+K", "Mod+G", "F8"], handlers: ["global", "quicksearch"], typing: true, run: () => quickSearchActive.set(!get(quickSearchActive)) },
            { id: "create_new", label: "nt.keys_create", defaults: ["Mod+N"], typing: true, run: () => ctrlKeys.n() },
            { id: "new_show", label: "new.show", defaults: ["Mod+Shift+N"], typing: true, run: () => shiftCtrlKeys.n() },
            { id: "import", label: "actions.import", defaults: ["Mod+I"], typing: true, run: () => ctrlKeys.i(keyEvent("i")) },
            { id: "import_clipboard", label: "nt.keys_import_clipboard", defaults: ["Mod+Alt+I"], typing: true, run: () => ctrlKeys.i(keyEvent("i", { altKey: true })) },
            { id: "export", label: "actions.export", defaults: ["Mod+E"], typing: true, run: () => ctrlKeys.e() },
            { id: "history", label: "popup.history", defaults: ["Mod+H"], typing: true, run: () => activePopup.set("history") },
            { id: "toggle_panels", label: "nt.keys_toggle_panels", defaults: ["Mod+T"], run: () => ctrlKeys.t() },
            { id: "focus_mode", label: "actions.focus_mode", defaults: ["Mod+Shift+F"], run: () => shiftCtrlKeys.f() },
            { id: "slides_view", label: "show.change_view", defaults: ["Mod+Shift+V"], run: () => shiftCtrlKeys.v() },
            { id: "fullscreen", label: "actions.fullscreen", defaults: ["F11"], typing: true, run: () => keys.F11() },
            { id: "shortcuts", label: "popup.shortcuts", defaults: ["Mod+?"], run: () => activePopup.set("shortcuts") }
        ]
    )
]

/// // MACROS /////
// a macro keeps its keys in "keypressActivate", where the macro window sets a single letter

const MACRO = "macro:"

export function getMacroActions(macros: { [id: string]: any }): ShortcutAction[] {
    return Object.entries(macros)
        .filter(([, macro]) => macro?.name)
        .sort(([, a], [, b]) => a.name.localeCompare(b.name))
        .map(([id, macro]) => ({ id: MACRO + id, label: "", name: macro.name, category: "nt.macros", defaults: [], handlers: [], single: true, run: () => void runAction(macro, { source: "keypress" }) }))
}

export function getAllActions(macros: { [id: string]: any }, platform: string) {
    // F11 does not mean fullscreen on macOS
    const list = platform === "darwin" ? shortcutActions.filter((a) => a.id !== "fullscreen") : shortcutActions
    return [...list, ...getMacroActions(macros)]
}

export function getAllBindings(saved: CustomBindings | undefined, macros: { [id: string]: any }): CustomBindings {
    const custom: CustomBindings = { ...(saved || {}) }
    Object.entries(macros).forEach(([id, macro]) => {
        const key = macro?.keypressActivate
        // can become [object Object] in some rare cases
        if (typeof key === "string" && key) custom[MACRO + id] = [key.length === 1 ? key.toUpperCase() : key]
    })
    return custom
}

export function saveBindings(bindings: CustomBindings) {
    const own = Object.fromEntries(Object.entries(bindings).filter(([id]) => !id.startsWith(MACRO)))
    special.update((a) => {
        if (Object.keys(own).length) a.keybindings = own
        else delete a.keybindings
        return a
    })

    const previous = getAllBindings({}, get(actions))
    const changed = Object.keys(get(actions)).filter((id) => (bindings[MACRO + id]?.[0] || "") !== (previous[MACRO + id]?.[0] || ""))
    if (!changed.length) return
    actions.update((a) => {
        changed.forEach((id) => (a[id].keypressActivate = bindings[MACRO + id]?.[0] || ""))
        return a
    })
}

export function getShortcutState() {
    return { actions: getAllActions(get(actions), get(os).platform), custom: getAllBindings(get(special).keybindings, get(actions)) }
}
