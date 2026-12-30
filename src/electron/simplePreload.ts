// Preload of the two small static windows: loading.html (version number) and identify.html (screen number).
// It runs in the sandbox, so it can only use these parts of Electron and must not import other files.

import { contextBridge, ipcRenderer } from "electron"

contextBridge.exposeInMainWorld("simpleApi", {
    getVersion: (callback: (version: string) => void) => {
        ipcRenderer.once("MAIN", (_event, msg) => {
            if (msg?.channel === "VERSION" && msg.data) callback(msg.data)
        })
        ipcRenderer.send("MAIN", { channel: "VERSION" })
    },
    onNumber: (callback: (number: number) => void) => {
        ipcRenderer.once("NUMBER", (_event, number) => callback(number))
    }
})
