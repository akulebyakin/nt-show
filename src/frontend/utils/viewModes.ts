// The modes in the top bar. "Reflow" is the text view of the editor and "Bible" is the show page
// with the scripture tab open in the bin, so both are derived from the pages that already exist.

import { derived, get } from "svelte/store"
import type { DrawerTabIds } from "../../types/Tabs"
import { openDrawer } from "../components/edit/scripts/edit"
import { activeDrawerTab, activeEdit, activePage, activeShow, drawer, editMode } from "../stores"

export type ViewMode = "show" | "edit" | "reflow" | "scripture" | "stage"

const CLOSED_DRAWER_HEIGHT = 40

export const viewMode = derived([activePage, editMode, activeDrawerTab, drawer], ([$activePage, $editMode, $activeDrawerTab, $drawer]): ViewMode | null => {
    if ($activePage === "edit") return $editMode === "text_edit" ? "reflow" : "edit"
    if ($activePage === "stage") return "stage"
    if ($activePage !== "show") return null
    return $activeDrawerTab === "scripture" && $drawer.height > CLOSED_DRAWER_HEIGHT ? "scripture" : "show"
})

// the bin tab to go back to when leaving the Bible
let previousDrawerTab: DrawerTabIds = "media"

export function openViewMode(mode: ViewMode) {
    const current = get(viewMode)

    if (mode === "scripture") {
        if (current === "scripture") return
        if (get(activeDrawerTab) !== "scripture") previousDrawerTab = get(activeDrawerTab)
        openDrawer("scripture")
        return
    }

    if (mode === "show") {
        if (current === "scripture") activeDrawerTab.set(previousDrawerTab)
        activePage.set("show")
        return
    }

    if (mode === "stage") {
        activePage.set("stage")
        return
    }

    editMode.set(mode === "reflow" ? "text_edit" : "default")
    if (mode === "reflow" || !get(activeEdit).id) editActiveShow()
    activePage.set("edit")
}

/** points the editor at the song that is open, if it was left on something else */
function editActiveShow() {
    const show = get(activeShow)
    if (!show || (show.type || "show") !== "show") return

    const edit = get(activeEdit)
    if (!edit.id && edit.showId === show.id && typeof edit.slide === "number") return
    activeEdit.set({ slide: edit.showId === show.id ? edit.slide || 0 : 0, items: [], showId: show.id })
}
