// NT Show: works around two problems of MIDI on macOS (jazz-midi, the native part of JZZ).

import { getMainWindow, isMac } from ".."

// macOS stops its MIDI service a few seconds after the last program that uses it has closed. A program that asked for
// the devices before that never sees any device again, until it is restarted. So right after the start NT Show waits
// until the service of the previous program (or of NT Show before a restart) is gone,
const SAFE_AFTER = 10000 // ms from the start of the program
// and then registers, which keeps the service running. jazz-midi does it only when it opens a device, Web MIDI at once.
const REGISTER = `(window.ntShowMidi ??= navigator.requestMIDIAccess().catch((err) => {
    window.ntShowMidi = null
    throw err
})).then(() => true)`
const MAX_WAIT = 3000

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function prepareMidi() {
    if (!isMac) return

    const tooEarly = SAFE_AFTER - process.uptime() * 1000
    if (tooEarly > 0) await wait(tooEarly)

    try {
        const isRegistered = await Promise.race([getMainWindow()?.webContents.executeJavaScript(REGISTER), wait(MAX_WAIT)])
        if (!isRegistered) console.error("MIDI: could not register in the system")
    } catch (err) {
        console.error("MIDI: could not register in the system:", err)
    }
}

// The list that JZZ reads crashes the program if a device disappears at that moment. This one skips such a device.
export function getMacInputNames(): string[] {
    return require("jazz-midi").MidiInList()
}
