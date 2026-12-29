// Slide transitions of PowerPoint and ProPresenter files -> the transitions NT Show has.
// Most effects of PowerPoint have the same one here (slideEffects.ts), with the same direction and length.
// The few that don't get the closest one, and an unknown effect becomes a fade.

import type { Transition, TransitionType } from "../../types/Show"

type Direction = "left_right" | "right_left" | "top_bottom" | "bottom_top"
type Effect = [type: TransitionType, variant?: string]

const MIN_DURATION = 100
const MAX_DURATION = 5000

function createTransition(type: TransitionType, duration: number, direction?: string): Transition {
    // a hard cut is set on purpose, so it has to win over the default transition
    if (type === "none") return { type, duration: 0, easing: "linear" }

    const transition: Transition = { type, duration: Math.round(Math.min(MAX_DURATION, Math.max(MIN_DURATION, duration))), easing: "sine" }
    if (direction) transition.custom = { direction }
    return transition
}

// ----- PowerPoint -----

// the parsed XML keeps the order of the tags: [{ "p:fade": [...children], ":@": { attribute: value } }]
type XMLNode = { [key: string]: any }

const PPT_SPEED: Record<string, number> = { slow: 1000, med: 750, fast: 500 }
const tagOf = (node: XMLNode) => Object.keys(node || {}).find((key) => key !== ":@" && key !== "#text") || ""
const localName = (tag: string) => tag.slice(tag.indexOf(":") + 1)

function findTransitionNode(nodes: XMLNode[]): XMLNode | null {
    if (!Array.isArray(nodes)) return null
    for (const node of nodes) {
        const tag = tagOf(node)
        if (tag === "p:transition") return node
        // newer effects are wrapped: the first choice has the real effect, the fallback an older one
        if (["mc:AlternateContent", "mc:Choice", "mc:Fallback"].includes(tag)) {
            const found = findTransitionNode(node[tag])
            if (found) return found
        }
    }
    return null
}

type Attributes = { [key: string]: string | undefined }

const PPT_CORNERS: Record<string, string> = { lu: "to_top_left", ru: "to_top_right", ld: "to_bottom_left", rd: "to_bottom_right" }

// "l" means that the new slide moves to the left, so it comes from the right
function pptSide(dir = "l"): Direction {
    if (dir === "u") return "bottom_top"
    if (dir === "d") return "top_bottom"
    return dir.startsWith("r") ? "left_right" : "right_left"
}
const pptSideOrCorner = (dir = "l") => PPT_CORNERS[dir] || pptSide(dir)
const pptLeftRight = (dir = "l") => (dir.startsWith("r") ? "left_right" : "right_left")
const pptLine = (dir = "horz") => (dir === "vert" ? "vertical" : "horizontal")
const pptInOut = (dir: string | undefined, normal: "in" | "out") => (dir === "in" || dir === "out" ? dir : normal)
const isOn = (value: string | undefined) => value === "1" || value === "true"

function pptWheel(spokes: string | undefined, normal: number) {
    const count = Number(spokes) || normal
    if (count <= 1) return "clockwise"
    return `wheel_${count > 4 ? 8 : count}`
}

const PPT_EFFECTS: Record<string, (attributes: Attributes) => Effect> = {
    // 2007 and older
    fade: (a) => [isOn(a.thruBlk) ? "fade_black" : "fade"],
    push: (a) => ["push", pptSide(a.dir)],
    wipe: (a) => ["wipe", pptSide(a.dir)],
    strips: (a) => ["wipe", pptSideOrCorner(a.dir || "lu")],
    split: (a) => ["split", `${pptLine(a.orient)}_${pptInOut(a.dir, "out")}`],
    cover: (a) => ["cover", pptSideOrCorner(a.dir)],
    pull: (a) => ["uncover", pptSideOrCorner(a.dir)],
    randomBar: (a) => ["random_bars", pptLine(a.dir)],
    circle: () => ["shape", "circle_out"],
    diamond: () => ["shape", "diamond"],
    plus: () => ["shape", "plus"],
    zoom: (a) => ["shape", `box_${pptInOut(a.dir, "out")}`],
    dissolve: () => ["dissolve"],
    checker: (a) => ["checkerboard", a.dir === "vert" ? "top_bottom" : "left_right"],
    blinds: (a) => ["blinds", pptLine(a.dir)],
    comb: (a) => ["comb", pptLine(a.dir)],
    wheel: (a) => ["clock", pptWheel(a.spokes, 4)],
    wedge: () => ["clock", "wedge"],
    newsflash: () => ["whirl"],

    // 2010
    reveal: (a) => ["reveal", pptLeftRight(a.dir)],
    flash: () => ["flash"],
    wheelReverse: () => ["clock", "counterclockwise"],
    ripple: () => ["ripple"],
    honeycomb: () => ["honeycomb"],
    glitter: (a) => ["glitter", pptSide(a.dir)],
    vortex: () => ["vortex"],
    shred: () => ["dissolve"],
    switch: (a) => ["switch", pptLeftRight(a.dir)],
    flip: (a) => ["flip", pptLeftRight(a.dir)],
    gallery: (a) => ["gallery", pptLeftRight(a.dir)],
    // one element for four effects: Cube, Rotate, Box and Orbit
    prism: (a) => [isOn(a.isContent) ? "rotate" : isOn(a.isInverted) ? "box" : "cube", pptSide(a.dir)],
    doors: (a) => ["doors", pptLine(a.dir)],
    window: (a) => ["doors", pptLine(a.dir)],
    warp: (a) => ["zoom", pptInOut(a.dir, "out")],
    pan: (a) => ["pan", pptSide(a.dir)],
    ferris: (a) => ["ferris", pptLeftRight(a.dir)],
    conveyor: (a) => ["conveyor", pptLeftRight(a.dir)],
    flythrough: (a) => ["fly_through", pptInOut(a.dir, "in")]
}

// 2013 and newer: <p15:prstTrans prst="..."/>
const PPT_PRESETS: Record<string, (attributes: Attributes) => Effect> = {
    fallOver: () => ["fall_over"],
    drape: () => ["curtains"],
    curtains: () => ["curtains"],
    wind: (a) => ["wipe", isOn(a.invX) ? "left_right" : "right_left"],
    prestige: () => ["zoom", "out"],
    fracture: () => ["dissolve"],
    crush: () => ["crush"],
    peelOff: (a) => ["uncover", isOn(a.invX) ? "to_top_right" : "to_top_left"],
    pageCurlDouble: (a) => ["page_turn", isOn(a.invX) ? "left_right" : "right_left"],
    pageCurlSingle: (a) => ["page_turn", isOn(a.invX) ? "left_right" : "right_left"],
    airplane: () => ["airplane"],
    origami: () => ["airplane"]
}

/** @param slideNodes the content of <p:sld>. Returns null when the slide has no transition. */
export function getPowerPointTransition(slideNodes: XMLNode[]): Transition | null {
    const node = findTransitionNode(slideNodes)
    if (!node) return null

    const effect = (node["p:transition"] || []).find((child: XMLNode) => {
        const name = localName(tagOf(child))
        return name && !["sndAc", "extLst"].includes(name)
    })
    // only timings, without an effect
    if (!effect) return null

    const attributes = node[":@"] || {}
    const exactDuration = Number(attributes["p14:dur"])
    const duration = exactDuration > 0 ? exactDuration : PPT_SPEED[attributes.spd] || PPT_SPEED.fast

    const name = localName(tagOf(effect))
    if (name === "cut") return createTransition("none", 0)

    const effectAttributes: Attributes = effect[":@"] || {}
    const find = name === "prstTrans" ? PPT_PRESETS[effectAttributes.prst || ""] : PPT_EFFECTS[name]
    // Morph and Random have nothing alike
    const [type, variant] = find ? find(effectAttributes) : (["fade"] as Effect)
    return createTransition(type, duration, variant)
}

// ----- ProPresenter -----

const PRO_DIRECTIONS: Record<string, Direction> = {
    EFFECT_DIRECTION_LEFT: "right_left",
    EFFECT_DIRECTION_TOP_LEFT: "right_left",
    EFFECT_DIRECTION_BOTTOM_LEFT: "right_left",
    EFFECT_DIRECTION_RIGHT: "left_right",
    EFFECT_DIRECTION_TOP_RIGHT: "left_right",
    EFFECT_DIRECTION_BOTTOM_RIGHT: "left_right",
    EFFECT_DIRECTION_TOP: "bottom_top",
    EFFECT_DIRECTION_BOTTOM: "top_bottom"
}

/** @param transition a decoded rv.data.Transition. Returns null when nothing is set. */
export function getProPresenterTransition(transition: any): Transition | null {
    const effect = transition?.effect
    const name = `${effect?.name || ""} ${effect?.renderId || ""}`.trim().toLowerCase()
    if (!name) return null
    if (/\bcut\b/.test(name)) return createTransition("none", 0)

    const duration = Number(transition.duration || 0) * 1000
    if (!duration) return createTransition("none", 0)

    const variables: any[] = effect.variables || []
    const direction = variables.map((variable) => PRO_DIRECTIONS[variable.direction?.direction]).find(Boolean)

    const isUpDown = direction === "bottom_top" || direction === "top_bottom"
    const side = direction || "right_left"
    const leftRight = isUpDown ? "right_left" : side

    const effects: [RegExp, Effect][] = [
        [/black/, ["fade_black"]],
        [/wipe/, ["wipe", side]],
        [/cube/, ["cube", side]],
        [/flip/, ["flip", side]],
        [/door/, ["doors", "vertical"]],
        [/curtain/, ["curtains"]],
        [/page/, ["page_turn", leftRight]],
        [/uncover|reveal/, ["uncover", side]],
        [/cover|move/, ["cover", side]],
        [/swap/, ["switch", leftRight]],
        [/push|slide/, ["push", side]],
        [/iris|circle/, ["shape", "circle_out"]],
        [/blinds/, ["blinds", isUpDown ? "horizontal" : "vertical"]],
        [/checker/, ["checkerboard"]],
        [/ripple/, ["ripple"]],
        [/zoom|scale/, ["zoom", "in"]],
        [/spin|rotat|swirl|twirl/, ["spin"]],
        [/blur/, ["blur"]]
    ]
    const [type, variant] = effects.find(([words]) => words.test(name))?.[1] || (["fade"] as Effect)
    return createTransition(type, duration, variant)
}
