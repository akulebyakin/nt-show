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
