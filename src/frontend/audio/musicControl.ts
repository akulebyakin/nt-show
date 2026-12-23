// NT Show: pure helpers for the "Music" section, kept free of stores so they can be tested

export const MIN_SPEED = 0.5
export const MAX_SPEED = 1.5
export const SPEED_STEP = 0.05
const MAX_RECENT = 15

type PlayingItem = { isMic?: boolean; audio?: unknown; path?: string }

/** the music to control: the playlist song if there is one, otherwise what was started last. Short effects only when nothing else plays */
export function pickMusicKey(playing: Record<string, PlayingItem>, playlistKey: string, isEffect: (path: string) => boolean): string {
    if (playlistKey && playing[playlistKey]) return playlistKey

    const keys = Object.keys(playing).filter((key) => playing[key]?.audio && !playing[key].isMic)
    const music = keys.filter((key) => !isEffect(playing[key].path || key))
    return music[music.length - 1] || keys[keys.length - 1] || ""
}

/** the next speed on a 5% grid, so 0.97 goes to 1 or 0.95 */
export function stepSpeed(speed: number, direction: 1 | -1): number {
    const steps = Number((speed / SPEED_STEP).toFixed(4))
    const next = direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1
    return clampSpeed(next * SPEED_STEP)
}

export function clampSpeed(speed: number): number {
    return Number(Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)).toFixed(2))
}

/** stay inside the part of the file that is played, and just before the end: at the very end the next song would start */
export function clampTime(time: number, start: number, end: number): number {
    const last = end > 0 ? Math.max(start, end - 0.5) : Infinity
    return Math.min(last, Math.max(start, time))
}

export function addRecent(recent: string[] | undefined, path: string): string[] {
    return [path, ...(recent || []).filter((a) => a !== path)].slice(0, MAX_RECENT)
}

/** every word has to be somewhere in the name, in any order */
export function matchesSearch(name: string, search: string): boolean {
    const text = name.normalize("NFC").toLowerCase()
    return search
        .normalize("NFC")
        .toLowerCase()
        .split(/\s+/)
        .every((word) => text.includes(word))
}
