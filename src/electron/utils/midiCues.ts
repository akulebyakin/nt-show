/* eslint @typescript-eslint/no-unsafe-call: 0 */

// NT Show: listens for the MIDI cues of a multitrack player (see frontend/components/actions/midiCues.ts).
// Devices can be connected at any time, so the list is checked again every few seconds.

import JZZ from "jzz"
import { ToMain } from "../../types/IPC/ToMain"
import { sendToMain } from "../IPC/main"
import { isMac } from ".."
import { getMacInputNames, prepareMidi } from "./midiSystem"

const CHECK_INTERVAL = 2000
const NOTE_ON = 0x90

type MidiCuesConfig = { enabled: boolean; input?: string }

let config: MidiCuesConfig = { enabled: false }
let checkTimer: NodeJS.Timeout | null = null
let checking = false
let lastStatus = ""

const openPorts: { [name: string]: any } = {}

export async function setMidiCues(data: MidiCuesConfig) {
    config = data
    if (config.enabled) await prepareMidi()
    if (config !== data) return // changed again while waiting

    lastStatus = "" // always answer with the current devices

    if (checkTimer) clearInterval(checkTimer)
    checkTimer = config.enabled ? setInterval(checkDevices, CHECK_INTERVAL) : null

    void checkDevices()
}

export function stopMidiCues() {
    if (checkTimer) clearInterval(checkTimer)
    checkTimer = null
    Object.keys(openPorts).forEach(closePort)
}

async function checkDevices() {
    if (checking) return
    checking = true

    try {
        const devices = await getInputNames()
        const wanted = config.enabled ? devices.filter((name) => !config.input || name === config.input) : []

        Object.keys(openPorts).forEach((name) => {
            if (!wanted.includes(name)) closePort(name)
        })
        for (const name of wanted) {
            if (!openPorts[name]) await openPort(name)
        }

        sendStatus(devices)
    } catch (err) {
        console.error("MIDI cues:", err)
    }

    checking = false
}

async function getInputNames(): Promise<string[]> {
    if (isMac) return getMacInputNames()

    const midi = await JZZ().refresh()
    return midi.info().inputs.map((a: { name: string }) => a.name)
}

async function openPort(name: string) {
    try {
        const port: any = await JZZ().openMidiIn(name)
        openPorts[name] = port
        await port.connect((msg: number[]) => {
            // a note with velocity 0 is the end of a note
            if ((msg[0] & 0xf0) !== NOTE_ON || !msg[2]) return
            sendToMain(ToMain.MIDI_CUE, { channel: (msg[0] & 0x0f) + 1, note: msg[1], value: msg[2] })
        })
    } catch (err) {
        console.error(`MIDI cues: could not open ${name}:`, err)
    }
}

function closePort(name: string) {
    try {
        openPorts[name]?.close()
    } catch (err) {
        console.error(`MIDI cues: could not close ${name}:`, err)
    }
    delete openPorts[name]
}

function sendStatus(devices: string[]) {
    const status = { devices, connected: Object.keys(openPorts) }
    const key = JSON.stringify(status)
    if (key === lastStatus) return

    lastStatus = key
    sendToMain(ToMain.MIDI_CUES_STATUS, status)
}
