// NT Show: talk to Lightkey (the lighting program on another Mac) with OSC over UDP

import Bonjour from "bonjour-service"
import { spawn } from "child_process"
import dgram from "dgram"
import net from "net"
import { isMac } from ".."
import { encodeMessage, parseBrowseLine, parseResolveLine, type LightkeyMessage } from "./lightkeyData"

type Target = { host: string; port: number }
export type LightkeyFound = { name: string; host: string; port: number }

let socket: dgram.Socket | null = null
function getSocket() {
    if (socket) return socket
    socket = dgram.createSocket("udp4")
    socket.on("error", (err) => {
        console.error("Lightkey:", err.message)
        socket?.close()
        socket = null
    })
    // don't keep the program open
    socket.unref()
    return socket
}

/** resolves to an error text, or an empty string when the messages have left this computer. Lightkey never answers. */
export async function sendToLightkey({ host, port, messages }: Target & { messages: LightkeyMessage[] }): Promise<string> {
    try {
        // one after another, so they arrive in the same order
        for (const message of messages) {
            const data = encodeMessage(message)
            await new Promise<void>((resolve, reject) => getSocket().send(data, port, host, (err) => (err ? reject(err) : resolve())))
        }
        return ""
    } catch (err) {
        const text = err instanceof Error ? err.message : String(err)
        console.error("Lightkey:", text)
        return text
    }
}

/** Lightkey also listens on TCP, and that can tell if somebody is there */
export function checkLightkey({ host, port }: Target): Promise<"ok" | "closed" | "none"> {
    return new Promise((resolve) => {
        const client = new net.Socket()
        const done = (result: "ok" | "closed" | "none") => {
            client.destroy()
            resolve(result)
        }

        client.setTimeout(3000, () => done("none"))
        client.once("connect", () => done("ok"))
        client.once("error", (err: NodeJS.ErrnoException) => done(err.code === "ECONNREFUSED" ? "closed" : "none"))
        try {
            client.connect(port, host)
        } catch {
            done("none")
        }
    })
}

const SEARCH_TIME = 3000

/** programs that announce OSC on the network, Lightkey is one of them */
export async function findLightkey(): Promise<LightkeyFound[]> {
    const found = isMac ? await findWithDnsSd() : await findWithBonjour()
    // Lightkey first
    return found.sort((a, b) => Number(/lightkey/i.test(b.name)) - Number(/lightkey/i.test(a.name)))
}

function findWithBonjour(): Promise<LightkeyFound[]> {
    return new Promise((resolve) => {
        const found: LightkeyFound[] = []
        const bonjour = new Bonjour({}, (err: any) => console.warn("Lightkey: search failed:", err?.message))
        bonjour.find({ type: "osc", protocol: "udp" }, (service) => {
            const host = service.addresses?.find((a) => net.isIPv4(a)) || service.host
            if (host && service.port) found.push({ name: service.name, host, port: service.port })
        })

        setTimeout(() => {
            bonjour.destroy()
            resolve(found)
        }, SEARCH_TIME)
    })
}

// see data/bonjour.ts for why macOS has its own way
async function findWithDnsSd(): Promise<LightkeyFound[]> {
    const lines = await runDnsSd(["-B", "_osc._udp", "local"], SEARCH_TIME)
    const names = [...new Set(lines.map(parseBrowseLine).filter((a): a is string => !!a))]

    const found = await Promise.all(
        names.map(async (name) => {
            const resolved = (await runDnsSd(["-L", name, "_osc._udp", "local"], SEARCH_TIME, (line) => !!parseResolveLine(line))).map(parseResolveLine).find(Boolean)
            return resolved ? { name, ...resolved } : null
        })
    )
    return found.filter((a): a is LightkeyFound => !!a)
}

// dns-sd runs until it is stopped
function runDnsSd(args: string[], time: number, isDone?: (line: string) => boolean): Promise<string[]> {
    return new Promise((resolve) => {
        let output = ""
        const process = spawn("dns-sd", args, {
            stdio: ["ignore", "pipe", "ignore"]
        })
        const finish = () => {
            clearTimeout(timeout)
            process.kill("SIGTERM")
            resolve(output.split("\n"))
        }
        const timeout = setTimeout(finish, time)

        process.on("error", finish)
        process.stdout.setEncoding("utf8")
        process.stdout.on("data", (data: string) => {
            output += data
            if (isDone && output.split("\n").slice(0, -1).some(isDone)) finish()
        })
    })
}
