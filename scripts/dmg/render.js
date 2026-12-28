// Draws the background of the Mac install window: public/dmg.png and public/dmg@2x.png (for Retina screens).
// Usage: node scripts/dmg/render.js (needs Playwright Chromium)
const path = require("path")
const { pathToFileURL } = require("url")
const { chromium } = require("playwright")

const page = pathToFileURL(path.join(__dirname, "background.html")).href
const output = path.join(__dirname, "..", "..", "public")

async function render(browser, scale, name) {
    const tab = await browser.newPage({ viewport: { width: 600, height: 400 }, deviceScaleFactor: scale })
    await tab.goto(page)
    await tab.evaluate(() => document.fonts.ready)
    await tab.screenshot({ path: path.join(output, name) })
    await tab.close()
}

async function main() {
    const browser = await chromium.launch()
    await render(browser, 1, "dmg.png")
    await render(browser, 2, "dmg@2x.png")
    await browser.close()
}

main()
