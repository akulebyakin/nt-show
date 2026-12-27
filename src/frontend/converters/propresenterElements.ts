// The boxes of a ProPresenter 7 slide: position, shape, fill, outline and pictures -> NT Show items.

import type { Item, Line } from "../../types/Show"
import { pro7ColorToCss } from "./propresenterStyle"

const SLIDE_WIDTH = 1920
const SLIDE_HEIGHT = 1080

/** how a slide of another size fits into the 1920x1080 of NT Show */
export interface SlideFit {
    scale: number
    left: number
    top: number
}

export interface ProElement {
    element: any // rv.data.Graphics.Element
    media: string // path of the picture or video that fills the element
    isVideo: boolean
}

export function getSlideFit(size: { width?: number; height?: number } | undefined): SlideFit {
    if (!size?.width || !size?.height) return { scale: 1, left: 0, top: 0 }
    const scale = Math.min(SLIDE_WIDTH / size.width, SLIDE_HEIGHT / size.height)
    return { scale, left: (SLIDE_WIDTH - size.width * scale) / 2, top: (SLIDE_HEIGHT - size.height * scale) / 2 }
}

const round = (value: number) => Number(value.toFixed(2))

/** Pro7 leaves out values that are 0 (e.g. a box at the left edge has no "x") */
function getBounds(element: any, fit: SlideFit) {
    const { origin = {}, size = {} } = element.bounds || {}
    if (!size.width || !size.height) return null
    return {
        left: round((origin.x || 0) * fit.scale + fit.left),
        top: round((origin.y || 0) * fit.scale + fit.top),
        width: round(size.width * fit.scale),
        height: round(size.height * fit.scale)
    }
}

function getPositionStyle(element: any, fit: SlideFit, defaultStyle: string): string {
    const bounds = getBounds(element, fit)
    if (!bounds) return defaultStyle

    let style = `left:${bounds.left}px;top:${bounds.top}px;width:${bounds.width}px;height:${bounds.height}px;`
    if (element.rotation) style += `transform:rotate(${round(element.rotation)}deg);`
    // no value means that the file doesn't say it, ProPresenter always writes the opacity
    if (element.opacity < 1) style += `opacity:${round(element.opacity)};`
    return style
}

function getFillCss(element: any): string {
    const fill = element.fill
    if (!fill?.enable) return ""
    if (fill.color) return pro7ColorToCss(fill.color)

    const stops: any[] = fill.gradient?.stops || []
    if (stops.length < 2) return stops.length ? pro7ColorToCss(stops[0].color) : ""
    const colors = stops.map((stop) => `${pro7ColorToCss(stop.color || {})} ${Math.round((stop.position || 0) * 100)}%`).join(", ")
    return fill.gradient.type === "TYPE_RADIAL" ? `radial-gradient(${colors})` : `linear-gradient(${Math.round(90 - (fill.gradient.angle || 0))}deg, ${colors})`
}

function getStroke(element: any, fit: SlideFit) {
    const stroke = element.stroke
    if (!stroke?.enable || !stroke.width) return null
    const dashes: Record<string, string> = { STYLE_SQUARE_DASH: "dotted", STYLE_SHORT_DASH: "dashed", STYLE_LONG_DASH: "dashed" }
    return { width: Math.max(1, round(stroke.width * fit.scale)), color: pro7ColorToCss(stroke.color || {}), style: dashes[stroke.style] || "solid" }
}

const CSS_SHAPES = [undefined, "TYPE_UNKNOWN", "TYPE_RECTANGLE", "TYPE_ROUNDED_RECTANGLE", "TYPE_ELLIPSE"]

function getCornerStyle(element: any, fit: SlideFit): string {
    const shape = element.path?.shape || {}
    if (shape.type === "TYPE_ELLIPSE") return "border-radius:50%;"
    const roundness = shape.type === "TYPE_ROUNDED_RECTANGLE" ? shape.roundedRectangle?.roundness || 0 : 0
    const bounds = getBounds(element, fit)
    if (!roundness || !bounds) return ""
    return `border-radius:${round((Math.min(1, roundness) * Math.min(bounds.width, bounds.height)) / 2)}px;`
}

// triangles, stars, arrows and free forms are drawn from their points (0-1 of the box)
function getShapeSvg(element: any, fit: SlideFit): string {
    const points: any[] = element.path?.points || []
    const bounds = getBounds(element, fit)
    if (CSS_SHAPES.includes(element.path?.shape?.type) || points.length < 3 || !bounds) return ""

    const fill = getFillCss(element)
    const stroke = getStroke(element, fit)
    if (!fill && !stroke) return ""

    const at = (point: any) => `${round((point?.x || 0) * bounds.width)} ${round((point?.y || 0) * bounds.height)}`
    let d = `M ${at(points[0].point)}`
    points.forEach((point, i) => {
        const next = points[(i + 1) % points.length]
        if (i === points.length - 1 && !element.path.closed) return
        d += point.curved || next.curved ? ` C ${at(point.q1 || point.point)} ${at(next.q0 || next.point)} ${at(next.point)}` : ` L ${at(next.point)}`
    })
    if (element.path.closed) d += " Z"

    // svg has no css gradients: use the first color
    const svgFill = fill.includes("gradient") ? pro7ColorToCss(element.fill.gradient.stops[0].color || {}) : fill || "none"
    const outline = stroke ? ` stroke="${stroke.color}" stroke-width="${stroke.width}"` : ""
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bounds.width} ${bounds.height}" preserveAspectRatio="none" style="position: absolute; width: 100%; height: 100%; overflow: visible;"><path fill="${svgFill}"${outline} d="${d}"></path></svg>`
}

function getBoxStyle(element: any, fit: SlideFit): string {
    const fill = getFillCss(element)
    const stroke = getStroke(element, fit)

    let style = ""
    if (fill) style += fill.includes("gradient") ? `background:${fill};` : `background-color:${fill};`
    if (stroke) style += `border:${stroke.width}px ${stroke.style} ${stroke.color};`
    if (style) style += getCornerStyle(element, fit)
    return style
}

function getPadding(element: any, fit: SlideFit): string {
    const margins = element.text?.margins || {}
    const sides = [margins.top, margins.right, margins.bottom, margins.left].map((value) => round((value || 0) * fit.scale))
    return sides.some(Boolean) ? `padding:${sides.map((value) => `${value}px`).join(" ")};` : ""
}

const MEDIA_FIT: Record<string, string> = { SCALE_BEHAVIOR_FILL: "cover", SCALE_BEHAVIOR_STRETCH: "fill" }

function createMediaItem({ element, media, isVideo }: ProElement, fit: SlideFit, defaultStyle: string): Item {
    const fill = element.fill.media
    const properties = fill.video || fill.image || {}
    const drawing = properties.drawing || {}

    const corners = getCornerStyle(element, fit)
    const item: Item = {
        type: "media",
        src: media,
        fit: MEDIA_FIT[drawing.scaleBehavior] || "contain",
        style: getPositionStyle(element, fit, defaultStyle) + (corners ? `${corners}overflow:hidden;` : "")
    }
    if (drawing.flippedHorizontally) item.flipped = true
    if (drawing.flippedVertically) item.flippedY = true
    if (isVideo) item.loop = (properties.transport?.playbackBehavior || "PLAYBACK_BEHAVIOR_STOP") !== "PLAYBACK_BEHAVIOR_STOP"
    return item
}

/** a text box without text and color */
export function isBlankItem(item: Item): boolean {
    return (item.type || "text") === "text" && !/background|border/.test(item.style) && (item.lines || []).every((line) => line.text.every(({ value }) => !value))
}

/** an element can be text, a shape, a picture, or a picture or shape with text on top */
export function convertElement(proElement: ProElement, fit: SlideFit, defaultStyle: string, getText: () => Partial<Item> & { lines: Line[] }): Item[] {
    const { element, media } = proElement
    if (element.hidden) return []

    const items: Item[] = []
    const position = getPositionStyle(element, fit, defaultStyle)
    if (media) items.push(createMediaItem(proElement, fit, defaultStyle))

    const svg = media ? "" : getShapeSvg(element, fit)
    if (svg) items.push({ type: "icon", customSvg: svg, style: position })

    const text = getText()
    const hasText = text.lines.some((line) => line.text.some(({ value }) => value))
    if (hasText || !items.length) items.push({ ...text, style: position + (items.length ? "" : getBoxStyle(element, fit)) + getPadding(element, fit) })
    return items
}
