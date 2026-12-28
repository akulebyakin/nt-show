const fs = require("fs")
const path = require("path")
const { moveHiddenFiles } = require("./dmg/hiddenFiles")

// electron-builder Arch enum: ia32 = 0, x64 = 1, armv7l = 2, arm64 = 3
const ARCH_NAMES = { 0: "ia32", 1: "x64", 2: "arm", 3: "arm64" }

function keepMatching(dir, shouldKeep) {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir)) {
        if (!shouldKeep(entry)) fs.rmSync(path.join(dir, entry), { recursive: true, force: true })
    }
}

exports.default = async function afterPack(context) {
    const platform = context.electronPlatformName // "win32" | "darwin" | "linux"
    const arch = ARCH_NAMES[context.arch] || "x64"

    if (platform === "darwin") moveHiddenFiles(context.packager.config.dmg)

    const resourcesDir = platform === "darwin" ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources") : path.join(context.appOutDir, "resources")
    const unpackedModules = path.join(resourcesDir, "app.asar.unpacked", "node_modules")
    if (!fs.existsSync(unpackedModules)) return

    // strip redundant unpacked native prebuilds that don't match the exact target OS and arch
    keepMatching(path.join(unpackedModules, "better-sqlite3", "prebuilds"), (e) => e.startsWith(`${platform}-${arch}`))
    keepMatching(path.join(unpackedModules, "koffi", "build", "koffi"), (e) => e === `${platform}_${arch}`)
    keepMatching(path.join(unpackedModules, "@julusian", "jpeg-turbo", "prebuilds"), (e) => e === `jpeg-turbo-${platform}-${arch}`)
    keepMatching(path.join(unpackedModules, "node-hid", "prebuilds"), (e) => e.endsWith(`-${platform}-${arch}`))
    const jazzTarget = platform === "win32" ? "win64" : platform === "linux" ? "linux64" : arch === "arm64" ? "macosa64" : "macos64"
    keepMatching(path.join(unpackedModules, "jazz-midi", "bin"), (e) => e === jazzTarget)

    // opus keeps the binaries of every arch built in this checkout, so building x64 + arm64 leaks Intel files into the arm64 app
    const opusDir = path.join(unpackedModules, "@discordjs", "opus")
    const opusTarget = `-${platform}-${arch}-`
    if (fs.existsSync(path.join(opusDir, "prebuild")) && fs.readdirSync(path.join(opusDir, "prebuild")).some((e) => e.includes(opusTarget))) {
        keepMatching(path.join(opusDir, "prebuild"), (e) => e.includes(opusTarget))
        fs.rmSync(path.join(opusDir, "build-tmp-napi-v3"), { recursive: true, force: true })
    }
}
