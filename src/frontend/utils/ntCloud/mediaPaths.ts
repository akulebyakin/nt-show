// NT Cloud: the same file has another path on every computer. In the cloud a file is written as
// ntcloud://<sha256>/<name>, and every computer puts its own path there.

import { audioExtensions, imageExtensions, mediaExtensions, presentationExtensions, videoExtensions } from "../../values/extensions"

export interface CloudFile {
    sha: string
    name: string
}

const PREFIX = "ntcloud://"
const CLOUD_FILE = /^ntcloud:\/\/([a-f0-9]{64})\/([^/]+)$/
/** a downloaded file, see getNtMediaFolder() in electron/cloud/ntCloudMedia.ts */
const DOWNLOADED_FILE = /[/\\]nt-cloud-files[/\\]([a-f0-9]{64})[/\\]([^/\\]+)$/

const EXTENSIONS = new Set([...mediaExtensions, ...audioExtensions, ...presentationExtensions, "pdf"])

export function getFileType(name: string): "image" | "video" | "audio" | null {
    const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase()
    if (audioExtensions.includes(extension)) return "audio"
    if (videoExtensions.includes(extension)) return "video"
    if (imageExtensions.includes(extension)) return "image"
    return null
}

export function toCloudPath({ sha, name }: CloudFile) {
    return PREFIX + sha + "/" + encodeURIComponent(name)
}

export function parseCloudPath(value: string): CloudFile | null {
    const match = value.match(CLOUD_FILE)
    if (!match) return null
    try {
        return { sha: match[1], name: safeName(decodeURIComponent(match[2])) }
    } catch {
        return null
    }
}

export function parseDownloadedPath(value: string): CloudFile | null {
    const match = value.match(DOWNLOADED_FILE)
    return match ? { sha: match[1], name: match[2] } : null
}

export function isDownloadedPath(value: string) {
    return DOWNLOADED_FILE.test(value)
}

/** a name that is fine on every system and can't lead to another folder */
export function safeName(name: string) {
    const clean = [...name]
        .map((char) => (char < " " || '/\\:*?"<>|'.includes(char) ? "_" : char))
        .join("")
        .replace(/^\.+/, "_")
    if (clean.length <= 100) return clean || "file"
    const dot = clean.lastIndexOf(".")
    const extension = dot > clean.length - 10 ? clean.slice(dot) : ""
    return clean.slice(0, 100 - extension.length) + extension
}

export function isLocalMediaPath(value: string) {
    if (!/^(\/|[a-zA-Z]:[/\\]|\\\\)/.test(value) || value.length > 1000) return false
    return EXTENSIONS.has(value.slice(value.lastIndexOf(".") + 1).toLowerCase())
}

/** Copies the value with every text changed by `replace`. Parts without changes are not copied. */
export function replaceTexts<T>(value: T, replace: (text: string) => string): T {
    if (typeof value === "string") return replace(value) as T
    if (!value || typeof value !== "object") return value

    let copy: any = null
    for (const key of Object.keys(value)) {
        const old = (value as any)[key]
        const changed = replaceTexts(old, replace)
        if (changed === old) continue
        if (!copy) copy = Array.isArray(value) ? [...value] : { ...value }
        copy[key] = changed
    }
    return copy || value
}
