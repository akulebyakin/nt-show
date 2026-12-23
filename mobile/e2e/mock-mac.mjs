// A pretend NT Show Mac for automatic checks of the phone app: the same socket.io "REMOTE" channel on port 5510,
// a password, one service with two songs and a picture. It answers the calls the phone makes and logs them.
// node mock-mac.mjs [port]
import { createServer } from "node:http"
import { Server } from "socket.io"

const PORT = Number(process.argv[2]) || 5510
export const PASSWORD = "2468"

function song(id, name, parts) {
    const slides = {}
    const layout = []
    parts.forEach(([group, text], i) => {
        const sid = `${id}_s${i}`
        slides[sid] = {
            group,
            color: null,
            items: [{ type: "text", style: "inset:0px;width:1920px;height:1080px;", lines: text.split("\n").map((line) => ({ align: "", text: [{ value: line, style: "font-size:90px;" }] })) }]
        }
        layout.push({ id: sid })
    })
    return { name, category: "song", settings: { activeLayout: "main", template: null }, meta: {}, slides, layouts: { main: { name: "Основной", slides: layout } }, media: {}, timestamps: { created: Date.now(), modified: null, used: null } }
}

const shows = {
    psalm23: song("psalm23", "Господь — Пастырь мой", [
        ["Куплет 1", "Господь — Пастырь мой\nя ни в чём не буду нуждаться"],
        ["Куплет 2", "Он покоит меня на злачных пажитях\nи водит меня к водам тихим"],
        ["Припев", "Подкрепляет душу мою\nнаправляет меня на стези правды"],
        ["Куплет 3", "Если я пойду и долиною смертной тени\nне убоюсь зла"]
    ]),
    psalm100: song("psalm100", "Воскликните Господу", [
        ["Куплет 1", "Воскликните Господу, вся земля\nслужите Господу с веселием"],
        ["Припев", "Идите пред лице Его\nс восклицанием"],
        ["Куплет 2", "Входите во врата Его со славословием\nво дворы Его с хвалою"]
    ])
}
// an imported PDF: every slide is a picture without words
shows.pdf = song("pdf", "Объявления", [
    [".", ""],
    [".", ""],
    [".", ""]
])
Object.values(shows.pdf.slides).forEach((slide, i) => (slide.items = [{ type: "media", src: `/media/page${i + 1}.png`, fit: "contain", style: "left:0px;top:0px;width:1920px;height:1080px;" }]))
// an imported song: its text box shrinks the text to fit
shows.psalm117 = song("psalm117", "Хвалите Господа", [
    ["Verse 1", "Хвалите Господа, все народы\nпрославляйте Его, все племена"],
    ["Coda", "Ибо велика милость Его к нам\nи истина Господня вовек"]
])
Object.values(shows.psalm117.slides).forEach((slide) => {
    Object.assign(slide, { color: "#5527e8" })
    Object.assign(slide.items[0], { style: "left:100px;top:90px;width:1720px;height:900px;", textFit: "shrinkToFit" })
    slide.items[0].lines.forEach((line) => (line.text[0].style = "font-family: 'Montserrat';font-weight: 600;font-size: 100px;color: #ffffff;"))
})
const project = {
    id: "service",
    name: "Воскресное служение",
    created: Date.now(),
    used: Date.now(),
    shows: [{ id: "psalm23" }, { id: "psalm100" }, { id: "/media/welcome.jpg", type: "image", name: "Приветствие" }, { id: "pdf" }, { id: "psalm117" }]
}

// a PDF that was not opened yet: every slide is only a background (like NT Show imports it)
shows.sermon = song("sermon", "Проповедь", [
    [".", ""],
    [".", ""]
])
Object.values(shows.sermon.slides).forEach((slide) => (slide.items = []))
shows.sermon.layouts.main.slides.forEach((slide, i) => {
    slide.background = `bg${i}`
    shows.sermon.media[`bg${i}`] = { path: `/media/page${i + 1}.png` }
})
let sermonOpened = false
const files = [
    { path: "/downloads/Проповедь.pdf", name: "Проповедь.pdf", folder: "Загрузки", type: "presentation" },
    { path: "/downloads/Сломанный.pdf", name: "Сломанный.pdf", folder: "Загрузки", type: "presentation" },
    { path: "/media/Волны.mp4", name: "Волны.mp4", folder: "Фоны", type: "video" },
    { path: "/media/welcome.jpg", name: "Приветствие.jpg", folder: "Картинки", type: "image" },
    { path: "/media/sunrise.jpg", name: "Рассвет.jpg", folder: "Картинки", type: "image" }
].map((file, i) => ({ ...file, modified: Date.now() - i * 1000 }))
// music: a playlist and a song that is only in a folder; time goes on while it plays
const track = (name) => ({ path: `/music/${name}.mp3`, name })
const music = {
    songs: ["Великий Бог", "Свят Господь", "Тихая ночь", "Фон для молитвы"].map(track),
    recent: ["/music/Фон для молитвы.mp3"],
    playlists: [{ id: "before", name: "Перед служением", songs: ["Великий Бог", "Свят Господь", "Тихая ночь"].map(track) }]
}
let nowPlaying = null
let songStarted = 0
const startSong = (path, index = -1) => {
    const { name } = music.songs.find((a) => a.path === path)
    nowPlaying = { path, name, playlistId: index < 0 ? "" : "before", playlist: index < 0 ? "" : "Перед служением", index, paused: false, time: 0, duration: 215, speed: 1, volume: 0.8, loop: false }
    songStarted = Date.now()
}
function controlMusic(control) {
    const { action, value } = control || {}
    if (nowPlaying && !nowPlaying.paused) nowPlaying.time += (Date.now() - songStarted) / 1000
    songStarted = Date.now()
    const songs = music.playlists[0].songs
    if (action === "play_file") startSong(control.path)
    else if (action === "play_playlist") startSong(songs[control.index || 0].path, control.index || 0)
    else if (!nowPlaying) return
    else if (action === "stop") nowPlaying = null
    else if (action === "play" || action === "pause") nowPlaying.paused = action === "pause"
    else if (action === "loop") nowPlaying.loop = !nowPlaying.loop
    else if (action === "seek") nowPlaying.time = value
    else if (action === "speed" || action === "volume") nowPlaying[action] = value
    else if (action === "next" || action === "previous") {
        const index = (nowPlaying.index + (action === "next" ? 1 : songs.length - 1)) % songs.length
        startSong(songs[index].path, index)
    }
}
const videoState = { duration: 95, time: 12, paused: false, loop: true, muted: true }

let out = { id: null, index: null, layout: "main" }
let background = null
// pretend thumbnails: a plain gradient each
const gradient = (from, to) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><linearGradient id="g" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient><rect width="320" height="180" fill="url(#g)"/></svg>`)}`
const PICTURES = { "/media/welcome.jpg": gradient("#123a5c", "#0a1420"), "/media/sunrise.jpg": gradient("#3a2459", "#c4622d"), "/media/Волны.mp4": gradient("#0b5a6e", "#061a2b") }
for (const n of [1, 2, 3]) PICTURES[`/media/page${n}.png`] = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#fff"/><rect x="24" y="24" width="272" height="56" fill="#4c8dff"/><text x="40" y="62" font-size="30" font-family="sans-serif" fill="#fff">Страница ${n}</text><rect x="24" y="100" width="200" height="10" fill="#bbb"/><rect x="24" y="124" width="240" height="10" fill="#bbb"/></svg>`)}`
const macros = [
    { id: "m1", name: "Текущий и следующий текст" },
    { id: "m2", name: "Как на основном экране" }
]
const modes = [
    { id: "nt_current_next", name: "Текущий и следующий текст" },
    { id: "nt_current", name: "Только текущий текст" },
    { id: "nt_mirror", name: "Как на основном экране" }
]
let stageMode = "nt_current_next"
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const http = createServer((req, res) => {
    // GET /log answers with the calls received so far (the checks read it)
    if (req.url === "/calls") {
        res.writeHead(200, { "content-type": "application/json" })
        return res.end(JSON.stringify(calls))
    }
    res.writeHead(404).end()
})
const io = new Server(http, { cors: { origin: "*" } })
const calls = []

function list() {
    return Object.fromEntries(Object.entries(shows).map(([id, s]) => [id, { name: s.name, category: s.category, timestamps: s.timestamps }]))
}
function outData() {
    return { slide: out.id ? { id: out.id, index: out.index, layout: out.layout } : null, background: background && { path: background, type: background.endsWith(".mp4") ? "video" : "image" } }
}

io.on("connection", (socket) => {
    log("phone connected", socket.handshake.address)
    const reply = (channel, data) => socket.emit("REMOTE", { channel, data })
    const all = (channel, data) => io.emit("REMOTE", { channel, data })

    socket.on("REMOTE", ({ channel, data }) => {
        calls.push({ channel, data })
        log("<-", channel, data ? JSON.stringify(data).slice(0, 120) : "")
        switch (channel) {
            case "PASSWORD":
                return reply("PASSWORD", { password: true })
            case "ACCESS":
                if (data !== PASSWORD) return reply("ERROR", { key: "wrongPass" })
                reply("ACCESS", null)
                reply("SHOWS", list())
                reply("PROJECTS", [project])
                reply("PROJECT", project.id)
                return reply("OUT_DATA", outData())
            case "API:get_output":
                return reply("API:get_output", outData())
            case "API:get_actions":
                return reply("API:get_actions", macros)
            case "API:get_screens":
                return reply("API:get_screens", {
                    screens: [
                        { id: "main", name: "Основной", stage: false, mode: "", modeName: "" },
                        { id: "stage", name: "Сцена", stage: true, mode: stageMode, modeName: "" }
                    ],
                    modes
                })
            case "API:run_action":
                stageMode = data.id === "m2" ? "nt_mirror" : "nt_current_next"
                return
            case "API:change_stage_output_layout":
                stageMode = data.stageLayoutId
                return
            case "API:get_cleared":
                return reply("API:get_cleared", { all: !out.id && !background, slide: !out.id, background: !background, overlays: true, audio: true })
            case "API:get_show":
                return reply("API:get_show", { ...shows[data.id], id: data.id })
            case "API:index_select_slide":
                out = { id: data.showId, index: data.index, layout: data.layoutId || "main" }
                return all("OUT_DATA", outData())
            case "API:next_slide":
            case "API:previous_slide": {
                if (!out.id) return
                const count = shows[out.id].layouts.main.slides.length
                out.index = Math.max(0, Math.min(count - 1, out.index + (channel === "API:next_slide" ? 1 : -1)))
                return all("OUT_DATA", outData())
            }
            case "API:clear_slide":
                out = { id: null, index: null, layout: "main" }
                return all("OUT_DATA", outData())
            case "API:play_media":
                background = data.path
                return all("OUT_DATA", outData())
            case "GET_PHONE_FILES":
                return reply("GET_PHONE_FILES", sermonOpened ? [{ ...files[0], showId: "sermon" }, ...files.slice(1)] : files)
            case "OPEN_PRESENTATION":
                sermonOpened = sermonOpened || data.path === files[0].path
                return setTimeout(() => reply("OPEN_PRESENTATION", { path: data.path, showId: data.path === files[0].path ? "sermon" : "" }), 1200)
            case "GET_PHONE_MUSIC":
                return reply("GET_PHONE_MUSIC", music)
            case "PHONE_MUSIC":
                controlMusic(data)
                return reply("PHONE_MUSIC", { locked: false, playing: nowPlaying })
            case "API:get_playing_video_state":
                return reply("API:get_playing_video_state", videoState)
            case "API:toggle_playing_video":
                videoState.paused = !videoState.paused
                return
            case "API:toggle_media_mute":
                videoState.muted = !videoState.muted
                return
            case "API:toggle_media_loop":
                videoState.loop = !videoState.loop
                return
            case "API:video_seekto":
                videoState.time = data.seconds
                return
            case "API:clear_background":
                background = null
                return all("OUT_DATA", outData())
            case "API:clear_all":
                out = { id: null, index: null, layout: "main" }
                background = null
                return all("OUT_DATA", outData())
            case "API:get_thumbnail":
                return reply("API:get_thumbnail", { path: data.path, thumbnail: PICTURES[data.path] || PICTURES["/media/welcome.jpg"] })
            case "API:set_show":
                shows[data.id] = { ...JSON.parse(data.value) }
                return all("SHOW", { ...shows[data.id], id: data.id })
            case "API:add_to_project":
                project.shows.push(data.data ? { id: data.id, ...data.data } : { id: data.id })
                return all("PROJECTS", [project])
            case "API:move_project_item": {
                const [moved] = project.shows.splice(data.from, 1)
                project.shows.splice(data.to, 0, moved)
                return all("PROJECTS", [project])
            }
            case "API:index_select_project_item":
                return
            case "SEARCH_SHOWS": {
                const q = String(data?.query || "").toLowerCase()
                const results = Object.entries(shows)
                    .filter(([, s]) => !q || s.name.toLowerCase().includes(q))
                    .map(([id]) => ({ id }))
                return reply("SEARCH_SHOWS", { query: data?.query || "", results })
            }
            case "GET_MEDIA_FOLDERS":
                return reply("GET_MEDIA_FOLDERS", [{ id: "pictures", name: "Картинки" }])
            case "GET_MEDIA_FOLDER":
                return reply("GET_MEDIA_FOLDER", {
                    id: "pictures",
                    path: "/media",
                    parent: null,
                    folders: [],
                    files: [
                        { path: "/media/welcome.jpg", name: "Приветствие", type: "image" },
                        { path: "/media/sunrise.jpg", name: "Рассвет", type: "image" }
                    ]
                })
        }
    })
})

http.listen(PORT, "0.0.0.0", () => log(`pretend NT Show listening on :${PORT}, password ${PASSWORD}`))
