// NT Show: a smooth change of the volume (kept free of stores, tested in fadeVolume.test.ts)

export const DEFAULT_FADE_SECONDS = 3
const STEP_MS = 50

/** the volume at a moment of the fade */
export function getFadedVolume(from: number, to: number, elapsed: number, duration: number) {
    if (duration <= 0 || elapsed >= duration) return to
    return from + (to - from) * Math.max(0, elapsed / duration)
}

const running: { [channelId: string]: ReturnType<typeof setInterval> } = {}

/** a new fade of the same channel takes the place of the one that is running */
export function startFade(channelId: string, from: number, to: number, seconds: number, setVolume: (volume: number) => void) {
    stopFade(channelId)

    const duration = Math.max(0, seconds) * 1000
    if (!duration || from === to) return setVolume(to)

    const startedAt = Date.now()
    running[channelId] = setInterval(() => {
        const elapsed = Date.now() - startedAt
        const volume = getFadedVolume(from, to, elapsed, duration)
        if (elapsed >= duration) stopFade(channelId)
        setVolume(volume)
    }, STEP_MS)
}

export function stopFade(channelId: string) {
    clearInterval(running[channelId])
    delete running[channelId]
}
