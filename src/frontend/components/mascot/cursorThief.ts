// The little girl who chases the mouse pointer and tries to drag it away.
// Only the logic is here (no DOM), CursorThief.svelte draws her. She never moves the real pointer.

export type ThiefState = "wait" | "run" | "tug" | "fall" | "rest" | "sleep" | "proud"
export interface Point {
    x: number
    y: number
}
export interface Thief {
    state: ThiefState
    // center of the drawing
    x: number
    y: number
    // the side of the pointer she stands on: 1 = right, -1 = left
    side: 1 | -1
    facing: "left" | "right"
    // ms until the current state ends
    timeLeft: number
    attempts: number
}

export const THIEF_SIZE = { width: 60, height: 70 }

// from her center to her hands, when she faces the pointer
const REACH = { x: 23, y: 7 }
// the lower part of the arrow, that is where she grabs it
const GRIP = { x: 8, y: 14 }

// when the pointer moves less than this she holds on and is dragged along
const HOLD_DISTANCE = 30
const ATTEMPTS_BEFORE_SLEEP = 3
const DURATION = { tug: 3200, fall: 1300, rest: 1500 }

export function createThief(pointer: Point, viewport: { width: number }): Thief {
    // she runs in from the nearest side of the window
    const fromRight = pointer.x > viewport.width / 2
    const outside = THIEF_SIZE.width
    return {
        state: "run",
        x: fromRight ? viewport.width + outside : -outside,
        y: pointer.y,
        side: fromRight ? 1 : -1,
        facing: fromRight ? "left" : "right",
        timeLeft: 0,
        attempts: 0
    }
}

/** Next state after "elapsed" ms. The pointer is null when it is outside of the window. */
export function updateThief(thief: Thief, pointer: Point | null, viewport: { width: number }, elapsed: number): Thief {
    // happy for a moment after she has changed a slide
    if (thief.state === "proud" && thief.timeLeft > elapsed) return { ...thief, timeLeft: thief.timeLeft - elapsed }

    if (!pointer) return { ...thief, state: "wait", timeLeft: 0, attempts: 0 }

    const side = getSide(thief, pointer, viewport)
    const halfWidth = THIEF_SIZE.width / 2
    const x = pointer.x + GRIP.x + side * REACH.x
    const target = {
        x: Math.max(halfWidth, Math.min(viewport.width - halfWidth, x)),
        y: pointer.y + GRIP.y - REACH.y
    }
    const dx = target.x - thief.x
    const dy = target.y - thief.y
    const distance = Math.hypot(dx, dy)

    const isRunning = isOnTheWay(thief)
    if (isRunning || distance > HOLD_DISTANCE) {
        // faster when the pointer is far away
        const step = (Math.min(1100, 150 + distance * 2.5) * Math.min(elapsed, 50)) / 1000
        if (distance > step) {
            const facing = Math.abs(dx) < 2 ? thief.facing : dx < 0 ? "left" : "right"
            return {
                state: "run",
                x: thief.x + (dx / distance) * step,
                y: thief.y + (dy / distance) * step,
                side,
                facing,
                timeLeft: 0,
                attempts: 0
            }
        }
        return {
            ...atPointer(),
            state: "tug",
            timeLeft: DURATION.tug,
            attempts: 1
        }
    }

    if (thief.state === "sleep") return { ...thief, ...atPointer() }

    const timeLeft = thief.timeLeft - elapsed
    if (timeLeft > 0) return { ...thief, ...atPointer(), timeLeft }

    if (thief.state === "tug") return { ...thief, ...atPointer(), state: "fall", timeLeft: DURATION.fall }
    if (thief.state === "fall") return { ...thief, ...atPointer(), state: "rest", timeLeft: DURATION.rest }
    if (thief.attempts >= ATTEMPTS_BEFORE_SLEEP) return { ...thief, ...atPointer(), state: "sleep", timeLeft: 0 }
    return {
        ...thief,
        ...atPointer(),
        state: "tug",
        timeLeft: DURATION.tug,
        attempts: thief.attempts + 1
    }

    function atPointer() {
        return {
            x: target.x,
            y: target.y,
            side,
            facing: side === 1 ? ("left" as const) : ("right" as const)
        }
    }
}

// stay on the side she comes from, but always inside of the window
function getSide(thief: Thief, pointer: Point, viewport: { width: number }): 1 | -1 {
    const space = REACH.x + THIEF_SIZE.width / 2 + GRIP.x
    if (pointer.x + space > viewport.width) return -1
    if (pointer.x - space < 0) return 1
    if (!isOnTheWay(thief)) return thief.side
    return thief.x >= pointer.x ? 1 : -1
}

function isOnTheWay(thief: Thief) {
    return thief.state === "run" || thief.state === "wait" || thief.state === "proud"
}
