// NT Show: the panel in the bottom of the right column, one function at a time

import { derived } from "svelte/store"
import { AudioPlayer } from "../../../audio/audioPlayer"
import { pickMusicKey } from "../../../audio/musicControl"
import { activePlaylist, playingAudio } from "../../../stores"

/** part of the height of the column */
export const DEFAULT_PANEL_HEIGHT = 0.25
export const MIN_PANEL_HEIGHT = 0.15
export const MAX_PANEL_HEIGHT = 0.7

export type QuickTabId = "stage_message" | "lights" | "macros" | "music" | "timers" | "stream" | "tools"
export type QuickTab = { id: QuickTabId; icon: string; title: string }

const quickTabs: QuickTab[] = [
    { id: "stage_message", icon: "message", title: "nt.stage_message" },
    { id: "lights", icon: "light", title: "nt.light" },
    { id: "macros", icon: "actions", title: "nt.macros" },
    { id: "music", icon: "music", title: "nt.music" },
    { id: "timers", icon: "timer", title: "nt.timers_messages" },
    { id: "stream", icon: "broadcast", title: "nt.stream_ndi" },
    { id: "tools", icon: "groups", title: "nt.show_tools" }
]

export function getQuickTabs(hidden: Partial<Record<QuickTabId, boolean>>) {
    return quickTabs.filter((a) => !hidden[a.id])
}

/** the chosen tab, or the first one while the chosen one is not available */
export function getOpenTab(tabs: QuickTab[], chosen: string | undefined): QuickTabId | undefined {
    return (tabs.find((a) => a.id === chosen) || tabs[0])?.id
}

export function limitPanelHeight(height: unknown) {
    if (typeof height !== "number" || !Number.isFinite(height)) return DEFAULT_PANEL_HEIGHT
    // easy to get back to the default
    if (Math.abs(height - DEFAULT_PANEL_HEIGHT) < 0.015) return DEFAULT_PANEL_HEIGHT
    return Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, height))
}

/** the music that is controlled in the panel, empty when no music is on */
export const musicKey = derived([playingAudio, activePlaylist], ([$playingAudio, $activePlaylist]) => pickMusicKey($playingAudio, $activePlaylist?.activeKey || "", (path) => AudioPlayer.getAudioType(path, AudioPlayer.getDurationSync(path)) === "effect"))
