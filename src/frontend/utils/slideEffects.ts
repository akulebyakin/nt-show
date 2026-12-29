// NT Show: slide transitions like the ones in PowerPoint.
// Every effect is a pure function: how far it is (0-1) -> the CSS of the new or the old slide at that moment.
// They work on anything that is as big as the output: a whole slide, one item, a background or an overlay.

import type { TransitionType } from "../../types/Show"

export type EffectGroup = "subtle" | "exciting" | "dynamic"
export type EffectRole = "in" | "out"

export interface EffectBox {
    width: number
    height: number
    /** the slides have their own background color, so nothing is visible through them */
    solid?: boolean
}

interface FrameData {
    p: number
    out: boolean
    variant: string
    box: EffectBox
    /** the old slide can be cut into several parts, undefined when the element is not cut */
    part?: number
}

export interface SlideEffect {
    group: EffectGroup
    /** directions or shapes to choose from, the first one is the default */
    variants?: string[]
    /** only the content moves, and the background color fades (the "Dynamic Content" group of PowerPoint) */
    contentOnly?: boolean
    /** color behind moving slides, only visible when they have a background */
    base?: string
    /** how many pieces the old slide is cut into */
    parts?: number
    /** the order in which the points of the slide appear, drawn into a mask image: x and y are 0-1, returns 0-1 */
    order?: (x: number, y: number, variant: string) => number
    /** size of the mask image */
    grid?: [number, number]
    frame?: (data: FrameData) => string
}

// ----- HELPERS -----

const SIDES = ["right_left", "left_right", "bottom_top", "top_bottom"]
const LEFT_RIGHT = ["right_left", "left_right"]
const CORNERS = ["to_top_left", "to_top_right", "to_bottom_left", "to_bottom_right"]
const LINES = ["vertical", "horizontal"]
const IN_OUT = ["in", "out"]

/** which way the slides move */
const MOVES: Record<string, [number, number]> = {
    left_right: [1, 0],
    right_left: [-1, 0],
    top_bottom: [0, 1],
    bottom_top: [0, -1],
    to_top_left: [-1, -1],
    to_top_right: [1, -1],
    to_bottom_left: [-1, 1],
    to_bottom_right: [1, 1]
}
const moveOf = (variant: string) => MOVES[variant] || MOVES.right_left

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const round = (value: number) => Math.round(value * 1000) / 1000
const pct = (value: number) => `${round(value)}%`
const deg = (value: number) => `${round(value)}deg`
const px = (value: number) => `${round(value)}px`

const move = (x: number, y: number) => `translate(${pct(x)}, ${pct(y)})`
const opacity = (value: number) => `opacity: ${round(clamp(value))};`

type Point = [number, number]
const points = (list: Point[]) => list.map(([x, y]) => `${pct(x)} ${pct(y)}`).join(", ")
const rectangle = (x0: number, y0: number, x1: number, y1: number): Point[] => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
    [x0, y0]
]
/** shows only the shape, or everything but the shape */
function clip(shape: Point[], hole: boolean) {
    if (!hole) return `clip-path: polygon(${points(shape)});`
    // the outline is a bit bigger than the slide so that rounding never cuts the edge
    return `clip-path: polygon(evenodd, ${points([...rectangle(-1, -1, 101, 101), ...shape, shape[0]])});`
}
const mask = (gradient: string) => `mask-image: ${gradient};`

/** the part of the output that a slide covers when it is moved by x and y percent */
const movedSlide = (x: number, y: number) => rectangle(clamp(x, 0, 100), clamp(y, 0, 100), clamp(100 + x, 0, 100), clamp(100 + y, 0, 100))

/** gradient with a soft edge: visible before the edge, or after it */
function softEdge(direction: string, p: number, out: boolean, soft: number) {
    const start = p * (100 + soft) - soft
    const [first, second] = out ? ["transparent", "#000"] : ["#000", "transparent"]
    return `${direction}, ${first} ${pct(start)}, ${second} ${pct(start + soft)}`
}

const isVertical = (variant: string) => !!moveOf(variant)[1]

/** turning around the vertical axis for left/right and around the horizontal one for up/down */
function turn(variant: string, angle: number) {
    const [x, y] = moveOf(variant)
    return y ? `rotateX(${deg(angle * y)})` : `rotateY(${deg(angle * -x)})`
}

const camera = (box: EffectBox) => `perspective(${px(box.width * 1.6)})`

/** the same number for the same place every time, so the old slide disappears exactly where the new one appears */
function random(a: number, b = 0) {
    const value = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453
    return value - Math.floor(value)
}

function getHexagon(x: number, y: number, columns: number) {
    const width = 1 / columns
    const height = width * 0.866 * (16 / 9)
    let best = { x: 0, y: 0, id: 0, distance: Infinity }
    const nearRow = Math.round(y / height)
    for (let row = nearRow - 1; row <= nearRow + 1; row++) {
        const offset = row % 2 ? width / 2 : 0
        const column = Math.round((x - offset) / width)
        const centerX = column * width + offset
        const centerY = row * height
        const distance = Math.hypot(x - centerX, ((y - centerY) * 9) / 16)
        if (distance < best.distance) best = { x: centerX, y: centerY, id: row * 1000 + column, distance }
    }
    return best
}

const fromCenter = (x: number, y: number) => Math.hypot((x - 0.5) * 16, (y - 0.5) * 9) / Math.hypot(8, 4.5)

/** shapes that grow from the center, "in" is the same the other way around */
function growingShape(name: string, p: number, out: boolean): string {
    if (name.endsWith("_in")) return growingShape(name.replace("_in", "_out"), 1 - p, !out)

    if (name === "circle_out") return mask(`radial-gradient(circle farthest-corner at 50% 50%, ${softEdge("", p, out, 3).slice(2)})`)
    if (name === "diamond") {
        const r = p * 101
        return clip(
            [
                [50, 50 - r],
                [50 + r, 50],
                [50, 50 + r],
                [50 - r, 50]
            ],
            out
        )
    }
    if (name === "plus") {
        const a = 50 - p * 50
        const b = 50 + p * 50
        // the arms always reach the edges, and get thicker
        return clip(
            [
                [a, 0],
                [b, 0],
                [b, a],
                [100, a],
                [100, b],
                [b, b],
                [b, 100],
                [a, 100],
                [a, b],
                [0, b],
                [0, a],
                [a, a]
            ],
            out
        )
    }
    return clip(rectangle(50 - p * 50, 50 - p * 50, 50 + p * 50, 50 + p * 50), out)
}

function splitting(variant: string, p: number, out: boolean): string {
    if (variant.endsWith("_in")) return splitting(variant.replace("_in", "_out"), 1 - p, !out)

    const soft = 4
    const half = p * (50 + soft) - soft
    const [inner, outer] = out ? ["transparent", "#000"] : ["#000", "transparent"]
    const angle = variant.startsWith("vertical") ? "90deg" : "180deg"
    // nothing is open yet
    if (half + soft <= 0) return mask(`linear-gradient(${outer}, ${outer})`)
    const open = Math.max(0, half)
    return mask(`linear-gradient(${angle}, ${outer} ${pct(50 - half - soft)}, ${inner} ${pct(50 - open)}, ${inner} ${pct(50 + open)}, ${outer} ${pct(50 + half + soft)})`)
}

function clock(variant: string, p: number, out: boolean) {
    const [shown, hidden] = out ? ["transparent", "#000"] : ["#000", "transparent"]
    if (variant === "counterclockwise") return mask(`conic-gradient(${hidden} ${deg(360 * (1 - p))}, ${shown} 0deg)`)
    if (variant === "wedge") return mask(`conic-gradient(from ${deg(-180 * p)}, ${shown} ${deg(360 * p)}, ${hidden} 0deg)`)

    const spokes = Number(variant.split("_")[1]) || 1
    const size = 360 / spokes
    return mask(`repeating-conic-gradient(${shown} 0deg ${deg(size * p)}, ${hidden} ${deg(size * p)} ${deg(size)})`)
}

/** the left or right (upper or lower) half of the old slide */
function halfOf(part: number, vertical: boolean) {
    if (vertical) return `clip-path: inset(${part ? "0 0 0 50%" : "0 50% 0 0"});`
    return `clip-path: inset(${part ? "50% 0 0 0" : "0 0 50% 0"});`
}

function zooming({ p, out, variant }: FrameData, far: number) {
    const near = 1 / far
    // "in" flies into the old slide, "out" moves away from it
    const [small, big] = variant === "out" ? [far, near] : [near, far]
    if (out) return `transform: scale(${round(1 + (big - 1) * p)});${opacity(1 - p * 1.6)}z-index: 1;`
    return `transform: scale(${round(small + (1 - small) * p)});${opacity(p * 1.6 - 0.3)}z-index: 2;`
}

const pushing = ({ p, out, variant }: FrameData, gap = 100) => {
    const [x, y] = moveOf(variant)
    const distance = (out ? p : p - 1) * gap
    return move(x * distance, y * distance)
}

/** the new slide lies under the old one: hide it at first where nothing covers it */
const beneath = (p: number, box: EffectBox) => `${box.solid ? "" : opacity(p * 2.5 - 0.5)}z-index: 1;`

// ----- EFFECTS -----

export const slideEffects: Partial<Record<TransitionType, SlideEffect>> = {
    // SUBTLE

    fade_black: {
        group: "subtle",
        base: "#000",
        frame: ({ p, out }) => opacity(out ? 1 - p * 2 : p * 2 - 1)
    },
    push: {
        group: "subtle",
        variants: SIDES,
        frame: (data) => `transform: ${pushing(data)};`
    },
    wipe: {
        group: "subtle",
        variants: [...SIDES, ...CORNERS],
        frame: ({ p, out, variant }) => {
            const [x, y] = moveOf(variant)
            const direction = `to ${[y > 0 ? "bottom" : y < 0 ? "top" : "", x > 0 ? "right" : x < 0 ? "left" : ""].filter(Boolean).join(" ")}`
            return mask(`linear-gradient(${softEdge(direction, p, out, 12)})`)
        }
    },
    split: {
        group: "subtle",
        variants: ["vertical_out", "vertical_in", "horizontal_out", "horizontal_in"],
        frame: ({ p, out, variant }) => splitting(variant, p, out)
    },
    reveal: {
        group: "subtle",
        variants: LEFT_RIGHT,
        base: "#000",
        frame: ({ p, out, variant }) => {
            const [x] = moveOf(variant)
            if (out) return `transform: ${move(x * p * 8, 0)};${opacity(1 - p * 2)}`
            return `transform: ${move(x * (p - 1) * 8, 0)};${opacity(p * 2 - 1)}`
        }
    },
    random_bars: {
        group: "subtle",
        variants: LINES,
        grid: [120, 68],
        order: (x, y, variant) => random(Math.floor(variant === "horizontal" ? y * 68 : x * 120))
    },
    shape: {
        group: "subtle",
        variants: ["circle_out", "circle_in", "box_out", "box_in", "diamond", "plus"],
        frame: ({ p, out, variant }) => growingShape(variant, p, out)
    },
    cover: {
        group: "subtle",
        variants: [...SIDES, ...CORNERS],
        frame: ({ p, out, variant }) => {
            const [x, y] = moveOf(variant)
            const [left, top] = [x * (p - 1) * 100, y * (p - 1) * 100]
            return out ? clip(movedSlide(left, top), true) : `transform: ${move(left, top)};`
        }
    },
    uncover: {
        group: "subtle",
        variants: [...SIDES, ...CORNERS],
        frame: ({ p, out, variant }) => {
            const [x, y] = moveOf(variant)
            const [left, top] = [x * p * 100, y * p * 100]
            return out ? `transform: ${move(left, top)};` : clip(movedSlide(left, top), true)
        }
    },
    flash: {
        group: "subtle",
        base: "#fff",
        frame: ({ p, out }) => opacity(out ? 1 - p * 6 : p * 1.2 - 0.2)
    },

    // EXCITING

    dissolve: {
        group: "exciting",
        grid: [64, 36],
        order: (x, y) => random(Math.floor(x * 64), Math.floor(y * 36))
    },
    checkerboard: {
        group: "exciting",
        variants: ["left_right", "top_bottom"],
        grid: [128, 72],
        order: (x, y, variant) => {
            const [column, row] = [x * 8, y * 6]
            const inside = variant === "top_bottom" ? row % 1 : column % 1
            const second = (Math.floor(column) + Math.floor(row)) % 2
            return (second + inside) / 2
        }
    },
    blinds: {
        group: "exciting",
        variants: LINES,
        frame: ({ p, out, variant }) => {
            const size = 100 / 6
            const [shown, hidden] = out ? ["transparent", "#000"] : ["#000", "transparent"]
            return mask(`repeating-linear-gradient(${variant === "horizontal" ? "180deg" : "90deg"}, ${shown} 0%, ${shown} ${pct(size * p)}, ${hidden} ${pct(size * p)}, ${hidden} ${pct(size)})`)
        }
    },
    clock: {
        group: "exciting",
        variants: ["clockwise", "counterclockwise", "wedge", "wheel_2", "wheel_3", "wheel_4", "wheel_8"],
        frame: ({ p, out, variant }) => clock(variant, p, out)
    },
    comb: {
        group: "exciting",
        variants: ["horizontal", "vertical"],
        grid: [128, 72],
        order: (x, y, variant) => {
            const [along, across] = variant === "vertical" ? [y, x] : [x, y]
            return Math.floor(across * 12) % 2 ? along : 1 - along
        }
    },
    ripple: {
        group: "exciting",
        frame: ({ p, out }) => {
            // never smaller than the screen, or its edges would show
            const wave = Math.sin(p * Math.PI * 4) ** 2 * (1 - p) * 0.06
            return `${mask(`radial-gradient(circle farthest-corner at 50% 50%, ${softEdge("", p, out, 35).slice(2)})`)}transform: scale(${round(1 + wave)});`
        }
    },
    honeycomb: {
        group: "exciting",
        grid: [240, 135],
        order: (x, y) => {
            const cell = getHexagon(x, y, 14)
            return clamp(fromCenter(cell.x, cell.y) * 0.7 + random(cell.id) * 0.3)
        }
    },
    glitter: {
        group: "exciting",
        variants: SIDES,
        grid: [240, 135],
        order: (x, y, variant) => {
            const cell = getHexagon(x, y, 40)
            const along = isVertical(variant) ? cell.y : cell.x
            const forward = variant === "left_right" || variant === "top_bottom"
            return clamp((forward ? along : 1 - along) * 0.7 + random(cell.id) * 0.3)
        }
    },
    vortex: {
        group: "exciting",
        grid: [128, 72],
        order: (x, y) => {
            const angle = Math.atan2((y - 0.5) * 9, (x - 0.5) * 16) / (Math.PI * 2) + 0.5
            const spiral = (angle + fromCenter(x, y) * 1.5) % 1
            return clamp(spiral * 0.55 + fromCenter(x, y) * 0.25 + random(Math.floor(x * 64), Math.floor(y * 36)) * 0.2)
        }
    },
    whirl: {
        group: "exciting",
        base: "#000",
        frame: ({ p, out, box }) => (out ? `${opacity(box.solid ? 1 : 1 - p * 1.5)}z-index: 1;` : `transform: scale(${round(Math.max(0, p))}) rotate(${deg((p - 1) * 720)});z-index: 2;`)
    },
    zoom: {
        group: "exciting",
        variants: IN_OUT,
        base: "#000",
        frame: (data) => zooming(data, 2)
    },
    switch: {
        group: "exciting",
        variants: LEFT_RIGHT,
        base: "#000",
        frame: ({ p, out, variant, box }) => {
            const [x] = moveOf(variant)
            const side = Math.sin(clamp(p) * Math.PI) * 52
            const depth = (out ? p : 1 - p) * box.width * 0.5
            const angle = Math.sin(clamp(p) * Math.PI) * 25 * x
            const transform = `transform: ${camera(box)} translateX(${pct(out ? x * side : -x * side)}) translateZ(${px(-depth)}) rotateY(${deg(out ? -angle : angle)});`
            const visible = out ? 1 - (p - 0.6) * 4 : p * 4
            return `${transform}${opacity(visible)}z-index: ${out === p < 0.5 ? 2 : 1};`
        }
    },
    flip: {
        group: "exciting",
        variants: SIDES,
        base: "#000",
        frame: ({ p, out, variant, box }) => {
            const angle = out ? -180 * p : 180 * (1 - p)
            const away = Math.sin(clamp(p) * Math.PI) * box.width * 0.35
            return `transform: ${camera(box)} translateZ(${px(-away)}) ${turn(variant, angle)};${opacity(out === p < 0.5 ? 1 : 0)}`
        }
    },
    cube: {
        group: "exciting",
        variants: SIDES,
        base: "#000",
        frame: ({ p, out, variant, box }) => {
            const half = (isVertical(variant) ? box.height : box.width) / 2
            const angle = out ? -90 * p : 90 * (1 - p)
            return `transform: ${camera(box)} translateZ(${px(-half)}) ${turn(variant, angle)} translateZ(${px(half)});z-index: ${out === p < 0.5 ? 2 : 1};`
        }
    },
    box: {
        group: "exciting",
        variants: SIDES,
        base: "#000",
        frame: ({ p, out, variant, box }) => {
            const half = (isVertical(variant) ? box.height : box.width) / 2
            const angle = out ? 90 * p : -90 * (1 - p)
            return `transform: ${camera(box)} translateZ(${px(half)}) ${turn(variant, angle)} translateZ(${px(-half)});z-index: ${out === p < 0.5 ? 2 : 1};`
        }
    },
    gallery: {
        group: "exciting",
        variants: LEFT_RIGHT,
        base: "#000",
        frame: (data) => `transform: scale(${round(1 - 0.25 * Math.sin(clamp(data.p) * Math.PI))}) ${pushing(data, 108)};`
    },
    doors: {
        group: "exciting",
        variants: LINES,
        base: "#000",
        parts: 2,
        frame: ({ p, out, variant, part, box }) => {
            if (!out) return `transform: ${camera(box)} translateZ(${px((p - 1) * box.width)});${opacity(p * 3)}z-index: 1;`
            if (part === undefined) return opacity(1 - p * 2)

            const vertical = variant !== "horizontal"
            const side = part ? 1 : -1
            const hinge = vertical ? [`translateX(${pct(50 * side)}) rotateY(${deg(90 * p * side)}) translateX(${pct(-50 * side)})`] : [`translateY(${pct(50 * side)}) rotateX(${deg(-90 * p * side)}) translateY(${pct(-50 * side)})`]
            return `${halfOf(part, vertical)}transform: ${camera(box)} ${hinge[0]};${opacity((1 - p) * 12)}z-index: 2;`
        }
    },
    curtains: {
        group: "exciting",
        parts: 2,
        frame: ({ p, out, part }) => {
            if (!out) return clip(rectangle(50 - p * 50, 0, 50 + p * 50, 100), false)
            if (part === undefined) return opacity(1 - p * 2)

            const side = part ? 50 : -50
            return `${halfOf(part, true)}transform: translateX(${pct(side)}) scaleX(${round(Math.max(0, 1 - p))}) translateX(${pct(-side)});filter: brightness(${round(1 - clamp(p) * 0.4)});z-index: 2;`
        }
    },
    page_turn: {
        group: "exciting",
        variants: LEFT_RIGHT,
        frame: ({ p, out, variant, box }) => {
            if (!out) return beneath(p, box)
            const [x] = moveOf(variant)
            return `transform: ${camera(box)} translateX(${pct(50 * x)}) rotateY(${deg(90 * p * x)}) translateX(${pct(-50 * x)});${opacity((1 - p) * 10)}filter: brightness(${round(1 - clamp(p) * 0.5)});z-index: 2;`
        }
    },
    fall_over: {
        group: "exciting",
        frame: ({ p, out, box }) => {
            if (!out) return beneath(p, box)
            return `transform: ${camera(box)} translateY(50%) rotateX(${deg(90 * p)}) translateY(-50%);${opacity((1 - p) * 10)}z-index: 2;`
        }
    },
    crush: {
        group: "exciting",
        frame: ({ p, out, box }) => {
            if (!out) return beneath(p, box)
            const size = Math.max(0, 1 - p)
            return `transform: rotate(${deg(p * -35)}) skew(${deg(p * 25)}, ${deg(p * -15)}) scale(${round(size)}, ${round(size ** 1.6)});z-index: 2;`
        }
    },
    airplane: {
        group: "exciting",
        frame: ({ p, out, box }) => {
            if (!out) return beneath(p, box)
            const fold = clamp(p / 0.5)
            const fly = clamp((p - 0.4) / 0.6) ** 2
            const wing = `clip-path: polygon(${points([
                [0, fold * 45],
                [100, 0],
                [100 - fold * 35, 100],
                [fold * 40, 100 - fold * 35]
            ])});`
            return `${wing}transform: ${move(fly * 90, fly * -90)} rotate(${deg(fold * -8 - fly * 12)}) scale(${round(1 - fold * 0.65)});z-index: 2;`
        }
    },

    // DYNAMIC CONTENT

    pan: {
        group: "dynamic",
        variants: SIDES,
        contentOnly: true,
        frame: (data) => `transform: ${pushing(data)};`
    },
    ferris: {
        group: "dynamic",
        variants: LEFT_RIGHT,
        contentOnly: true,
        frame: ({ p, out, variant }) => {
            const [x] = moveOf(variant)
            const angle = (out ? p : p - 1) * 50 * x
            return `transform: translateY(250%) rotate(${deg(angle)}) translateY(-250%);${opacity((out ? 1 - p : p) * 4)}`
        }
    },
    conveyor: {
        group: "dynamic",
        variants: LEFT_RIGHT,
        contentOnly: true,
        frame: (data) => {
            const [x] = moveOf(data.variant)
            const distance = data.out ? data.p : data.p - 1
            return `transform: ${camera(data.box)} ${pushing(data, 110)} rotateY(${deg(distance * 55 * x)});`
        }
    },
    rotate: {
        group: "dynamic",
        variants: SIDES,
        contentOnly: true,
        frame: ({ p, out, variant, box }) => {
            const half = (isVertical(variant) ? box.height : box.width) / 2
            const angle = out ? -90 * p : 90 * (1 - p)
            return `transform: ${camera(box)} translateZ(${px(-half)}) ${turn(variant, angle)} translateZ(${px(half)});${opacity((out ? 1 - p : p) * 3)}`
        }
    },
    fly_through: {
        group: "dynamic",
        variants: IN_OUT,
        contentOnly: true,
        frame: (data) => zooming(data, 4)
    }
}

// transitions that were there before, for a whole slide (they follow a slide that was shown with an effect)
const basicFrames: Partial<Record<TransitionType, (data: FrameData) => string>> = {
    fade: ({ p, out, box }) => (out ? `${opacity(box.solid ? 1 : 1 - p)}z-index: 1;` : `${opacity(p)}z-index: 2;`),
    blur: ({ p, out }) => `${opacity(out ? 1 - p : p)}filter: blur(${px((out ? clamp(p) : clamp(1 - p)) * 5)});`,
    scale: ({ p, out }) => `${opacity(out ? 1 - p : p)}transform: scale(${round(Math.max(0, out ? 1 - p : p))});`,
    spin: ({ p, out }) => `${opacity(out ? 1 - p : p)}transform: rotate(${deg((out ? 1 - p : p) * 360)});`,
    slide: ({ p, out, variant }) => {
        const [x, y] = MOVES[variant] || MOVES.left_right
        const distance = (out ? -p : p - 1) * 100
        return `transform: ${move(x * distance, y * distance)};`
    }
}

// ----- USE -----

/** steps of the mask image, one under another */
export const MASK_STEPS = 40

export const isSlideEffect = (type: string | undefined) => !!type && !!slideEffects[type as TransitionType]

export function getEffectVariant(type: TransitionType, custom: any): string {
    const chosen = custom?.direction || ""
    const variants = slideEffects[type]?.variants
    if (!variants) return chosen
    return variants.includes(chosen) ? chosen : variants[0]
}

/** @param progress eased progress, it can be a bit under 0 or over 1 */
export function getEffectFrame(type: TransitionType, progress: number, role: EffectRole, custom: any, box: EffectBox, part?: number): string {
    const effect = slideEffects[type]

    if (effect?.order) {
        const step = Math.round(clamp(progress) * (MASK_STEPS - 1))
        return `mask-position: 0% ${pct((step / (MASK_STEPS - 1)) * 100)};`
    }

    const frame = effect?.frame || basicFrames[type]
    if (!frame) return role === "out" ? "opacity: 0;" : ""

    // only moving effects may swing over their end, a mask or opacity can't
    return frame({ p: progress, out: role === "out", variant: getEffectVariant(type, custom), box, part })
}
