// The tabs of the bin below the slides. Timers and live inputs are pages inside other drawer tabs,
// here they have a tab of their own. The Bible is a mode in the top bar (see viewModes.ts).

import { get } from "svelte/store"
import type { DrawerTabIds } from "../../types/Tabs"
import { setDrawerTabData } from "../components/helpers/historyHelpers"
import { activeDrawerTab, drawerTabsData } from "../stores"
import { drawerTabs } from "../values/tabs"

export interface BinTab {
    id: string
    /** the drawer tab with the content */
    drawerTab: DrawerTabIds
    /** page inside the drawer tab */
    subTab?: string
    label: string
    icon: string
    /** less used, shown as an icon only */
    secondary?: boolean
}

export const binTabs: BinTab[] = [
    { id: "media", drawerTab: "media", label: "nt.bin_media", icon: drawerTabs.media.icon },
    { id: "audio", drawerTab: "audio", label: "nt.bin_audio", icon: drawerTabs.audio.icon },
    { id: "overlays", drawerTab: "overlays", label: "nt.bin_overlays", icon: drawerTabs.overlays.icon },
    { id: "bin_timers", drawerTab: "functions", subTab: "timer", label: "nt.bin_timers", icon: "timer" },
    { id: "bin_inputs", drawerTab: "media", subTab: "inputs", label: "nt.bin_inputs", icon: "camera" },
    { id: "shows", drawerTab: "shows", label: "nt.bin_library", icon: drawerTabs.shows.icon, secondary: true },
    { id: "templates", drawerTab: "templates", label: drawerTabs.templates.name, icon: drawerTabs.templates.icon, secondary: true },
    { id: "calendar", drawerTab: "calendar", label: drawerTabs.calendar.name, icon: drawerTabs.calendar.icon, secondary: true },
    { id: "functions", drawerTab: "functions", label: drawerTabs.functions.name, icon: drawerTabs.functions.icon, secondary: true }
]

export function getActiveBinTab(drawerTab: string, subTab: string | null | undefined) {
    return binTabs.find((a) => a.drawerTab === drawerTab && a.subTab && a.subTab === subTab) || binTabs.find((a) => a.drawerTab === drawerTab && !a.subTab) || null
}

// the page to go back to in a drawer tab that is shared with a page tab
const previousSubTab: { [key: string]: string } = {}
const defaultSubTab: { [key: string]: string } = { media: "all", functions: "actions" }

export function openBinTab(tab: BinTab) {
    const current = get(drawerTabsData)[tab.drawerTab]?.activeSubTab || ""

    if (tab.subTab) {
        if (current !== tab.subTab) {
            previousSubTab[tab.drawerTab] = current
            setDrawerTabData(tab.drawerTab, tab.subTab)
        }
    } else if (binTabs.some((a) => a.drawerTab === tab.drawerTab && a.subTab === current)) {
        setDrawerTabData(tab.drawerTab, previousSubTab[tab.drawerTab] || defaultSubTab[tab.drawerTab] || "")
    }

    activeDrawerTab.set(tab.drawerTab)
}
