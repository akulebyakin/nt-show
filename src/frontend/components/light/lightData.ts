// NT Show: lights in Lightkey, the part without any app state (see light.ts)

import { readMoments, type LightMoments } from "./lightAutoData"

export type LightScene = { id: string; name: string; address: string }
export type LightSettings = {
    host: string
    port: number
    /** seconds, null = the time that is set in Lightkey */
    fade: number | null
    /** starting a scene turns the previous one off */
    oneAtATime: boolean
    scenes: LightScene[]
    /** scenes that start by themselves (see lightAuto.ts) */
    moments: LightMoments
}
export type LightMessage = { address: string; args?: (number | string)[] }

export const DEFAULT_PORT = 21600

export function getLightSettings(saved: any): LightSettings {
    const fade = Number(saved?.fade)
    const scenes = Array.isArray(saved?.scenes) ? saved.scenes : []
    return {
        host: (saved?.host || "").trim(),
        port: Number(saved?.port) || DEFAULT_PORT,
        fade: saved?.fade === null || saved?.fade === undefined || !(fade >= 0) ? null : fade,
        oneAtATime: saved?.oneAtATime !== false,
        scenes,
        moments: readMoments(saved?.moments, scenes)
    }
}

// ADDRESSES
// /live/<page>/cue/<cue>/activate | /live/<page>/frame/<frame>/cue/<cue>/activate
// /palette/<group>/<preset>/activate | /palette/<group>/<sequence>/start

type ParsedAddress = {
    on: LightMessage
    off: LightMessage | null
    hasFade: boolean
    name: string
}

const readable = (part: string) => part.replace(/_/g, " ").trim()

export function parseAddress(value: string): ParsedAddress | null {
    const [address, ...values] = (value || "").trim().split(/\s+/)
    if (!/^\/[^/]/.test(address || "")) return null

    const cue = address.match(/^(\/live\/[^/]+(?:\/frame\/[^/]+)?\/cue\/([^/]+))(?:\/(activate|deactivate|toggle))?\/?$/)
    if (cue)
        return {
            on: { address: `${cue[1]}/activate` },
            off: { address: `${cue[1]}/deactivate` },
            hasFade: true,
            name: readable(cue[2])
        }

    const preset = address.match(/^(\/palette\/(?:.+?\/)??([^/]+?))(?:\/(activate|deactivate|toggle|start|stop))?\/?$/)
    if (preset) {
        const isSequence = preset[3] === "start" || preset[3] === "stop"
        return {
            on: { address: `${preset[1]}/${isSequence ? "start" : "activate"}` },
            off: { address: `${preset[1]}/${isSequence ? "stop" : "deactivate"}` },
            hasFade: false,
            name: readable(preset[2])
        }
    }

    // any other command is sent as it is
    const args = values.map((a) => (isNaN(Number(a)) ? a : Number(a)))
    return {
        on: { address, ...(args.length ? { args } : {}) },
        off: null,
        hasFade: false,
        name: readable(address.split("/").filter(Boolean).slice(-2).join(" "))
    }
}

/** Lightkey writes spaces as "_". Characters with a special meaning in OSC are replaced with "?" (any character). */
const toAddressPart = (name: string) =>
    name
        .trim()
        .replace(/\s/g, "_")
        .replace(/[#*,/?[\]{}]/g, "?")

/** One scene per line: an address copied from Lightkey, or just the name of the cue. Without a page the cue is found on any page. */
export function readScenes(text: string, page = ""): Omit<LightScene, "id">[] {
    return text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
            if (!line.startsWith("/"))
                return {
                    name: line,
                    address: `/live/${toAddressPart(page) || "*"}/cue/${toAddressPart(line)}`
                }
            const parsed = parseAddress(line)
            return { name: parsed?.name || "", address: line }
        })
        .filter((a) => parseAddress(a.address))
}

// MESSAGES

export function getSceneMessages(scene: LightScene, isOn: boolean, settings: LightSettings, active: string[]): { messages: LightMessage[]; active: string[] } {
    const withFade = (message: LightMessage, hasFade: boolean): LightMessage => (hasFade && settings.fade !== null ? { ...message, args: [settings.fade] } : message)

    const target = parseAddress(scene.address)
    if (!target) return { messages: [], active }

    const others = active.filter((id) => id !== scene.id)
    if (!isOn)
        return {
            messages: target.off ? [withFade(target.off, target.hasFade)] : [],
            active: others
        }

    const messages = [withFade(target.on, target.hasFade)]
    // a single command (without "off") does not replace a scene
    if (!target.off) return { messages, active }
    if (!settings.oneAtATime) return { messages, active: [...others, scene.id] }

    // the new one is turned on first, so it never gets dark in between
    others.forEach((id) => {
        const other = parseAddress(settings.scenes.find((a) => a.id === id)?.address || "")
        if (other?.off && other.on.address !== target.on.address) messages.push(withFade(other.off, other.hasFade))
    })
    return { messages, active: [scene.id] }
}

export function toLevel(value: any) {
    const level = Number(value ?? 1)
    return isNaN(level) ? 1 : Math.max(0, Math.min(1, level))
}
