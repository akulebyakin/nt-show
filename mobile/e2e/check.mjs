// Walks through the phone app against the pretend Mac (mock-mac.mjs) and saves a screenshot of every step.
//   Android emulator: adb reverse tcp:5510 tcp:5510 && node check.mjs --android --host 127.0.0.1 --out shots
//   Plain browser:    node check.mjs --web http://localhost:5173 --host localhost --out shots
// On Android the page is read and typed into through the WebView's DevTools socket (debug builds only),
// and touched with real taps (adb), so the system bars, the keyboard and the Back button are the real ones.
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const arg = (name, def) => {
    const i = process.argv.indexOf(name)
    return i > 0 ? process.argv[i + 1] : def
}
const android = process.argv.includes("--android")
const host = arg("--host", android ? "127.0.0.1" : "localhost")
const out = arg("--out", "shots")
const mockUrl = arg("--mock", "http://localhost:5510")
const PACKAGE = "app.ntshow.mobile"
mkdirSync(out, { recursive: true })

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
function check(name, ok, detail = "") {
    results.push({ name, ok, detail })
    console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` (${detail})` : ""}`)
}
async function calls() {
    return (await fetch(`${mockUrl}/calls`)).json()
}

/** adb, waiting for the emulator to come back when it is briefly "offline" */
function adb(...a) {
    for (let attempt = 1; ; attempt++) {
        try {
            return execFileSync("adb", a, { maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"], timeout: 60000 })
        } catch (e) {
            if (attempt >= 3 || !/offline|not found|closed/.test(String(e.stderr || e.message))) throw e
            console.log(`adb ${a[0]}: device not ready, waiting (${attempt})`)
            execFileSync("adb", ["wait-for-device"], { timeout: 60000 })
        }
    }
}

// --- the page: Playwright in the browser, a bare DevTools connection on Android ---

/** Runs `fn(arg)` in the page and returns its JSON result. */
let evaluate
/** Types text into the focused field. */
let insertText
let closePage = async () => {}

async function openAndroid() {
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "pm", "clear", PACKAGE)
    adb("shell", "am", "start", "-n", `${PACKAGE}/.MainActivity`)
    let socket = ""
    for (let i = 0; i < 60 && !socket; i++) {
        await wait(1000)
        // pidof fails while the app is still starting
        const pid = adb("shell", `pidof ${PACKAGE} || true`).toString().trim()
        if (pid && adb("shell", "cat", "/proc/net/unix").toString().includes(`webview_devtools_remote_${pid}`)) socket = `webview_devtools_remote_${pid}`
    }
    if (!socket) throw new Error("the app's WebView DevTools socket did not appear: is this a debug build?")
    adb("forward", "tcp:9333", `localabstract:${socket}`)
    let target
    for (let i = 0; i < 30 && !target; i++) {
        const list = await fetch("http://127.0.0.1:9333/json").then(
            (r) => r.json(),
            () => []
        )
        target = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl)
        if (!target) await wait(1000)
    }
    if (!target) throw new Error("no page in the app's WebView")

    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
        ws.onopen = resolve
        ws.onerror = () => reject(new Error("DevTools connection failed"))
    })
    let nextId = 1
    const pending = new Map()
    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data)
        if (msg.id && pending.has(msg.id)) {
            pending.get(msg.id)(msg)
            pending.delete(msg.id)
        } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
            console.log("page error:", msg.params.args.map((a) => a.value ?? a.description).join(" "))
        }
    }
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = nextId++
            pending.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)))
            ws.send(JSON.stringify({ id, method, params }))
            setTimeout(() => pending.has(id) && (pending.delete(id), reject(new Error(`${method}: no answer`))), 20000)
        })
    await send("Runtime.enable")
    evaluate = async (fn, a) => {
        const res = await send("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(a ?? null)})`, returnByValue: true, awaitPromise: true })
        if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text)
        return res.result.value
    }
    insertText = async (text) => {
        for (const ch of text) {
            await send("Input.insertText", { text: ch })
            await wait(30)
        }
    }
    closePage = async () => {
        ws.close()
        adb("forward", "--remove", "tcp:9333")
    }
}

let browserPage
async function openWeb() {
    const { chromium } = await import("playwright")
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    browserPage = await context.newPage()
    browserPage.on("console", (m) => m.type() === "error" && console.log("page error:", m.text()))
    await browserPage.goto(arg("--web", "http://localhost:5173"))
    evaluate = (fn, a) => browserPage.evaluate(`(${fn})(${JSON.stringify(a ?? null)})`)
    insertText = (text) => browserPage.keyboard.type(text, { delay: 30 })
    closePage = () => browser.close()
}

// --- finding things on the page: "css" or "css@n" (the n-th match), "text=..." ---

function findInPage(selector) {
    let el
    if (selector.startsWith("text=")) {
        const text = selector.slice(5)
        el = [...document.querySelectorAll("body *")].find((e) => e.children.length === 0 && e.textContent.includes(text))
    } else {
        const [css, nth] = selector.split("@")
        el = document.querySelectorAll(css)[Number(nth) || 0]
    }
    if (!el) return null
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height) return null
    return { x: r.x, y: r.y, width: r.width, height: r.height }
}
const box = (selector) => evaluate(findInPage, selector)
const count = (css) => evaluate((s) => document.querySelectorAll(s).length, css)
async function waitFor(selector, timeout = 15000) {
    const end = Date.now() + timeout
    while (Date.now() < end) {
        if (await box(selector)) return true
        await wait(250)
    }
    return false
}
/** closing animations take longer on a slow emulator than any fixed pause */
async function waitGone(css, timeout = 5000) {
    const end = Date.now() + timeout
    while (Date.now() < end) {
        if ((await count(css)) === 0) return true
        await wait(200)
    }
    return false
}
async function mustSee(selector, timeout = 15000, why = "not on screen") {
    if (!(await waitFor(selector, timeout))) throw new Error(`${why}: ${selector}`)
}

/** the window that has the focus, e.g. the app or a system dialog over it */
function focused() {
    try {
        return (adb("shell", "dumpsys", "window")
            .toString()
            .match(/mCurrentFocus=[^\n]*/) || ["?"])[0]
    } catch (e) {
        return String(e.message).split("\n")[0]
    }
}

/** The emulator's own launcher can stop answering on a slow machine, and its dialog covers the app: close that launcher. */
function closeForeignDialog() {
    const stuck = (focused().match(/Application Not Responding: ([\w.]+)/) || [])[1]
    if (!stuck || stuck === PACKAGE) return
    console.log(`  ${stuck} stopped answering, closing it`)
    adb("shell", "am", "force-stop", stuck)
}

let dpr = 1
let webviewTop = 0
let screenHeight = 2400
const innerHeightPx = () => screenHeight

/** A real finger tap on Android, a click in the browser. `then`: what should appear after it.
 * On a slow emulator the page can still be moving (keyboard opening) or a tap gets lost: then look again and tap again. */
async function tap(selector, then = "") {
    for (let attempt = 1; attempt <= 3; attempt++) {
        if (android) closeForeignDialog()
        await mustSee(selector)
        await wait(300)
        const b = await box(selector)
        if (!b) continue
        if (!android) {
            await browserPage.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
        } else {
            const x = Math.round((b.x + b.width / 2) * dpr)
            const y = Math.round((b.y + b.height / 2) * dpr + webviewTop)
            if (attempt > 1) console.log(`  tap on ${selector} again (${attempt}) at ${x},${y}`)
            adb("shell", "input", "tap", String(x), String(y))
        }
        if (!then || (await waitFor(then, 5000))) return
    }
    await mustSee(then, 10000, `after tapping ${selector}, not on screen`)
}
async function type(text) {
    // wait until the tapped field really has the focus, or the first letters get lost
    const end = Date.now() + 5000
    while (Date.now() < end && !(await evaluate(() => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName || "")))) await wait(200)
    await wait(500)
    await insertText(text)
}
/** Taps a field and types into it; on a slow emulator the field can move or lose the focus while the keyboard opens, then again. */
async function fill(selector, text) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        await tap(selector)
        await type(text)
        await wait(300)
        if ((await evaluate((s) => document.querySelector(s)?.value, selector)) === text) return
        console.log(`  ${selector} was not filled in (${attempt})`)
        await evaluate((s) => {
            const field = document.querySelector(s)
            if (!field) return
            field.value = ""
            field.dispatchEvent(new Event("input", { bubbles: true }))
            field.blur()
        }, selector)
        await wait(1000)
    }
    throw new Error(`could not type into ${selector}`)
}
async function back() {
    adb("shell", "input", "keyevent", "4")
}
async function shot(name) {
    await wait(700)
    const file = join(out, `${name}.png`)
    if (android) writeFileSync(file, adb("exec-out", "screencap", "-p"))
    else await browserPage.screenshot({ path: file })
    console.log("  shot", file)
}

try {
    if (android) await openAndroid()
    else await openWeb()
    await mustSee(".screen", 30000, "the app did not open")
    if (android) {
        // a freshly started phone can open its home screen a little late, over the app: bring the app back
        for (let i = 0, calm = 0; i < 10 && calm < 3; i++) {
            if (focused().includes(PACKAGE)) calm++
            else {
                calm = 0
                console.log("  not the app on top, opening it again: " + focused())
                adb("shell", "am", "start", "-n", `${PACKAGE}/.MainActivity`)
            }
            await wait(1000)
        }
        dpr = await evaluate(() => window.devicePixelRatio)
        screenHeight =
            Number(
                (adb("shell", "wm", "size")
                    .toString()
                    .match(/(\d+)x(\d+)\s*$/m) || [])[2]
            ) || 2400
        // where the page starts on the screen (below the status bar with an older WebView): tap an empty spot and see where the page felt it
        await evaluate(() => {
            window.__touchY = null
            addEventListener("touchstart", (e) => (window.__touchY = e.touches[0].clientY), { once: true, capture: true })
        })
        closeForeignDialog()
        const probeY = Math.round(innerHeightPx() / 5)
        adb("shell", "input", "tap", "20", String(probeY))
        let felt = null
        for (let i = 0; i < 20 && felt === null; i++) {
            await wait(150)
            felt = await evaluate(() => window.__touchY)
        }
        webviewTop = felt === null ? 0 : Math.max(0, Math.round(probeY - felt * dpr))
        if (felt === null) console.log("  the page did not feel the test tap; on top: " + focused())
        console.log(`  page scale ${dpr}, page starts ${webviewTop}px from the top`)
    }
    await shot("01-connect")

    // 1. connect by address, then the remote password
    await tap("button.link", "input[inputmode=url]")
    await fill("input[inputmode=url]", `${host}:5510`)
    await shot("02-address-keyboard")
    await tap("button.go", "input[type=password]")
    check("Mac asks for the password", true)
    await fill("input[type=password]", "2468")
    await tap("button.go", ".grid .slide")
    check("connected, slides of the first song shown", (await count(".grid .slide")) === 4)
    if (android) adb("shell", "input", "keyevent", "111") // hide the keyboard if still up
    await shot("03-remote")

    // 2. put the second slide on screen
    await tap(".grid .slide@1", ".grid .slide.current")
    await wait(800)
    const selected = (await calls()).filter((c) => c.channel === "API:index_select_slide").pop()
    check("tapping a slide sends it to the screen", selected?.data?.index === 1 && selected?.data?.showId === "psalm23", JSON.stringify(selected?.data))
    check("live slide marked", (await count(".grid .slide.current")) === 1)
    await tap("button.next")
    await wait(800)
    check(
        "«Далее» goes to the next slide",
        (await calls()).some((c) => c.channel === "API:next_slide")
    )
    await shot("04-live")

    // 3. service tab, then Back returns to the remote
    await tap("nav .pill button@1", "text=Приветствие")
    check("service shows the songs and the picture", !!(await box("text=Воскликните Господу")))
    await shot("05-service")
    if (android) {
        await back()
        check("Back returns from the service to the remote", await waitFor(".grid .slide", 5000))
    } else await tap("nav .pill button@0", ".grid .slide")

    // 4. add sheet, Back closes it
    await tap("nav button.add", ".dim")
    await wait(500)
    await shot("06-add")
    if (android) {
        await back()
        check("Back closes the add sheet", await waitGone(".dim"))
    } else {
        await tap("button.close")
        await wait(400)
    }

    // 5. edit the slide text with the keyboard open
    await tap("button.pencil", "textarea")
    await tap("textarea")
    await wait(1500)
    await shot("07-edit-keyboard")
    const field = await box("textarea")
    const viewport = await evaluate(() => innerHeight)
    check("text field stays above the keyboard", !!field && field.y + 20 < viewport, `field top ${Math.round(field?.y)} of ${viewport}`)
    await type(" ok")
    await tap("button.strong")
    await wait(800)
    const saved = (await calls()).filter((c) => c.channel === "API:set_show").pop()
    check("edited text is saved to the Mac", !!saved && saved.data.value.includes("ok"))
    await shot("08-after-edit")

    // 6. a background goes on the screen at once, the service stays as it was
    await tap("nav button.add", ".chips")
    await tap(".chips button@1", ".media .tile")
    await tap("text=Рассвет", ".tile.live")
    const played = (await calls()).filter((c) => c.channel === "API:play_media").pop()
    check("a tapped background goes on the screen at once", played?.data?.path === "/media/sunrise.jpg", JSON.stringify(played?.data))
    check("and is not added to the service", !(await calls()).some((c) => c.channel === "API:add_to_project"))
    await shot("10-background")
    await tap("button.close")
    await wait(600)

    // the clear button: the words first, then the background
    await tap("button.clear")
    await wait(600)
    const cleared = async () => (await calls()).filter((c) => /^API:clear_/.test(c.channel)).map((c) => c.channel)
    check("the clear button hides the words first", (await cleared()).join() === "API:clear_slide", (await cleared()).join())
    await tap("button.clear")
    await wait(600)
    check("and the background with the second tap", (await cleared()).join() === "API:clear_slide,API:clear_background", (await cleared()).join())
    await tap(".grid .slide@2", ".grid .slide.current")

    // the "Файлы" tab: a search, a video with its controls, a PDF turned into slides
    const last = async (channel) => (await calls()).filter((c) => c.channel === channel).pop()?.data
    await tap("nav .pill button@2", ".files .tile .kind")
    await wait(600)
    await shot("17-files")
    check("the list has pictures, videos and presentations", (await count(".files .tile")) === 5)
    await tap(".files .chips button@2", ".tile .play")
    check("only videos are left", (await count(".files .tile")) === 1)
    await tap("text=Волны", ".video")
    await tap("[aria-label='Звук видео']")
    await wait(600)
    check("the video plays, its sound is switched on from the phone", (await last("API:play_media"))?.path === "/media/Волны.mp4" && (await calls()).some((c) => c.channel === "API:toggle_media_mute"))
    await shot("18-video")
    await tap(".action .off")
    check("the controls leave with the video", await waitGone(".video"))

    // music is next to the files, in the same tab
    const lastMusic = async () => (await calls()).filter((c) => c.channel === "PHONE_MUSIC" && c.data).pop()?.data
    await tap(".views button@1", ".music .song.whole")
    await tap(".music .song@2", ".player")
    check("a song of a playlist starts", (await lastMusic())?.action === "play_playlist" && (await lastMusic())?.index === 1, JSON.stringify(await lastMusic()))
    await tap(".player .step@1")
    await wait(300)
    check("the speed goes up a little", (await lastMusic())?.action === "speed" && (await lastMusic())?.value === 1.05, JSON.stringify(await lastMusic()))
    await tap(".player .jump@1")
    await wait(300)
    check("10 seconds forward", (await lastMusic())?.action === "seek" && (await lastMusic())?.value >= 10, JSON.stringify(await lastMusic()))
    await wait(1500)
    await shot("20-music")
    check("the playing song is marked", (await count(".music .song.on")) === 1)
    await tap('.player button[aria-label="Следующая песня"]')
    await wait(1500)
    check("the next song", (await evaluate(() => document.querySelector(".player .name")?.textContent)) === "Тихая ночь")
    await tap('.player button[aria-label="Остановить"]')
    check("the player leaves when the music stops", await waitGone(".player"))
    await tap(".views button@0", ".files .chips")
    await tap(".files .chips button@3", ".tile.slides")
    await tap("text=Сломанный")
    check("a presentation that can't be read says so", await waitFor("text=Не удалось открыть", 5000))
    await tap("text=Закрыть")
    await tap("text=Проповедь", ".grid .slide.current")
    const sermon = await last("API:index_select_slide")
    check("a PDF becomes slides and the first one goes on the screen", sermon?.showId === "sermon" && sermon?.index === 0, JSON.stringify(sermon))
    await wait(600)
    await shot("19-presentation")
    await tap("nav .pill button@1", "main li")
    await tap("text=Господь — Пастырь мой", ".grid .slide.current")
    await tap(".grid .slide@2", ".grid .slide.current")

    // 7. choose what the remote shows
    await tap(".tools button@1", ".row")
    await shot("11-settings")
    await tap(".row@2")
    await tap(".row@1")
    await tap("button.close", ".neighbours")
    await wait(600)
    check("the slide list can be switched off", (await count(".grid")) === 0)
    await shot("12-custom-remote")

    // macros and what the stage screen shows
    const mode = () => evaluate(() => document.querySelector("[role=radio][aria-checked=true]")?.textContent.trim())
    await tap(".tools button@2", ".mode")
    check("the stage screen's mode is shown", (await mode()) === "Текущий и следующий текст", await mode())
    await tap(".macro@1")
    await wait(1500)
    const ran = (await calls()).filter((c) => c.channel === "API:run_action").pop()
    check("a macro runs and the switched screen is seen", ran?.data?.id === "m2" && (await mode()) === "Как на основном экране", await mode())
    await tap(".mode@1")
    await wait(600)
    const switched = (await calls()).filter((c) => c.channel === "API:change_stage_output_layout").pop()
    check("a mode is chosen from the phone", switched?.data?.outputId === "stage" && switched?.data?.stageLayoutId === "nt_current", JSON.stringify(switched?.data))
    await shot("16-macros")
    await tap("button.close")
    check("the macros sheet closes", await waitGone(".dim"))

    // 8. only three slides: the pictures are the buttons
    const lastSelect = async () => (await calls()).filter((c) => c.channel === "API:index_select_slide").pop()?.data
    await tap(".tools button@0", ".slides .cell.next")
    const before = (await lastSelect())?.index
    await shot("13-three-slides")
    await tap(".cell.next")
    await wait(600)
    const after = await lastSelect()
    check("tapping the next slide puts it on the screen", after?.showId === "psalm23" && after?.index > before, `${before} -> ${after?.index}`)
    await tap(".cell.previous")
    await wait(600)
    check("tapping the previous slide goes back", (await lastSelect())?.index === after?.index - 1)
    // swapped to narrow blocks and back: the words must be there every time
    const filled = (inner) => evaluate((s) => [...document.querySelectorAll(".cell .picture")].every((p) => [...p.querySelectorAll(s)].some((w) => w.textContent.trim() && w.getBoundingClientRect().height > 3)), inner)
    await tap(".cell.current", ".menu")
    await tap("text=Слайды рядом", ".slides.row .words")
    await wait(600)
    check("narrow blocks show large words", await filled(".words"))
    await shot("15-side-by-side")
    await tap(".cell.current", ".menu")
    await tap("text=Друг под другом", ".slides.column .stage")
    await wait(600)
    check("wide blocks draw the slides again", await filled(".stage"))
    await tap(".cell.current", ".menu")
    await shot("14-three-slides-menu")
    if (android) {
        await back()
        check("Back closes the menu, not the three slides", (await waitGone(".menu")) && (await count(".slides")) === 1)
        await back()
        check("Back returns to the usual remote", await waitFor(".tools", 5000))
    } else {
        await tap("text=Обычный пульт", ".tools")
    }

    // 9. Back with nothing open puts the app in the background, it does not quit
    if (android) {
        await back()
        await wait(1500)
        const activities = adb("shell", "dumpsys", "activity", "activities").toString()
        const resumed = (activities.match(/(topResumedActivity|mResumedActivity)[^\n]*/) || [""])[0]
        check("Back on the remote leaves the app (to the home screen)", !resumed.includes(PACKAGE), resumed.trim())
        adb("shell", "am", "start", "-n", `${PACKAGE}/.MainActivity`)
        await wait(2000)
        await shot("09-reopened")
        check("reopened app is still connected", (await count(".neighbours .cell")) > 0)
    }
} catch (e) {
    check("walkthrough finished", false, String(e?.message || e).split("\n")[0])
    if (android) {
        console.log("  on top: " + focused())
        // did the app crash, or did the system close it?
        const log = adb("logcat", "-d", "-t", "4000").toString().split("\n")
        console.log(
            log
                .filter((l) => /FATAL|AndroidRuntime|ANR in|am_kill|lowmemorykiller|Killing|has died|Fatal signal/.test(l))
                .slice(-30)
                .join("\n")
        )
    }
    await shot("99-failure").catch(() => {})
} finally {
    writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2))
    await closePage().catch(() => {})
    const failed = results.filter((r) => !r.ok)
    console.log(failed.length ? `${failed.length} check(s) failed` : `all ${results.length} checks passed`)
    process.exit(failed.length ? 1 : 0)
}
