// NT Show: message for the stage screens, without stores (used by the app and the browser stage, tested in screenMessage.test.ts)

export type MessageOptions = {
    text?: string
    /** seconds to count down, 0 = no timer */
    countdown?: number
    /** seconds to stay on the screen after flashing, 0 = until hidden */
    seconds?: number
    /** also show on the main screens */
    main?: boolean
}
export type ScreenMessage = Required<MessageOptions> & {
    /** not "id": the output windows ignore data with the id of something else */
    messageId: string
    startedAt: number
}

export const FLASHES = 3
/** one flash per second: slower than what can be harmful to people with photosensitive epilepsy */
export const FLASH_MS = FLASHES * 1000
export const DEFAULT_SECONDS = 10
const MAX_TEXT = 200
const MAX_SECONDS = 24 * 60 * 60

/** the values can come from a macro or from the API, returns null when there is nothing to show */
export function createMessage(data: MessageOptions | undefined, messageId: string, now: number): ScreenMessage | null {
    const text = String(data?.text ?? "")
        .trim()
        .slice(0, MAX_TEXT)
    const countdown = toSeconds(data?.countdown, 0)
    if (!text && !countdown) return null

    return { messageId, text, countdown, seconds: toSeconds(data?.seconds, DEFAULT_SECONDS), main: data?.main === true, startedAt: now }
}

function toSeconds(value: unknown, fallback: number) {
    const number = value === undefined || value === null || value === "" ? NaN : Number(value)
    if (!Number.isFinite(number)) return fallback
    return Math.min(MAX_SECONDS, Math.max(0, Math.round(number)))
}

/** how long the message is on the screen, Infinity = until hidden */
export function getDuration(message: ScreenMessage) {
    if (!message.seconds) return Infinity
    return message.countdown * 1000 + FLASH_MS + message.seconds * 1000
}

/** flashes when it appears, and once more when the countdown reaches zero */
export function getMessageState(message: ScreenMessage, now: number) {
    const elapsed = Math.max(0, now - message.startedAt)
    const end = message.countdown * 1000
    const ended = !!end && elapsed >= end

    return {
        visible: elapsed < getDuration(message),
        flashing: elapsed < FLASH_MS || (ended && elapsed < end + FLASH_MS),
        ended,
        time: end ? formatTime(Math.ceil(Math.max(0, end - elapsed) / 1000)) : ""
    }
}

export function formatTime(seconds: number) {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = String(seconds % 60).padStart(2, "0")
    return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`
}

/** a phone or tablet can have another time than the computer, so it gets the elapsed time */
export function toClient(message: ScreenMessage | null, now: number) {
    return message ? { ...message, elapsed: now - message.startedAt } : null
}
export function fromClient(data: (ScreenMessage & { elapsed?: number }) | null, now: number): ScreenMessage | null {
    return data?.messageId ? { ...data, startedAt: now - (data.elapsed || 0) } : null
}

const COUNTDOWNS = [0, 30, 60, 120, 180, 300, 600, 900, 1200, 1800]
const SECONDS = [5, 10, 20, 30, 60, 0]

export function getMessageInputs(translate: (key: string) => string) {
    const label = (a: number) => (a < 60 ? `${a} ${translate("nt.sec")}` : `${a / 60} ${translate("nt.min")}`)
    return {
        countdown: COUNTDOWNS.map((a) => ({ value: a.toString(), label: a ? label(a) : translate("nt.message_no_timer") })),
        seconds: SECONDS.map((a) => ({ value: a.toString(), label: a ? label(a) : translate("nt.message_until_hidden") }))
    }
}

export function getMessageName(message: MessageOptions | undefined) {
    const time = Number(message?.countdown) || 0
    return [message?.text?.trim(), time ? formatTime(time) : ""].filter(Boolean).join(" · ")
}
