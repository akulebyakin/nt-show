// ----- FreeShow -----
// Options for electron windows
// https://www.electronjs.org/docs/latest/api/browser-window

import type { BrowserWindowConstructorOptions } from "electron"
import { join } from "path"
import { isProd } from "./env"

// not imported from "..": that file loads this one first, so its values are still undefined here
const isMac = process.platform === "darwin"
const isLinux = process.platform === "linux"

// the same for every window: pages reach the computer only through the preload script
const secureDefaults = {
    devTools: !isProd,
    nodeIntegration: false,
    contextIsolation: true
}
// the preload script loads streamLink.ts, which needs "require" and a native module
const preloadOptions = {
    ...secureDefaults,
    preload: join(__dirname, "..", "preload"),
    sandbox: false,
    // calendars, RSS, YouTube titles, HTTP actions etc. are loaded from sites that do not send CORS headers
    webSecurity: false
}

export const loadingOptions: BrowserWindowConstructorOptions = {
    width: 500,
    height: 280,
    icon: "public/icon.png",
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    frame: false,
    webPreferences: {
        ...secureDefaults,
        preload: join(__dirname, "..", "simplePreload.js") // a sandboxed preload needs the file extension
    }
}

export const mainOptions: BrowserWindowConstructorOptions = {
    icon: "public/icon.png",
    backgroundColor: "#1a1c1f",
    titleBarStyle: isMac || isLinux ? "hidden" : "default",
    // Linux: the system draws only its window buttons, over the right (or left) end of the 56px top bar
    ...(isLinux ? { titleBarOverlay: { color: "#00000000", symbolColor: "#ffffff", height: 55 }, autoHideMenuBar: true } : {}),
    trafficLightPosition: { x: 16, y: 21 }, // mac buttons, vertically centered in the 56px top bar
    show: false,
    webPreferences: {
        ...preloadOptions,
        allowRunningInsecureContent: false,
        webviewTag: true, // website item
        backgroundThrottling: false, // allow "timers" to run in background
        autoplayPolicy: "no-user-gesture-required" // API-triggered playback (e.g. Stream Deck) has no user gesture
    }
}

export const outputOptions: BrowserWindowConstructorOptions = {
    icon: "public/icon.png",
    backgroundColor: "#000000",
    transparent: true,
    show: false,
    alwaysOnTop: true, // keep window on top of other windows
    resizable: false, // disable resizing on mac and windows
    frame: false, // hide title/buttons
    skipTaskbar: true, // hide from taskbar
    hasShadow: false,
    enableLargerThanScreen: true, //
    titleBarStyle: "default", // on mac, electron uses hiddenInset otherwise, which results in rounded corners

    // fullscreen: true,
    // type: "toolbar", // hide from taskbar
    // titleBarStyle: "hidden", // hide titlebar
    // kiosk: true, // fixed window over menu bar
    // roundedCorners: false, // disable rounded corners on mac
    // thickFrame: false, // remove window shadow and window animations on Windows
    webPreferences: {
        ...preloadOptions,
        allowRunningInsecureContent: false,
        webviewTag: true,
        backgroundThrottling: false,
        autoplayPolicy: "no-user-gesture-required"
    }
}

export const screenIdentifyOptions: BrowserWindowConstructorOptions = {
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    frame: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
        ...secureDefaults,
        preload: join(__dirname, "..", "simplePreload.js") // a sandboxed preload needs the file extension
    }
}

export const exportOptions: BrowserWindowConstructorOptions = {
    // show: !isProd,
    show: false,
    modal: true,
    frame: false,
    webPreferences: {
        ...preloadOptions,
        autoplayPolicy: "no-user-gesture-required"
    }
}

export const captureOptions: BrowserWindowConstructorOptions = {
    show: false,
    backgroundColor: "#000000",
    frame: false,
    skipTaskbar: true,
    webPreferences: {
        ...preloadOptions,
        allowRunningInsecureContent: false,
        webviewTag: true,
        backgroundThrottling: false,
        autoplayPolicy: "no-user-gesture-required",
        offscreen: true
    }
}
