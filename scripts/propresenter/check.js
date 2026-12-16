// Checks ProPresenter 7 files against NT Show's .pro support.
// Usage (after `npm run build:electron:dev`): node scripts/propresenter/check.js <folder or .pro files...> [--out <folder>]
// For every .pro file it decodes the document, rebuilds it as an NT Show song, exports it back to .pro
// and compares groups, slides, arrangements and text. With --out the re-exported files are written there
// so they can be opened in ProPresenter. Prints a summary only (no song text), plus a JSON report.

const fs = require("fs")
const path = require("path")

const build = path.join(__dirname, "..", "..", "build", "electron", "data", "propresenter")
if (!fs.existsSync(path.join(build, "proEncode.js"))) {
    console.error("Run `npm run build:electron:dev` first.")
    process.exit(1)
}
const { decodePro, encodeShowToPro } = require(path.join(build, "proEncode.js"))
const PROTO = path.join(__dirname, "..", "..", "public", "proto", "presentation.proto")

const args = process.argv.slice(2)
const outIndex = args.indexOf("--out")
const outDir = outIndex >= 0 ? args[outIndex + 1] : ""
const inputs = outIndex >= 0 ? args.filter((a, i) => i !== outIndex && i !== outIndex + 1) : args
if (!inputs.length) {
    console.error("Usage: node scripts/propresenter/check.js <folder or files> [--out <folder>]")
    process.exit(1)
}

function collect(p, list = []) {
    const stat = fs.statSync(p)
    if (stat.isDirectory()) fs.readdirSync(p).forEach((name) => !name.startsWith(".") && collect(path.join(p, name), list))
    else if (p.toLowerCase().endsWith(".pro")) list.push(p)
    return list
}

// remove a "{\\keyword ...}" group including nested groups
function stripGroups(s, keywords) {
    for (const keyword of keywords) {
        let index
        while ((index = s.search(new RegExp("\\{\\\\(\\*\\\\)?" + keyword + "\\b"))) >= 0) {
            let depth = 0
            let end = index
            for (; end < s.length; end++) {
                if (s[end] === "\\") {
                    end++
                    continue
                }
                if (s[end] === "{") depth++
                else if (s[end] === "}" && --depth === 0) break
            }
            s = s.slice(0, index) + s.slice(end + 1)
        }
    }
    return s
}

function rtfToText(rtf) {
    if (!rtf) return ""
    const codepage = (rtf.match(/\\ansicpg(\d+)/) || [])[1] || "1252"
    let decoder
    try {
        decoder = new TextDecoder("windows-" + codepage)
    } catch {
        decoder = new TextDecoder("windows-1252")
    }

    let s = stripGroups(rtf, ["fonttbl", "colortbl", "expandedcolortbl", "stylesheet", "info", "listtable", "listoverridetable"])
    s = s.replace(/\\\\/g, "\u0001").replace(/\\\{/g, "\u0002").replace(/\\\}/g, "\u0003")
    // \ucN: how many fallback characters follow each \uN (default 1), they must be skipped like a real RTF reader does
    const uc = Number((s.match(/\\uc(\d)/) || [])[1] ?? 1)
    const fallback = uc ? `(?:\\\\'[0-9a-f]{2}|[^\\\\{}]){0,${uc}}` : ""
    s = s.replace(/\\uc\d ?/g, "")
    s = s.replace(new RegExp(`\\\\u(-?\\d+) ?${fallback}`, "gi"), (_m, n) => {
        const code = Number(n) < 0 ? Number(n) + 0x10000 : Number(n)
        return code === 8232 ? "\n" : String.fromCharCode(code)
    })
    s = s.replace(/\\tab\b ?/g, "\t")
    s = s.replace(/(?:\\'[0-9a-f]{2})+/gi, (m) =>
        decoder.decode(
            Uint8Array.from(
                m
                    .split("\\'")
                    .filter(Boolean)
                    .map((h) => parseInt(h, 16))
            )
        )
    )
    s = s.replace(/\\par[d]?\b ?|\\\n|\\line ?/g, (m) => (m.startsWith("\\pard") ? "" : "\n"))
    s = s.replace(/\{\\\*\\[^{}]*\}/g, "")
    s = s.replace(/\\[a-zA-Z]+-?\d* ?/g, "")
    s = s
        .replace(/[{}]/g, "")
        .replace(/\u0001/g, "\\")
        .replace(/\u0002/g, "{")
        .replace(/\u0003/g, "}")
    return s
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .join("\n")
}

function colorToCSS(c) {
    if (!c) return null
    const v = (x) => Math.round((x || 0) * 255)
    return `rgb(${v(c.red)} ${v(c.green)} ${v(c.blue)} / ${c.alpha ?? 1})`
}

function rtfOf(element) {
    const data = element?.text?.rtfData
    return data ? Buffer.from(data, "base64").toString("utf8") : ""
}

// ProPresenter document -> NT Show (FreeShow) show object
function proToShow(doc) {
    const slides = {}
    const media = {}
    const cueById = {}
    ;(doc.cues || []).forEach((cue) => (cueById[cue.uuid?.string] = cue))

    // media of each cue, the way the app imports it: one background (image/video) and sounds
    const toPath = (url) => (url?.absoluteString?.startsWith("file://") ? decodeURIComponent(url.absoluteString.slice(7)) : url?.absoluteString || "")
    const kindOf = (el) => (el.audio ? "audio" : el.image ? "image" : el.video ? "video" : /\.(mp3|wav|m4a|aac|flac|ogg|aiff?)$/i.test(toPath(el.url)) ? "audio" : /\.(jpe?g|png|gif|bmp|webp|tiff?|heic)$/i.test(toPath(el.url)) ? "image" : "video")
    const mediaIds = new Map()
    const mediaId = (p, kind) => {
        if (!mediaIds.has(p)) {
            const id = "m" + mediaIds.size
            mediaIds.set(p, id)
            media[id] = { path: p, type: kind }
        }
        return mediaIds.get(p)
    }
    const layoutDataOf = (cue) => {
        const data = {}
        const actions = (cue.actions || []).filter((a) => a.media?.element?.url && a.isEnabled !== false)
        const visual = actions.find((a) => kindOf(a.media.element) !== "audio")
        if (visual) data.background = mediaId(toPath(visual.media.element.url), kindOf(visual.media.element))
        const audio = actions.filter((a) => kindOf(a.media.element) === "audio").map((a) => mediaId(toPath(a.media.element.url), "audio"))
        if (audio.length) data.audio = audio
        return data
    }
    const groupLayoutData = {}

    const groupParent = {}
    ;(doc.cueGroups || []).forEach((cg, gi) => {
        const ids = (cg.cueIdentifiers || []).map((u) => u.string).filter((id) => cueById[id])
        if (!ids.length) return
        const parentId = "g" + gi
        groupParent[cg.group?.uuid?.string] = parentId
        ids.forEach((cueId, i) => {
            const cue = cueById[cueId]
            const base = cue.actions?.find((a) => a.slide?.presentation)?.slide?.presentation?.baseSlide || {}
            // images placed on the slide
            const imageItems = (base.elements || [])
                .map((e) => e.element)
                .filter((e) => e?.fill?.media?.url && e.fill.enable !== false)
                .map((e) => ({ type: "media", src: toPath(e.fill.media.url), style: "" }))
            const items = (base.elements || [])
                .map((e) => e.element)
                .filter((e) => e?.text?.rtfData)
                .map((e) => {
                    const font = e.text.attributes?.font || {}
                    const color = colorToCSS(e.text.attributes?.textSolidFill) || "#ffffff"
                    const family = (font.family || font.name || "").replace(/-.*$/, "")
                    const style = `font-size:${font.size || 100}px;font-family:${family};color:${color};${font.bold ? "font-weight:700;" : ""}${font.italic ? "font-style:italic;" : ""}`
                    const b = e.bounds || {}
                    return {
                        style: `left:${b.origin?.x || 0}px;top:${b.origin?.y || 0}px;width:${b.size?.width || 1920}px;height:${b.size?.height || 1080}px;`,
                        lines: rtfToText(rtfOf(e))
                            .split("\n")
                            .map((value) => ({ align: "text-align: center;", text: [{ value, style }] }))
                    }
                })
            const id = i === 0 ? parentId : `${parentId}_${i}`
            slides[id] = { group: i === 0 ? cg.group?.name || "" : null, color: i === 0 ? colorToCSS(cg.group?.color) : null, settings: { resolution: base.size }, notes: "", items: [...imageItems, ...items] }
            if (i > 0) (slides[parentId].children ||= []).push(id)
            const data = layoutDataOf(cue)
            if (i === 0) groupLayoutData[parentId] = { ...data }
            else if (Object.keys(data).length) ((groupLayoutData[parentId] ||= {}).children ||= {})[id] = data
        })
    })

    const layouts = {}
    const allGroupIds = (doc.cueGroups || []).map((g) => g.group?.uuid)
    const arrangements = doc.arrangements?.length ? [...doc.arrangements] : [{ name: "", groupIdentifiers: allGroupIds }]
    // like the app: groups that no arrangement uses but that carry media go into an extra "all groups" layout
    const used = new Set(arrangements.flatMap((a) => (a.groupIdentifiers || []).map((u) => u?.string)))
    const hasMedia = (d) => !!(d && (d.background || d.audio?.length || (d.children && Object.keys(d.children).length)))
    const unusedWithData = allGroupIds.some((u) => !used.has(u?.string) && hasMedia(groupLayoutData[groupParent[u?.string]]))
    if (unusedWithData) arrangements.push({ name: "All groups", allGroups: true, groupIdentifiers: allGroupIds })
    arrangements.forEach((arr, i) => {
        layouts["l" + i] = {
            name: arr.name || "",
            ...(arr.allGroups ? { allGroups: true } : {}),
            notes: "",
            slides: (arr.groupIdentifiers || [])
                .map((u) => groupParent[u?.string])
                .filter(Boolean)
                .map((id) => ({ id, ...(groupLayoutData[id] || {}) }))
        }
    })

    return {
        name: doc.name || "",
        category: null,
        settings: { activeLayout: "l0", template: null },
        timestamps: { created: Date.now(), modified: null, used: null },
        meta: { title: doc.ccli?.songTitle, author: doc.ccli?.author, CCLI: doc.ccli?.songNumber ? String(doc.ccli.songNumber) : "" },
        slides,
        layouts,
        media
    }
}

function summarize(doc) {
    const groups = (doc.cueGroups || []).map((g) => ({ name: g.group?.name || "", cues: (g.cueIdentifiers || []).length }))
    const texts = []
    const fonts = new Set()
    let mediaActions = 0
    const elementKinds = {}
    // compare slides in group order: ProPresenter does not keep `cues` in group order
    const cueById = new Map((doc.cues || []).map((c) => [c.uuid?.string, c]))
    const ordered = []
    ;(doc.cueGroups || []).forEach((g) => (g.cueIdentifiers || []).forEach((id) => cueById.has(id.string) && ordered.push(cueById.get(id.string))))
    ;(doc.cues || []).forEach((c) => !ordered.includes(c) && ordered.push(c))
    const mediaKinds = {}
    ordered.forEach((cue) => {
        cue.actions?.forEach((a) => {
            if (a.media) {
                mediaActions++
                const el = a.media.element || {}
                const kind = el.audio ? "audio" : el.image ? "image" : el.video ? "video" : "other"
                mediaKinds[kind] = (mediaKinds[kind] || 0) + 1
            }
            a.slide?.presentation?.baseSlide?.elements?.forEach((e) => {
                const el = e.element || {}
                // an element can hold both a slide image (fill) and text: count each
                const kinds = []
                if (el.text?.rtfData) kinds.push("text")
                if (el.fill?.media && el.fill.enable !== false) kinds.push("media")
                else if (el.fill && !el.text?.rtfData) kinds.push("shape")
                if (!kinds.length) kinds.push("other")
                kinds.forEach((kind) => (elementKinds[kind] = (elementKinds[kind] || 0) + 1))
                if (el.text?.attributes?.font?.name) fonts.add(el.text.attributes.font.name)
                if (el.text?.rtfData) texts.push(rtfToText(rtfOf(el)))
            })
        })
    })
    return { groups, cues: (doc.cues || []).length, arrangements: (doc.arrangements || []).map((a) => ({ name: a.name, groups: (a.groupIdentifiers || []).length })), fonts: [...fonts], mediaActions, mediaKinds, elementKinds, texts }
}

;(async () => {
    const files = inputs.flatMap((p) => collect(path.resolve(p)))
    if (outDir) fs.mkdirSync(outDir, { recursive: true })
    const report = []
    const usedNames = new Set()

    for (const file of files) {
        // two inputs can share a file name (e.g. the same song in two folders): never overwrite
        // compare like macOS does: NFC-normalized and case-insensitive
        const key = (n) => n.normalize("NFC").toLowerCase()
        let name = path.basename(file)
        for (let i = 2; usedNames.has(key(name)); i++) name = path.basename(file, ".pro") + ` (${i}).pro`
        usedNames.add(key(name))
        const entry = { file: name, ok: false, problems: [] }
        try {
            const original = await decodePro(fs.readFileSync(file), PROTO)
            const a = summarize(original)
            const show = proToShow(original)
            const buffer = await encodeShowToPro(show, name, PROTO)
            const again = await decodePro(buffer, PROTO)
            const b = summarize(again)

            if (outDir) fs.writeFileSync(path.join(outDir, name), buffer)

            const groupNames = (s) =>
                s.groups
                    .filter((g) => g.cues)
                    .map((g) => g.name)
                    .join(" | ")
            if (groupNames(a) !== groupNames(b)) entry.problems.push("group names differ")
            const cueCount = (s) => s.groups.reduce((n, g) => n + g.cues, 0)
            if (cueCount(a) !== cueCount(b)) entry.problems.push(`slides in groups ${cueCount(a)} -> ${cueCount(b)}`)
            // a presentation without arrangements gets one on export: that is expected
            const arrangementsOk = a.arrangements.length === b.arrangements.length || (a.arrangements.length === 0 && b.arrangements.length === 1)
            if (!arrangementsOk) entry.problems.push(`arrangements ${a.arrangements.length} -> ${b.arrangements.length}`)
            const kindsA = JSON.stringify(Object.entries(a.mediaKinds).sort())
            const kindsB = JSON.stringify(Object.entries(b.mediaKinds).sort())
            if (kindsA !== kindsB) entry.problems.push(`media ${kindsA} -> ${kindsB}`)
            if ((a.elementKinds.media || 0) !== (b.elementKinds.media || 0)) entry.problems.push(`slide images ${a.elementKinds.media || 0} -> ${b.elementKinds.media || 0}`)
            const textA = a.texts.join("\n").replace(/\s+/g, " ").trim()
            const textB = b.texts.join("\n").replace(/\s+/g, " ").trim()
            if (textA !== textB) entry.problems.push("text differs")

            Object.assign(entry, {
                ok: !entry.problems.length,
                name: original.name,
                groups: a.groups.length,
                slides: a.cues,
                arrangements: a.arrangements.length,
                fonts: a.fonts,
                mediaActions: a.mediaActions,
                elementKinds: a.elementKinds,
                appVersion: original.applicationInfo?.applicationVersion
            })
            if (textA !== textB) {
                const wa = textA.split(" "),
                    wb = textB.split(" ")
                const i = wa.findIndex((w, k) => w !== wb[k])
                entry.firstTextDifference = { at: i, original: wa.slice(Math.max(0, i - 3), i + 4).join(" "), exported: wb.slice(Math.max(0, i - 3), i + 4).join(" ") }
            }
        } catch (err) {
            entry.problems.push("error: " + (err?.message || String(err)))
        }
        report.push(entry)
        console.log(`${entry.ok ? "OK  " : "FAIL"} ${name}${entry.problems.length ? "  -> " + entry.problems.join("; ") : ""}`)
    }

    const ok = report.filter((r) => r.ok).length
    console.log(`\n${ok}/${report.length} files round-trip cleanly`)
    const fonts = [...new Set(report.flatMap((r) => r.fonts || []))]
    console.log("Fonts used:", fonts.join(", ") || "-")
    const reportPath = path.join(outDir || process.cwd(), "propresenter-check.json")
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))
    console.log("Report:", reportPath)
})()
