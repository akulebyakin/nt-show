// Slide transitions of PowerPoint and ProPresenter files -> the transitions NT Show has.
// Both programs have dozens of effects. Moving ones become "slide" with the same direction, zooming ones "scale",
// turning ones "spin", and everything else a fade of the same length.

import type { Transition, TransitionType } from "../../types/Show"

type Direction = "left_right" | "right_left" | "top_bottom" | "bottom_top"

const MIN_DURATION = 100
const MAX_DURATION = 5000

function createTransition(type: TransitionType, duration: number, direction?: Direction): Transition {
    // a hard cut is set on purpose, so it has to win over the default transition
    if (type === "none") return { type, duration: 0, easing: "linear" }

    const transition: Transition = { type, duration: Math.round(Math.min(MAX_DURATION, Math.max(MIN_DURATION, duration))), easing: "sine" }
    if (type === "slide") transition.custom = { direction: direction || "right_left" }
    return transition
}

// ----- PowerPoint -----

// the parsed XML keeps the order of the tags: [{ "p:fade": [...children], ":@": { attribute: value } }]
type XMLNode = { [key: string]: any }

const PPT_SPEED: Record<string, number> = { slow: 1000, med: 750, fast: 500 }
const PPT_MOVING = new Set(["push", "wipe", "cover", "pull", "strips", "pan", "gallery", "conveyor", "ferris", "prism", "flip", "switch", "reveal", "flythrough", "warp"])
const PPT_SCALING = new Set(["zoom", "circle", "diamond", "plus", "box"])
const PPT_TURNING = new Set(["newsflash", "vortex"])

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

// "l" means that the new slide moves to the left, so it comes from the right
function pptDirection(dir = "l"): Direction {
    if (dir === "r") return "left_right"
    if (dir === "u") return "bottom_top"
    if (dir === "d") return "top_bottom"
    // diagonal ("lu", "rd") moves mostly sideways
    return dir.startsWith("r") ? "left_right" : "right_left"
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
    if (PPT_MOVING.has(name)) return createTransition("slide", duration, pptDirection(effect[":@"]?.dir))
    if (PPT_SCALING.has(name)) return createTransition("scale", duration)
    if (PPT_TURNING.has(name)) return createTransition("spin", duration)
    return createTransition("fade", duration)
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

    if (/push|slide|wipe|move|cover|reveal|swap|cube|flip|door/.test(name)) return createTransition("slide", duration, direction)
    if (/zoom|scale|iris|circle/.test(name)) return createTransition("scale", duration)
    if (/spin|rotat|swirl|twirl/.test(name)) return createTransition("spin", duration)
    if (/blur/.test(name)) return createTransition("blur", duration)
    return createTransition("fade", duration)
}
