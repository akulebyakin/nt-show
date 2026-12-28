// Draws the background of the Mac install window: scripts/dmg/background.tiff.
// Usage: node scripts/dmg/render.js (needs Playwright Chromium, and Python with Pillow)
const fs = require("fs")
const os = require("os")
const path = require("path")
const { execFileSync } = require("child_process")
const { pathToFileURL } = require("url")
const { chromium } = require("playwright")

async function main() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "dmg-"))
    const picture = path.join(folder, "background.png")

    const browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1800, height: 1200 }, deviceScaleFactor: 2 })
    await page.goto(pathToFileURL(path.join(__dirname, "background.html")).href)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: picture })
    await browser.close()

    execFileSync("python3", [path.join(__dirname, "tiff.py"), picture], { stdio: "inherit" })
    fs.rmSync(folder, { recursive: true })
}

main()
