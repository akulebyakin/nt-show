/**
 * WARNING: This file should ONLY be accessed through ChurchPlanningProvider.
 *
 * Tells Church Planning what is on the screen, so that Stage Mode follows (docs/CHURCH_PLANNING_SYNC.md, part 3).
 */

import type { ChurchPlanningCue, ChurchPlanningLive, ChurchPlanningLiveStatus } from "../../../types/ChurchPlanning"

// Church Planning ends the service after 30 seconds without a word, and takes at most 60 messages a minute
const REPEAT_EVERY = 10_000
const SHORTEST_GAP = 1100

export type LiveAnswer = { status: ChurchPlanningLiveStatus; /** seconds */ retryAfter?: number }
/** Sends one request. A cue that is null ends the service. */
export type LiveSender = (serviceId: number, cue: ChurchPlanningCue | null) => Promise<LiveAnswer>

/** One request at a time and always the newest cue, so an older slide can never arrive last */
export class LiveReporter {
    private wanted: ChurchPlanningLive | null = null
    private liveService: number | null = null
    private status: ChurchPlanningLiveStatus = "off"
    private isSending = false
    private nextAllowed = 0
    private timer: NodeJS.Timeout | null = null

    constructor(
        private send: LiveSender,
        private onStatus: (status: ChurchPlanningLiveStatus) => void
    ) {}

    /** null: nothing is live any more. The promise is only for closing the program. */
    async set(live: ChurchPlanningLive | null): Promise<void> {
        this.wanted = live
        // whoever is sending takes the new one afterwards
        if (!this.isSending) await this.next()
    }

    private async next(): Promise<void> {
        if (this.timer) clearTimeout(this.timer)
        this.timer = null

        const wanted = this.wanted
        const ended = this.liveService !== null && this.liveService !== wanted?.serviceId ? this.liveService : null
        if (ended === null && !wanted) return this.setStatus("off")

        // ending never waits: the program might be closing
        const wait = ended === null ? this.nextAllowed - Date.now() : 0
        if (wait > 0) return this.schedule(wait)

        this.isSending = true
        this.nextAllowed = Date.now() + SHORTEST_GAP
        let answer: LiveAnswer
        try {
            answer = ended === null ? await this.send(wanted!.serviceId, wanted!.cue) : await this.send(ended, null)
        } catch {
            answer = { status: "offline" }
        }
        this.isSending = false
        if (answer.retryAfter) this.nextAllowed = Date.now() + answer.retryAfter * 1000

        if (ended !== null) {
            this.liveService = null
            return this.next()
        }
        if (answer.status === "live") this.liveService = wanted!.serviceId
        if (this.wanted !== wanted) return this.next()

        this.setStatus(answer.status)
        // without permission there is nothing to repeat until the next slide
        if (answer.status === "live" || answer.status === "offline") this.schedule(Math.max(answer.retryAfter ? 0 : REPEAT_EVERY, this.nextAllowed - Date.now()))
    }

    private schedule(time: number) {
        this.timer = setTimeout(() => void this.next(), time)
    }

    private setStatus(status: ChurchPlanningLiveStatus) {
        if (status === this.status) return
        this.status = status
        this.onStatus(status)
    }
}
