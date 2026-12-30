// NT Show: times in the media inspector, with parts of a second

export function formatTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
    const hundredths = Math.round(seconds * 100)
    const pad = (value: number) => Math.floor(value).toString().padStart(2, "0")
    const hours = Math.floor(hundredths / 360000)
    return `${hours ? hours + ":" : ""}${pad((hundredths / 6000) % 60)}:${pad((hundredths / 100) % 60)}.${pad(hundredths % 100)}`
}

/** seconds of one frame, 25 frames a second until the real number is known */
export function getFrameLength(fps: number): number {
    return 1 / (fps > 0 ? fps : 25)
}
