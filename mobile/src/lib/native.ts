// Small wrappers around native features; they do nothing in a plain browser.
import { App } from "@capacitor/app"
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core"
import { Haptics, ImpactStyle } from "@capacitor/haptics"
import { Keyboard } from "@capacitor/keyboard"
import { StatusBar, Style } from "@capacitor/status-bar"

export const isNative = Capacitor.isNativePlatform()

export function haptic() {
    if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
}

export function setupStatusBar() {
    if (!isNative) return
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
}

/**
 * Android "Back" (button or swipe from the edge). The handler closes whatever is open and returns true;
 * when nothing is open it returns false and the app goes to the background, like other Android apps.
 */
export function setupBackButton(handler: () => boolean) {
    if (!isNative || Capacitor.getPlatform() !== "android") return
    App.addListener("backButton", () => {
        if (!handler()) App.minimizeApp().catch(() => {})
    }).catch(() => {})
}

/** Keeps text fields above the iPhone keyboard: its height goes to --kb and the app shrinks by it (Android resizes by itself). */
export function setupKeyboard() {
    if (!isNative || Capacitor.getPlatform() !== "ios") return
    const set = (height: number) => document.documentElement.style.setProperty("--kb", `${height}px`)
    Keyboard.addListener("keyboardWillShow", ({ keyboardHeight }) => set(keyboardHeight)).catch(() => {})
    Keyboard.addListener("keyboardWillHide", () => set(0)).catch(() => {})
}

/** A Mac with NT Show found on the local network (Bonjour service _freeshow._udp). */
export interface FoundMac {
    id: string
    name: string
    address: string
    port: number
}

interface DiscoveryPlugin {
    start(): Promise<void>
    stop(): Promise<void>
    addListener(event: "change", cb: (data: { services: { id: string; host?: string; port: number; ip?: string; ips?: string; name?: string }[] }) => void): Promise<PluginListenerHandle>
}
const Discovery = registerPlugin<DiscoveryPlugin>("Discovery")

/** Finds NT Show computers nearby. Calls back with the full list every time it changes. */
export async function discover(onChange: (macs: FoundMac[]) => void): Promise<() => void> {
    if (!isNative) return () => {}
    const handle = await Discovery.addListener("change", ({ services }) => {
        const macs = services
            .filter((s) => /remote/i.test(s.id))
            .map((s) => {
                const ips = (s.ips || s.ip || "").split(",").filter((ip) => ip && ip !== "localhost")
                const address = ips[0] || (s.host || "").replace(/\.$/, "")
                const name = s.name || (s.host || "").replace(/\.local\.?$/, "").replace(/-/g, " ") || "Mac"
                return { id: s.id, name, address, port: Number(s.port) || 5510 }
            })
            .filter((m) => m.address)
        onChange(macs)
    })
    await Discovery.start().catch(() => {})
    return () => {
        handle.remove()
        Discovery.stop().catch(() => {})
    }
}
