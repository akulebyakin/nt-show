import type { DrawLine } from "../../../types/Draw"

// Draws painted strokes: smooth curves, evenly spaced dots or lines with depth.

type Point = Exclude<DrawLine, "mouseup">

/** strokes are stored as one list of points, with "mouseup" between them */
export function splitStrokes(lines: DrawLine[]): Point[][] {
    const strokes: Point[][] = [[]]
    lines.forEach((line) => {
        if (line === "mouseup") strokes.push([])
        // the phone remote adds an empty point
        else if (line.size > 0) strokes[strokes.length - 1].push(line)
    })
    return strokes.filter((a) => a.length)
}

export function drawStroke(ctx: CanvasRenderingContext2D, points: Point[]) {
    // the size and color can change in the middle of a stroke
    const runs = splitByStyle(points)

    // all of the depth goes under the line, so it never covers what was just painted
    runs.filter((run) => run[0].threed && !run[0].dots).forEach((run) => drawDepth(ctx, run))
    runs.forEach((run) => (run[0].dots ? drawDots(ctx, run) : drawCurve(ctx, run, run[0].color)))
}

export function splitByStyle(points: Point[]): Point[][] {
    const runs: Point[][] = []
    points.forEach((point) => {
        const run = runs[runs.length - 1]
        const last = run?.[run.length - 1]
        if (last && last.size === point.size && last.color === point.color && !!last.dots === !!point.dots && !!last.threed === !!point.threed) run.push(point)
        // start where the previous part ended, to not leave a gap
        else runs.push(last ? [{ ...point, x: last.x, y: last.y }, point] : [point])
    })
    return runs
}

function drawCurve(ctx: CanvasRenderingContext2D, points: Point[], color: string, offset = 0) {
    const first = points[0]
    const last = points[points.length - 1]

    ctx.strokeStyle = color
    ctx.lineWidth = first.size
    ctx.lineCap = "round"
    ctx.lineJoin = "round"

    ctx.beginPath()
    ctx.moveTo(first.x + offset, first.y + offset)
    // curve through the middle of each segment, the painted points only bend it
    for (let i = 1; i < points.length - 1; i++) {
        const point = points[i]
        const next = points[i + 1]
        ctx.quadraticCurveTo(point.x + offset, point.y + offset, (point.x + next.x) / 2 + offset, (point.y + next.y) / 2 + offset)
    }
    ctx.lineTo(last.x + offset, last.y + offset)
    ctx.stroke()
}

function drawDepth(ctx: CanvasRenderingContext2D, points: Point[]) {
    const size = points[0].size
    const depth = Math.min(60, size * 0.7)
    const step = Math.max(1, size * 0.08)
    const color = darken(ctx, points[0].color)
    for (let offset = depth; offset > 0; offset -= step) drawCurve(ctx, points, color, offset)
}

function drawDots(ctx: CanvasRenderingContext2D, points: Point[]) {
    const { size, color } = points[0]
    ctx.fillStyle = color
    getDots(points, size * 2).forEach(({ x, y }) => {
        ctx.beginPath()
        ctx.arc(x, y, size / 2, 0, Math.PI * 2)
        ctx.fill()
    })
}

/** positions along the line with the same distance between them, no matter how fast it was painted */
export function getDots(points: { x: number; y: number }[], spacing: number) {
    const dots = [{ x: points[0].x, y: points[0].y }]
    let sinceLast = 0
    for (let i = 1; i < points.length; i++) {
        const from = points[i - 1]
        const to = points[i]
        const length = Math.hypot(to.x - from.x, to.y - from.y)
        let position = spacing - sinceLast
        while (position <= length) {
            const part = position / length
            dots.push({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part })
            position += spacing
        }
        sinceLast = length - (position - spacing)
    }
    return dots
}

function darken(ctx: CanvasRenderingContext2D, color: string) {
    // the canvas turns any solid color into #rrggbb
    ctx.fillStyle = "#000000"
    ctx.fillStyle = color
    const rgb = String(ctx.fillStyle).match(/^#(..)(..)(..)$/)
    if (!rgb) return "#000000"
    return `rgb(${rgb
        .slice(1)
        .map((a) => Math.round(parseInt(a, 16) * 0.5))
        .join(", ")})`
}
