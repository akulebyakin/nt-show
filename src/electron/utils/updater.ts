// Updates NT Show from inside the app: finds a newer release on GitHub, downloads it and installs it with a restart.
// The app's own version (package.json) stays the FreeShow one, so releases are compared by the NT Show version here,
// and the file and its checksum come from the GitHub release itself: no latest.yml files are needed in a release.

import { execFile } from "child_process"
import { app, autoUpdater as nativeUpdater, net } from "electron"
import { type AppUpdater, autoUpdater, Provider, type ResolvedUpdateFileInfo, type UpdateInfo } from "electron-updater"
import type { ProviderRuntimeOptions } from "electron-updater/out/providers/Provider"
import { readFileSync } from "fs"
import { join, resolve } from "path"
import { ToMain } from "../../types/IPC/ToMain"
import type { AppUpdateState } from "../../types/Updates"
import { sendToMain } from "../IPC/main"
import { saveAndClose } from "./close"
import { findUpdate, getAssetPattern, type Release } from "./releases"

const RELEASES_API = "https://api.github.com/repos/akulebyakin/nt-show/releases?per_page=50"

let state: AppUpdateState = { status: "none", version: "", changelog: "", progress: 0, canInstall: false, installsOnClose: true }
let update: ReturnType<typeof findUpdate> = null
let installing = false

function setState(changes: Partial<AppUpdateState>) {
    state = { ...state, ...changes }
    if (!installing) sendToMain(ToMain.NT_UPDATE_STATE, state)
}

/** null when the check itself failed, for example without internet */
export async function checkForUpdate({ version, includeBeta }: { version: string; includeBeta: boolean }): Promise<AppUpdateState | null> {
    // don't lose a download that is running or done
    if (state.status === "downloading" || state.status === "ready") return state

    try {
        const response = await net.fetch(RELEASES_API, { signal: AbortSignal.timeout(12_000) })
        if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
        const releases = (await response.json()) as Release[]
        const canInstall = await canInstallUpdates()

        // a download could be started during the check
        if (["downloading", "ready"].includes(state.status)) return state

        update = findUpdate(releases, version, includeBeta, getAssetPattern(process.platform, process.arch, getLinuxPackage()))
        if (update) setState({ status: "available", version: update.version, changelog: update.release.body || "", progress: 0, canInstall: canInstall && !!getSha256(), error: undefined })
        else setState({ status: "none", version: "", changelog: "", progress: 0, canInstall, error: undefined })

        return state
    } catch (err) {
        console.warn("Could not check for updates:", err)
        return null
    }
}

export async function downloadUpdate() {
    if (!update || !state.canInstall || !["available", "error"].includes(state.status)) return
    setState({ status: "downloading", progress: 0, error: undefined })

    try {
        initialize()
        await autoUpdater.checkForUpdates()
        await autoUpdater.downloadUpdate()
    } catch (err) {
        failed(err)
    }
}

/** saves and closes like a normal quit, exitApp() then calls installOnExit() */
export function restartToUpdate() {
    if (state.status !== "ready" || installing) return
    installing = true
    saveAndClose()
}

export function isInstallingUpdate() {
    return installing
}

/** the last step of closing the app: true when the updater quits and restarts it */
export function installOnExit() {
    if (!installing) return false

    console.info("Installing update", state.version)
    // the app must not stay running without a window. On Mac the system can ask for an administrator's password first
    setTimeout(() => app.exit(), process.platform === "darwin" ? 120_000 : 5000)
    autoUpdater.quitAndInstall()
    return true
}

function failed(err: unknown) {
    console.error("Update error:", err)

    // the windows are already closed: open the current version again
    if (installing) {
        app.relaunch(process.env.APPIMAGE ? { execPath: process.env.APPIMAGE } : {})
        app.exit()
        return
    }

    if (state.status === "downloading") setState({ status: "error", error: err instanceof Error ? err.message.split("\n")[0].slice(0, 200) : String(err) })
}

let initialized = false
function initialize() {
    if (initialized) return
    initialized = true

    autoUpdater.autoDownload = false
    // a downloaded update is also installed when the app is closed, except when Linux would ask for a password then
    autoUpdater.autoInstallOnAppQuit = getLinuxPackage() !== "deb"
    setState({ installsOnClose: autoUpdater.autoInstallOnAppQuit })
    // findUpdate() has compared the versions: NT Show's numbers are lower than FreeShow's in package.json
    autoUpdater.allowDowngrade = true
    // needs .blockmap files of both versions, which the releases don't have
    autoUpdater.disableDifferentialDownload = true
    autoUpdater.setFeedURL({ provider: "custom", updateProvider: ReleaseProvider })

    autoUpdater.on("error", failed)
    autoUpdater.on("download-progress", ({ percent }) => {
        if (state.status === "downloading") setState({ progress: Math.floor(percent) })
    })

    // on Mac the system also unpacks the update and checks its signature
    if (process.platform === "darwin") {
        autoUpdater.on("update-downloaded", () => setState({ progress: 100 }))
        nativeUpdater.on("update-downloaded", () => setState({ status: "ready", progress: 100 }))
    } else {
        autoUpdater.on("update-downloaded", () => setState({ status: "ready", progress: 100 }))
    }
}

/** gives electron-updater the file found by checkForUpdate() */
class ReleaseProvider extends Provider<UpdateInfo> {
    constructor(_options: unknown, _updater: AppUpdater, runtimeOptions: ProviderRuntimeOptions) {
        super(runtimeOptions)
    }

    getLatestVersion(): Promise<UpdateInfo> {
        if (!update) return Promise.reject(new Error("No update found"))
        return Promise.resolve({ version: update.version, files: [], path: "", sha512: "", releaseDate: "" })
    }

    resolveFiles(): ResolvedUpdateFileInfo[] {
        if (!update) return []
        const { name, size, browser_download_url } = update.asset
        // sha2 is what electron-updater checks when there is no sha512, it is only missing in its types
        const info = { url: name, size, sha2: getSha256() } as unknown as ResolvedUpdateFileInfo["info"]
        return [{ url: new URL(browser_download_url), info }]
    }
}

/** never install a file that can't be checked */
function getSha256() {
    return /^sha256:([0-9a-f]{64})$/i.exec(update?.asset.digest || "")?.[1].toLowerCase() || ""
}

/** electron-builder leaves a note in packages (deb, rpm), an AppImage has none */
function getLinuxPackage() {
    if (process.platform !== "linux") return ""
    try {
        return readFileSync(join(process.resourcesPath, "package-type"), "utf8").trim()
    } catch {
        return ""
    }
}

async function canInstallUpdates() {
    if (!app.isPackaged) return false
    if (process.platform === "win32") return true
    if (process.platform === "linux") return getLinuxPackage() === "deb" || !!process.env.APPIMAGE
    if (process.platform !== "darwin") return false

    // macOS only replaces an app signed with an Apple certificate, and not one opened from the disk image or "Downloads"
    if (/^\/Volumes\/|\/AppTranslocation\//.test(process.execPath)) return false
    const bundle = resolve(process.execPath, "..", "..", "..")
    return new Promise<boolean>((done) => {
        execFile("/usr/bin/codesign", ["-dv", bundle], (err, _stdout, stderr) => done(!err && /^TeamIdentifier=(?!not set)/m.test(stderr)))
    })
}
