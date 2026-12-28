import type { PlannedSection } from "./Projects"
import type { Show } from "./Show"

// NT Show: what is on the screen, as Church Planning wants to hear it (docs/CHURCH_PLANNING_SYNC.md)

export type ChurchPlanningCue = {
    itemId?: number
    sectionPosition?: number
    turn?: number // from 1
    presentation?: string
    group?: string
    text?: string
    slideIndex?: number // from 0
    bridge: string
}
export type ChurchPlanningLive = { serviceId: number; cue: ChurchPlanningCue }

/** denied: the role or the sign-in does not allow it */
export type ChurchPlanningLiveStatus = "off" | "live" | "offline" | "denied" | "signed_out"

/** NT Show: a song to import. `arrangementId`: only for a song of a service, null when the service plans none */
export type ChurchPlanningSongChoice = { id: number; arrangementId?: number | null }
/** `layout` and `plan`: how the service plays the song, or the main arrangement */
export type ChurchPlanningImportedSong = { show: Show & { id: string }; layout: string; plan?: PlannedSection[] }
export type ChurchPlanningUpcomingService = { id: number; title: string; date: string; startTime: string; songs: { id: number; title: string; arrangementId: number | null }[] }
