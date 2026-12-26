import { get, writable } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { ToMain } from "../../types/IPC/ToMain"
import type { AppUpdateState } from "../../types/Updates"
import { receiveToMain, requestMain, sendMain } from "../IPC/main"
import { NT_SHOW_VERSION } from "../values/ntShow"
import { alertUpdates, isDev, special } from "./../stores"

const RELEASES_PAGE = "https://github.com/akulebyakin/nt-show/releases/latest"
// the app often stays open for days
const CHECK_INTERVAL = 4 * 60 * 60 * 1000

export const appUpdate = writable<AppUpdateState>({ status: "none", version: "", changelog: "", progress: 0, canInstall: false, installsOnClose: true })

let listening = false
function listen() {
    if (listening) return
    listening = true
    receiveToMain(ToMain.NT_UPDATE_STATE, (state) => appUpdate.set(state))
}

/** false when the check failed, for example without internet */
export async function checkForUpdates() {
    listen()

    const includeBeta = NT_SHOW_VERSION.includes("-beta") || !!get(special).betaVersionAlert
    const state = await requestMain(Main.NT_UPDATE_CHECK, { version: NT_SHOW_VERSION, includeBeta })
    if (!state) return false

    appUpdate.set(state)
    return true
}

let interval: NodeJS.Timeout | null = null
export function startUpdateChecks() {
    if (interval) return
    interval = setInterval(checkInBackground, CHECK_INTERVAL)
    checkInBackground()
}

async function checkInBackground() {
    const download = !!get(special).autoUpdates
    if (get(isDev) || (get(alertUpdates) === false && !download)) return

    await checkForUpdates()
    if (download && get(appUpdate).status === "available" && get(appUpdate).canInstall) downloadUpdate()
}

export function downloadUpdate() {
    if (get(appUpdate).canInstall) sendMain(Main.NT_UPDATE_DOWNLOAD)
    else openDownloadPage()
}

export function restartToUpdate() {
    sendMain(Main.NT_UPDATE_INSTALL)
}

export function openDownloadPage() {
    sendMain(Main.URL, RELEASES_PAGE)
}
