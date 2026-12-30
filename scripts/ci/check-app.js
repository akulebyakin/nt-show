// Opens a built NT Show on this computer and walks through it: adds a song, opens the editor, selects all slides, opens the font list.
// GitHub does this for the Mac test build (.github/workflows/desktop-builds.yml).
//   node scripts/ci/check-app.js [path to the installed app's executable] [--out <folder for screenshots>]
// Without a path it runs the code in this checkout (after `npm run build`). It uses a temporary settings and data folder.
const { _electron: electron } = require("playwright")
const { mkdirSync, mkdtempSync, writeFileSync } = require("fs")
const { tmpdir } = require("os")
const { join } = require("path")
const { checkMidi } = require("./check-midi")

const args = process.argv.slice(2)
const outIndex = args.indexOf("--out")
const out = outIndex < 0 ? join(tmpdir(), "nt-show-check") : args.splice(outIndex, 2)[1]
const executablePath = args[0]
const root = join(__dirname, "..", "..")

async function main() {
    mkdirSync(out, { recursive: true })
    const store = mkdtempSync(join(tmpdir(), "nt-show-store-"))
    const dataPath = mkdtempSync(join(tmpdir(), "nt-show-data-"))
    writeFileSync(join(store, "settings.json"), JSON.stringify({ initialized: true, language: "en", dataPath }))

    const app = await electron.launch({
        executablePath,
        args: executablePath ? [] : [root, "--no-sandbox"],
        env: { ...process.env, NODE_ENV: "production", FS_MOCK_STORE_PATH: store },
        timeout: 60000
    })
    const errors = []
    let page

    try {
        // a small loading window opens first
        for (let i = 0; i < 120 && !page; i++) {
            page = app.windows().find((a) => a.url().includes("index.html"))
            if (!page) await new Promise((resolve) => setTimeout(resolve, 500))
        }
        if (!page) throw new Error("The main window did not open")
        page.setDefaultTimeout(20000)
        page.on("pageerror", (err) => errors.push(err.message))
        // GitHub's Macs have no video decoder and the app warns about it
        const warning = page.locator(".popup", { hasText: "Hardware video decoding is unavailable" })
        await page.addLocatorHandler(warning, () => warning.locator("button").last().click())
        console.log("App:", await app.evaluate(({ app }) => `${app.getName()}, packaged: ${app.isPackaged}, ${process.platform} ${process.arch}`))

        await page.locator("#quick_macros").waitFor()
        // clicks right after the start get lost
        await page.waitForTimeout(4000)
        console.log("✓ main screen with macros")

        if (process.platform === "darwin") {
            const titleBar = await app.evaluate(({ BrowserWindow }) => {
                const window = BrowserWindow.getAllWindows().find((a) => a.webContents.getURL().includes("index.html"))
                return window.getBounds().height - window.getContentBounds().height
            })
            if (titleBar) throw new Error(`The Mac title bar takes ${titleBar}px above the interface`)
            console.log("✓ no title bar above the interface")
        }

        const openWindows = await app.evaluate(({ BrowserWindow }) =>
            BrowserWindow.getAllWindows().map((window) => {
                const { nodeIntegration, contextIsolation } = window.webContents.getLastWebPreferences()
                window.webContents.openDevTools({ mode: "detach" })
                return { url: window.webContents.getURL(), nodeIntegration, contextIsolation }
            })
        )
        await page.waitForTimeout(500)
        const devTools = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((window) => window.webContents.isDevToolsOpened()))
        if (devTools) throw new Error("Developer tools can be opened in the built app")
        const unsafe = openWindows.filter((a) => a.nodeIntegration || !a.contextIsolation)
        if (unsafe.length) throw new Error(`Windows with direct access to the system: ${JSON.stringify(unsafe)}`)
        console.log("✓ windows have no direct access to the system, no developer tools")

        // the screen numbers (Settings > Screens) come through a preload script of their own
        await page.evaluate(() => window.api.send("OUTPUT", { channel: "IDENTIFY_SCREENS", data: [{ bounds: { x: 0, y: 0, width: 300, height: 200 } }] }))
        let screenNumber
        for (let i = 0; i < 20 && screenNumber !== "1"; i++) {
            await page.waitForTimeout(200)
            const identify = app.windows().find((a) => a.url().includes("identify.html"))
            screenNumber = await identify?.evaluate(() => document.querySelector(".number")?.textContent).catch(() => "")
        }
        if (screenNumber !== "1") throw new Error("The screen number did not show")
        console.log("✓ screen numbers")

        await page.locator("#newShowBtn").click()
        await page.locator("#name").fill("Test song")
        await page.locator(".popup button", { hasText: "Quick lyrics" }).click()
        await page.locator(".popup textarea").fill("[Verse]\nLine one\nLine two\n\n[Chorus]\nLine three\nLine four")
        await page.getByTestId("create.show.popup.new.show").click()
        await page.getByText("Line three").first().waitFor()
        console.log("✓ new song")
        await page.screenshot({ path: join(out, "main.png") })

        const openExport = async (timeout) => {
            await page.locator(".top .transfer button").click()
            await page.locator(".popup .tile", { hasText: "ProPresenter playlist" }).waitFor({ timeout })
            await page.locator("#transfer_export").click({ timeout })
            await page.locator(".popup .tile", { hasText: "Whole library" }).waitFor({ timeout })
        }
        // the warning about video can come right now, and it takes the place of the open window
        await openExport(8000).catch(() => openExport())
        await page.screenshot({ path: join(out, "import-export.png") })
        await page.locator(".popup .popup-close").click()
        await page.locator(".popup").waitFor({ state: "detached" })
        console.log("✓ import and export window")

        // on a small screen the button is only an icon
        await page.locator('.top button.mode[data-title^="Editor"]').click()
        await page.getByText("Edit all slides at once").first().click()
        console.log("✓ editor, all slides selected")

        await page.waitForTimeout(1000)
        await page.screenshot({ path: join(out, "editor.png") })
        // the list of installed fonts comes from a native module, which is only there in the built app
        if (executablePath) {
            const openFonts = () => page.locator(".textfield", { hasText: "Font family" }).locator(".dropdown-trigger").click()
            const firstFont = page.locator(".favorite-star").first()
            await openFonts()
            // the warning about video can come right now, and closing it closes the list too
            await firstFont.waitFor({ timeout: 8000 }).catch(async () => {
                await openFonts()
                await firstFont.waitFor()
            })
            const fonts = await page.locator(".favorite-star").count()
            if (fonts < 2) throw new Error(`Only ${fonts} font(s) in the list`)
            console.log(`✓ font list (${fonts} fonts)`)
            await page.screenshot({ path: join(out, "fonts.png") })
        }

        if (errors.length) throw new Error(`Errors in the window:\n${errors.join("\n")}`)
    } catch (err) {
        await page?.screenshot({ path: join(out, "failed.png") }).catch(() => {})
        throw err
    } finally {
        // closing can hang on CI
        const child = app.process()
        await Promise.race([app.close(), new Promise((resolve) => setTimeout(resolve, 8000))]).catch(() => {})
        if (child.exitCode === null) child.kill("SIGKILL")
    }
}

// GitHub checks the Mac app, and there the MIDI device can be a real one
main()
    .then(() => (process.platform === "darwin" && executablePath ? checkMidi(executablePath, out) : null))
    .then(
        () => process.exit(0),
        (err) => {
            console.error("✗", err)
            process.exit(1)
        }
    )
