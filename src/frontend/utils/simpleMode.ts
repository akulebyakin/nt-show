// NT Show: the simple mode for people who come from PowerPoint. It only hides things, nothing is changed or removed,
// so the full mode has everything as it was. New computers start with it, the switch is in Settings > General.

import { derived, get } from "svelte/store"
import { OutputHelper } from "../components/helpers/OutputHelper"
import { isOutCleared, toggleOutputs } from "../components/helpers/output"
import { activeDrawerTab, activePage, drawerTabsData, editMode, outputDisplay, special } from "../stores"
import { binTabs, getActiveBinTab, openBinTab } from "./binTabs"
import { newToast } from "./common"
import { isHiddenBinTab, isHiddenPage } from "./simpleModeParts"

export const simpleMode = derived(special, ($special) => !!$special?.ntSimpleMode)

export function setSimpleMode(enabled: boolean) {
    special.update((a) => {
        if (enabled) a.ntSimpleMode = true
        else delete a.ntSimpleMode
        return a
    })
}

/** Hidden pages can still be opened with keys, the system menu or the search: go back and say why */
export function guardHiddenPages() {
    let lastPage = get(activePage)
    let wasSimple = false

    return derived([simpleMode, activePage, editMode, activeDrawerTab, drawerTabsData], (values) => values).subscribe(([isSimple, page, mode, drawerTab, tabsData]) => {
        // when the mode is turned on, what is open is closed without a message
        const isNew = isSimple && !wasSimple
        wasSimple = isSimple
        if (!isSimple) {
            lastPage = page
            return
        }

        let blocked = false

        if (isHiddenPage(page)) {
            activePage.set(isHiddenPage(lastPage) ? "show" : lastPage)
            blocked = true
        } else lastPage = page

        if (mode !== "default") {
            editMode.set("default")
            blocked = true
        }

        const binTab = getActiveBinTab(drawerTab, tabsData[drawerTab]?.activeSubTab)
        if (binTab && isHiddenBinTab(binTab.id)) {
            openBinTab(binTabs[0])
            blocked = true
        }

        if (blocked && !isNew) newToast("nt.simple_hidden")
    })
}

/** Like "From beginning" in PowerPoint: the screens turn on with a slide on them */
export function startPresentation() {
    if (!get(outputDisplay)) toggleOutputs(null, { state: true })
    if (isOutCleared(null)) OutputHelper.advanceOutputs("next")
}
