// Walks through the phone app against the pretend Mac (mock-mac.mjs) and saves a screenshot of every step.
//   Android emulator: node check.mjs --android --host 10.0.2.2 --out shots
//   Plain browser:    node check.mjs --web http://localhost:5173 --host localhost --out shots
// On Android the page is driven through the WebView's DevTools (Playwright _android) and touched with real taps (adb),
// so the system bars, the keyboard and the Back button are the real ones.
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { _android, chromium } from "playwright"

const arg = (name, def) => {
    const i = process.argv.indexOf(name)
    return i > 0 ? process.argv[i + 1] : def
}
const android = process.argv.includes("--android")
const host = arg("--host", android ? "10.0.2.2" : "localhost")
const out = arg("--out", "shots")
const mockUrl = arg("--mock", "http://localhost:5510")
const PACKAGE = "app.ntshow.mobile"
mkdirSync(out, { recursive: true })

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** adb, waiting for the emulator to come back when it is briefly "offline" (it happens on a busy CI machine) */
function adb(...a) {
    for (let attempt = 1; ; attempt++) {
        try {
            return execFileSync("adb", a, { maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] })
        } catch (e) {
            if (attempt >= 4 || !/offline|not found|closed/.test(String(e.stderr || e.message))) throw e
            console.log(`adb ${a[0]}: device not ready, waiting (${attempt})`)
            execFileSync("adb", ["wait-for-device"], { timeout: 60000 })
            execFileSync("sleep", ["3"])
        }
    }
}
const results = []
function check(name, ok, detail = "") {
    results.push({ name, ok, detail })
    console.log(`${ok ? "✓" : "✗"} ${name}${detail ? ` (${detail})` : ""}`)
}
async function calls() {
    return (await fetch(`${mockUrl}/calls`)).json()
}

let page
let browser
let webviewTop = 0
let dpr = 1
let closeDevice = null

if (android) {
    // Playwright's Android support finds the app's WebView through adb and drives it over DevTools.
    // A freshly booted emulator sometimes never answers the first attach: then restart the app and try again.
    const [device] = await _android.devices()
    if (!device) throw new Error("no Android device or emulator found by adb")
    closeDevice = () => device.close()
    const within = (ms, promise) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`no answer in ${ms / 1000} s`)), ms))])
    for (let attempt = 1; attempt <= 3 && !page; attempt++) {
        adb("shell", "am", "force-stop", PACKAGE)
        if (attempt === 1) adb("shell", "pm", "clear", PACKAGE)
        adb("shell", "am", "start", "-n", `${PACKAGE}/.MainActivity`)
        try {
            const webview = await within(60000, device.webView({ pkg: PACKAGE }))
            page = await within(30000, webview.page())
        } catch (e) {
            console.log(`attach attempt ${attempt} failed: ${e.message}`)
        }
    }
    if (!page) throw new Error("could not attach to the app's WebView")
    try {
        await page.waitForSelector(".screen", { timeout: 30000 })
    } catch (e) {
        // leave what is on the phone for the artifact, then fail
        writeFileSync(join(out, "00-start-failure.png"), adb("exec-out", "screencap", "-p"))
        writeFileSync(join(out, "00-page.html"), `${page.url()}\n${await page.content().catch((x) => String(x))}`)
        writeFileSync(join(out, "00-logcat.txt"), adb("logcat", "-d", "-t", "800"))
        // and in the job log, where it can be read without downloading the artifact
        console.log("page:", page.url(), "\n", (await page.content().catch((x) => String(x))).slice(0, 3000))
        console.log(
            adb("logcat", "-d", "-t", "800")
                .toString()
                .split("\n")
                .filter((l) => /chromium|Capacitor|console|FATAL|AndroidRuntime|WebView/i.test(l))
                .slice(-80)
                .join("\n")
        )
        throw e
    }
    dpr = await page.evaluate(() => window.devicePixelRatio)
} else {
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    page = await context.newPage()
    await page.goto(arg("--web", "http://localhost:5173"))
    await page.waitForSelector(".screen")
}
page.on("console", (m) => m.type() === "error" && console.log("page error:", m.text()))

async function webviewOffset() {
    // where the WebView sits on the screen, from the accessibility tree
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    const xml = adb("shell", "cat", "/sdcard/ui.xml").toString()
    const m = xml.match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/)
    return m ? Number(m[2]) : 0
}

/** A real finger tap on Android, a click in the browser. */
/** `then`: what should appear after the tap; on a slow emulator a tap is sometimes lost, so it is tried once more. */
async function tap(selector, then = "") {
    const el = page.locator(selector).first()
    await el.waitFor({ state: "visible", timeout: 15000 }).catch(() => {
        throw new Error(`not on screen: ${selector}`)
    })
    if (!android) {
        await el.click()
    } else {
        const box = await el.boundingBox()
        const x = Math.round((box.x + box.width / 2) * dpr)
        const y = Math.round((box.y + box.height / 2) * dpr + webviewTop)
        adb("shell", "input", "tap", String(x), String(y))
        if (
            then &&
            !(await page
                .locator(then)
                .first()
                .waitFor({ state: "visible", timeout: 5000 })
                .then(
                    () => true,
                    () => false
                ))
        ) {
            console.log(`  tap on ${selector} at ${x},${y} showed nothing, tapping again`)
            adb("shell", "input", "tap", String(x), String(y))
        }
    }
    if (then)
        await page
            .locator(then)
            .first()
            .waitFor({ state: "visible", timeout: 15000 })
            .catch(() => {
                throw new Error(`after tapping ${selector}, not on screen: ${then}`)
            })
}
async function type(text) {
    // typed through DevTools into the focused field: "adb shell input text" drops characters on a busy emulator
    // wait until the tapped field really has the focus, or the first letters get lost
    await page.waitForFunction(() => ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName || ""), null, { timeout: 5000 })
    await wait(500)
    await page.keyboard.type(text, { delay: 30 })
}
async function back() {
    if (android) adb("shell", "input", "keyevent", "4")
}
async function shot(name) {
    await wait(700)
    const file = join(out, `${name}.png`)
    if (android) writeFileSync(file, adb("exec-out", "screencap", "-p"))
    else await page.screenshot({ path: file })
    console.log("  shot", file)
}

try {
    if (android) webviewTop = await webviewOffset()
    await shot("01-connect")

    // 1. connect by address, then the remote password
    await tap("button.link", "input[inputmode=url]")
    await tap("input[inputmode=url]")
    await type(`${host}:5510`)
    await shot("02-address-keyboard")
    await tap("button.go")
    await page.waitForSelector("input[type=password]", { timeout: 20000 })
    check("Mac asks for the password", true)
    await tap("input[type=password]")
    await type("2468")
    await tap("button.go")
    await page.waitForSelector(".grid .slide", { timeout: 20000 })
    check("connected, slides of the first song shown", (await page.locator(".grid .slide").count()) === 4)
    if (android) adb("shell", "input", "keyevent", "111") // hide the keyboard if still up
    await shot("03-remote")

    // 2. put the second slide on screen
    await tap(".grid .slide >> nth=1")
    await wait(800)
    const selected = (await calls()).filter((c) => c.channel === "API:index_select_slide").pop()
    check("tapping a slide sends it to the screen", selected?.data?.index === 1 && selected?.data?.showId === "psalm23", JSON.stringify(selected?.data))
    check("live slide marked", (await page.locator(".grid .slide.current").count()) === 1)
    await tap("button.next")
    await wait(800)
    check(
        "«Далее» goes to the next slide",
        (await calls()).some((c) => c.channel === "API:next_slide")
    )
    await shot("04-live")

    // 3. service tab, then Back returns to the remote
    await tap("nav .pill button >> nth=1")
    await page.waitForSelector("text=Приветствие", { timeout: 10000 })
    check("service shows the songs and the picture", (await page.locator("text=Воскликните Господу").count()) > 0)
    await shot("05-service")
    if (android) {
        await back()
        await wait(600)
        check("Back returns from the service to the remote", (await page.locator(".grid .slide").count()) > 0)
    } else await tap("nav .pill button >> nth=0")

    // 4. add sheet, search, Back closes it
    await tap("nav button.add", ".dim")
    await wait(500)
    await shot("06-add")
    if (android) {
        await back()
        await wait(600)
        check("Back closes the add sheet", (await page.locator(".dim").count()) === 0)
    } else {
        await tap("button.close")
        await wait(400)
    }

    // 5. edit the slide text with the keyboard open
    await tap("button.pencil", "textarea")
    await page.waitForSelector("textarea", { timeout: 10000 })
    await tap("textarea")
    await wait(1200)
    await shot("07-edit-keyboard")
    const box = await page.locator("textarea").boundingBox()
    const viewport = await page.evaluate(() => window.innerHeight)
    check("text field stays above the keyboard", box && box.y + 20 < viewport, `field top ${Math.round(box?.y)} of ${viewport}`)
    await type(" ok")
    await tap("button.strong")
    await wait(800)
    const saved = (await calls()).filter((c) => c.channel === "API:set_show").pop()
    check("edited text is saved to the Mac", !!saved && saved.data.value.includes("ok"))
    await shot("08-after-edit")

    // 6. Back with nothing open puts the app in the background, it does not quit
    if (android) {
        await back()
        await wait(1000)
        const top = adb("shell", "dumpsys", "activity", "activities").toString()
        const resumed = (top.match(/(topResumedActivity|mResumedActivity)[^\n]*/) || [""])[0]
        check("Back on the remote leaves the app (to the home screen)", !resumed.includes(PACKAGE), resumed.trim())
        adb("shell", "am", "start", "-n", `${PACKAGE}/.MainActivity`)
        await wait(1500)
        await shot("09-reopened")
        check("reopened app is still connected", (await page.locator(".grid .slide").count()) > 0)
    }
} catch (e) {
    check("walkthrough finished", false, String(e?.message || e).split("\n")[0])
    await shot("99-failure").catch(() => {})
} finally {
    writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2))
    await browser?.close().catch(() => {})
    await closeDevice?.().catch(() => {})
    const failed = results.filter((r) => !r.ok)
    console.log(failed.length ? `${failed.length} check(s) failed` : `all ${results.length} checks passed`)
    process.exit(failed.length ? 1 : 0)
}
