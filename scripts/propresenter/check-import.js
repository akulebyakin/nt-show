// Checks how NT Show reads ProPresenter 7 files on this computer, without importing anything:
// for every .pro: how many media files it uses and how many of them are found here;
// for every .proPlaylist: how many songs are found (in the playlist or in the library) and their media.
// No lyrics are printed.
//
// Usage: npm run build:electron:dev && node scripts/propresenter/check-import.js <folder|file>... [--json report.json]

const fs = require("fs")
const path = require("path")

const build = path.join(__dirname, "..", "..", "build", "electron", "data", "propresenter")
if (!fs.existsSync(path.join(build, "proImport.js"))) {
    console.error("Run `npm run build:electron:dev` first.")
    process.exit(1)
}
const { readProPresentation, readProPlaylist } = require(path.join(build, "proImport.js"))
const PROTO_DIR = path.join(__dirname, "..", "..", "public", "proto")

const args = process.argv.slice(2)
const jsonIndex = args.indexOf("--json")
const jsonPath = jsonIndex >= 0 ? args[jsonIndex + 1] : ""
const inputs = jsonIndex >= 0 ? args.filter((a, i) => i !== jsonIndex && i !== jsonIndex + 1) : args
if (!inputs.length) {
    console.error("Usage: node scripts/propresenter/check-import.js <folder|file>... [--json report.json]")
    process.exit(1)
}

function collect(p) {
    const stat = fs.statSync(p)
    if (stat.isFile()) return [p]
    return fs.readdirSync(p).flatMap((name) => (name.startsWith(".") ? [] : collect(path.join(p, name))))
}

// the kind is on the media element (actions carry an empty `audio: {}` for every kind)
const KIND = (element) => (element.audio ? "audio" : element.image ? "image" : element.video ? "video" : "other")
function mediaOf(doc) {
    const list = []
    const walk = (v) => {
        if (!v || typeof v !== "object") return
        if (Array.isArray(v)) return v.forEach(walk)
        if (v.media && v.media.element && v.media.element.url) list.push({ element: v.media.element, kind: KIND(v.media.element) })
        // an image placed on a slide (element fill)
        if (v.fill && v.fill.media && v.fill.media.url && v.fill.enable !== false) list.push({ element: v.fill.media, kind: "slide image" })
        Object.values(v).forEach(walk)
    }
    walk(doc)
    return list
}
const toPath = (url) => {
    if (!url || !url.absoluteString || !url.absoluteString.startsWith("file://")) return ""
    try {
        return decodeURIComponent(url.absoluteString.slice(7))
    } catch {
        return url.absoluteString.slice(7)
    }
}
function mediaStats(doc) {
    const stats = { total: 0, found: 0, byKind: {}, missing: [] }
    for (const media of mediaOf(doc)) {
        const kind = media.kind
        const p = toPath(media.element.url)
        const ok = !!p && fs.existsSync(p)
        stats.total++
        stats.byKind[kind] = stats.byKind[kind] || { total: 0, found: 0 }
        stats.byKind[kind].total++
        if (ok) {
            stats.found++
            stats.byKind[kind].found++
        } else stats.missing.push(path.basename(p || media.element.url.local?.path || "?"))
    }
    return stats
}
const kinds = (s) =>
    Object.entries(s.byKind)
        .map(([k, v]) => `${k} ${v.found}/${v.total}`)
        .join(", ")

;(async () => {
    const files = inputs.flatMap((p) => collect(path.resolve(p)))
    const report = { presentations: [], playlists: [] }
    const totals = { files: 0, withMedia: 0, media: 0, found: 0 }

    for (const file of files.filter((f) => f.toLowerCase().endsWith(".pro"))) {
        try {
            const doc = await readProPresentation(file, undefined, PROTO_DIR)
            const s = mediaStats(doc)
            totals.files++
            if (s.total) totals.withMedia++
            totals.media += s.total
            totals.found += s.found
            report.presentations.push({ file, ...s })
            if (s.total) console.log(`${s.found === s.total ? "OK  " : "MISS"} ${path.basename(file)}  media ${s.found}/${s.total} (${kinds(s)})${s.missing.length ? "  missing: " + [...new Set(s.missing)].slice(0, 3).join(", ") : ""}`)
        } catch (err) {
            console.log(`ERR  ${path.basename(file)}  ${err.message}`)
            report.presentations.push({ file, error: err.message })
        }
    }

    // .proPlaylist exports, and ProPresenter's own Playlists/Library|Media|Audio files
    const isPlaylist = (f) => f.toLowerCase().endsWith(".proplaylist") || (path.basename(path.dirname(f)) === "Playlists" && !path.extname(f))
    for (const file of files.filter(isPlaylist)) {
        try {
            const result = await readProPlaylist(file, PROTO_DIR)
            if (!result) {
                console.log(`ERR  ${path.basename(file)}  no "data" entry`)
                continue
            }
            const items = { header: 0, presentation: 0, cue: 0, placeholder: 0 }
            const walk = (node) => {
                ;(node?.items?.items || []).forEach((i) => Object.keys(items).forEach((k) => i[k] && items[k]++))
                ;(node?.playlists?.playlists || []).forEach(walk)
            }
            walk(result.playlist.rootNode)
            const songMedia = Object.values(result.presentations).map((p) => mediaStats(p.content))
            const cueMedia = mediaStats({ items: result.playlist })
            const media = songMedia.reduce((a, s) => ({ total: a.total + s.total, found: a.found + s.found }), { total: 0, found: 0 })
            const found = Object.keys(result.presentations).length
            const allFound = !result.missing.length && cueMedia.found === cueMedia.total && media.found === media.total
            console.log(`${allFound ? "OK  " : "MISS"} ${path.basename(file)}  songs ${found}/${items.presentation}, headers ${items.header}, media cues ${cueMedia.found}/${cueMedia.total}, song media ${media.found}/${media.total}${result.missing.length ? "  not found: " + result.missing.join(", ") : ""}`)
            report.playlists.push({ file, items, songsFound: found, missing: result.missing, cueMedia, songMedia: media })
        } catch (err) {
            console.log(`ERR  ${path.basename(file)}  ${err.message}`)
            report.playlists.push({ file, error: err.message })
        }
    }

    console.log(`\n${totals.files} .pro files, ${totals.withMedia} with media: ${totals.found}/${totals.media} media files found`)
    console.log(`${report.playlists.length} playlists`)
    if (jsonPath) fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2))
})()
