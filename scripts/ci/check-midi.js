// Checks that MIDI cues of a multitrack player switch songs and slides. The MIDI device appears after the start of the app.
//   node scripts/ci/check-midi.js [path to the installed app's executable] [--out <folder for screenshots>]
// On a Mac it is a real system MIDI device (midi-sender.swift, needs Xcode), elsewhere a virtual one inside the app.
const { _electron: electron } = require("playwright")
const { execFileSync, spawn } = require("child_process")
const { mkdirSync, mkdtempSync, writeFileSync } = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")

const root = join(__dirname, "..", "..")
const DEVICE = "NT Show test"
const API_PORT = 5597
const NOTE_ON = 144
const ITEM_NOTE = 18
const SLIDE_NOTE = 19

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(name, check) {
    let value
    for (let i = 0; i < 60; i++) {
        value = await check()
        if (value === true) return console.log(`✓ ${name}`)
        await wait(500)
    }
    throw new Error(`${name}: ${JSON.stringify(value)}`)
}

function createSong(id, slideCount) {
    const ids = Array.from({ length: slideCount }, (_, i) => `${id}${i + 1}`)
    const slides = Object.fromEntries(ids.map((slideId, i) => [slideId, { group: "Verse", color: "", settings: {}, notes: "", items: [{ style: "top:300px;left:50px;height:480px;width:1820px;", align: "", lines: [{ align: "", text: [{ style: "font-size:120px;", value: `${id}, slide ${i + 1}` }] }] }] }]))
    return { name: id, category: null, settings: { activeLayout: "all", template: null }, timestamps: { created: 1, modified: 1, used: null }, quickAccess: {}, meta: {}, slides, layouts: { all: { name: "All", notes: "", slides: ids.map((slideId) => ({ id: slideId })) } }, media: {} }
}

function createStore() {
    const store = mkdtempSync(join(tmpdir(), "nt-show-store-"))
    const dataPath = mkdtempSync(join(tmpdir(), "nt-show-data-"))
    const songs = { "Song A": createSong("Song A", 4), "Song B": createSong("Song B", 3) }

    mkdirSync(join(dataPath, "Shows"))
    Object.entries(songs).forEach(([id, song]) => writeFileSync(join(dataPath, "Shows", `${id}.show`), JSON.stringify([id, song])))

    const output = { enabled: true, active: true, name: "Main", color: "#F0008C", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, screen: null, invisible: true, style: "", show: {} }
    const service = { name: "Service", created: 1, parent: "/", shows: [{ id: "heading", type: "section", name: "Worship" }, ...Object.keys(songs).map((id) => ({ id, type: "show" }))] }
    const settings = { initialized: true, alertUpdates: false, language: "en", activeProject: "service", projectView: false, outputs: { main: output }, special: { midiCues: { enabled: true } }, ports: { remote: 5510, stage: 5511, companion: API_PORT - 1 }, serverData: { companion: { enabled: true } } }

    writeFileSync(join(store, "config.json"), JSON.stringify({ loaded: true, dataPath }))
    writeFileSync(join(store, "settings.json"), JSON.stringify(settings))
    writeFileSync(join(store, "projects.json"), JSON.stringify({ projects: { service }, folders: {}, projectTemplates: {} }))
    return store
}

function connectSystemDevice(sender) {
    const device = spawn(sender, [DEVICE], { stdio: ["pipe", "inherit", "inherit"] })
    return { send: async (bytes) => void device.stdin.write(bytes.join(" ") + "\n"), disconnect: () => device.stdin.end() }
}

async function connectVirtualDevice(app) {
    await app.evaluate(({ app }, name) => {
        const JZZ = process.mainModule.require(`${app.getAppPath()}/node_modules/jzz`)
        global.testDevice = JZZ.Widget()
        JZZ.addMidiIn(name, global.testDevice)
    }, DEVICE)
    return { send: (bytes) => app.evaluate(({ app }, bytes) => void global.testDevice.send(process.mainModule.require(`${app.getAppPath()}/node_modules/jzz`).MIDI(bytes)), bytes) }
}

// what is on the main screen
async function getLiveSlide() {
    const response = await fetch(`http://127.0.0.1:${API_PORT}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "get_output" }) }).catch(() => null)
    const slide = (await response?.json().catch(() => null))?.data?.slide
    return slide ? `${slide.id}, ${slide.index + 1}` : ""
}

async function checkMidi(executablePath, out) {
    const isMac = process.platform === "darwin"
    let sender = ""
    if (isMac) {
        sender = join(mkdtempSync(join(tmpdir(), "nt-show-midi-")), "midi-sender")
        execFileSync("swiftc", [join(__dirname, "midi-sender.swift"), "-o", sender], { stdio: "inherit" })
    }

    mkdirSync(out, { recursive: true })
    const app = await electron.launch({
        executablePath,
        args: executablePath ? [] : [root, "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: createStore() },
        timeout: 60000
    })
    const child = app.process() // not available anymore if the app crashes
    let page
    let device

    try {
        await waitFor("the app is open", () => {
            page = app.windows().find((a) => a.url().includes("index.html"))
            return !!page
        })
        page.setDefaultTimeout(20000)
        const warning = page.locator(".popup", { hasText: "Hardware video decoding is unavailable" })
        await page.addLocatorHandler(warning, () => warning.locator("button").last().click())
        await page.getByText("Song B").first().waitFor()
        await wait(4000)

        await page.locator('.top button[data-title^="Settings"]').click()
        await page.getByText("Connection", { exact: true }).first().click()
        // the warning about video can come at any moment and takes the place of the MIDI window
        const status = async () => {
            const text = page.locator(".popup .status")
            if (!(await text.count())) await page.getByText("MIDI from multitrack").first().click()
            return text.innerText()
        }
        await waitFor("no device yet", async () => (await status()).includes(DEVICE) === false)

        device = isMac ? connectSystemDevice(sender) : await connectVirtualDevice(app)
        const isConnected = async () => (await status()).includes(DEVICE) || (await status())
        await waitFor("a device connected after the start is found", isConnected)

        const showSlide = async (item, slide, expected) => {
            if (item) await device.send([NOTE_ON, ITEM_NOTE, item])
            await device.send([NOTE_ON, SLIDE_NOTE, slide])
            await waitFor(`item ${item || "-"}, slide ${slide}: "${expected}"`, async () => {
                const live = await getLiveSlide()
                return live === expected || live
            })
        }
        await showSlide(1, 3, "Song A, 3")
        await showSlide(2, 1, "Song B, 1")
        await showSlide(0, 2, "Song B, 2")
        await status()
        await page.screenshot({ path: join(out, "midi.png") })

        if (isMac) {
            device.disconnect()
            await waitFor("the device is gone", async () => !(await status()).includes(DEVICE) || (await status()))
            device = connectSystemDevice(sender)
            await waitFor("the device is found again", isConnected)
            await showSlide(1, 4, "Song A, 4")
        }
    } catch (err) {
        await page?.screenshot({ path: join(out, "midi-failed.png") }).catch(() => {})
        if (child.exitCode !== null || child.signalCode) console.error(`✗ the app has quit: ${child.signalCode || child.exitCode}`)
        throw err
    } finally {
        device?.disconnect?.()
        // closing can hang on CI
        await Promise.race([app.close(), wait(8000)]).catch(() => {})
        if (child.exitCode === null && !child.signalCode) child.kill("SIGKILL")
    }
}

module.exports = { checkMidi }

if (require.main === module) {
    const args = process.argv.slice(2)
    const outIndex = args.indexOf("--out")
    const out = outIndex < 0 ? join(tmpdir(), "nt-show-check") : args.splice(outIndex, 2)[1]
    checkMidi(args[0], out).then(
        () => process.exit(0),
        (err) => {
            console.error("✗", err)
            process.exit(1)
        }
    )
}
