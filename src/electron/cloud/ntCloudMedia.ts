// NT Cloud: moves pictures, videos and audio between this computer and the church's R2 storage.
// Files are stored by the SHA-256 of their content, so the same file is never sent or stored twice.

import { app } from "electron"
import { createHash } from "crypto"
import fs from "fs"
import http from "http"
import https from "https"
import path from "path"
import { pipeline } from "stream/promises"
import { Transform } from "stream"
import { ToMain } from "../../types/IPC/ToMain"
import type { NtMediaFile, NtMediaResult, NtMediaStatus, NtMediaTransfer } from "../../types/NtCloud"
import { sendToMain } from "../IPC/main"

const MB = 1024 * 1024
/** the server takes up to 95 MB in one request */
const MAX_SINGLE_UPLOAD = 90 * MB
const PART_SIZE = 50 * MB
const PART_TRIES = 3
/** never fill up the disk of the computer that runs the show */
const MIN_FREE_SPACE = 5 * 1024 * MB
const REQUEST_TIMEOUT = 60000

export function getNtMediaFolder() {
    return path.join(app.getPath("userData"), "nt-cloud-files")
}

const isSha = (sha: unknown): sha is string => typeof sha === "string" && /^[a-f0-9]{64}$/.test(sha)

/** files that can't be read are left out */
export async function ntMediaInfo({ paths }: { paths: string[] }): Promise<NtMediaFile[]> {
    const files: NtMediaFile[] = []
    for (const filePath of paths) {
        const stat = await fs.promises.stat(filePath).catch(() => null)
        if (stat?.isFile() && stat.size) files.push({ path: filePath, size: stat.size, modified: Math.floor(stat.mtimeMs) })
    }
    return files
}

export async function ntMediaHash({ path: filePath }: { path: string }): Promise<string> {
    try {
        const hash = createHash("sha256")
        await pipeline(fs.createReadStream(filePath, { highWaterMark: MB }), hash)
        return hash.digest("hex")
    } catch (err) {
        console.error("NT Cloud: could not read the file", err)
        return ""
    }
}

export async function ntMediaStatus(): Promise<NtMediaStatus> {
    const folder = getNtMediaFolder()
    let size = 0
    let count = 0
    const shas = await fs.promises.readdir(folder).catch(() => [] as string[])
    for (const sha of shas) {
        if (!isSha(sha)) continue
        const names = await fs.promises.readdir(path.join(folder, sha)).catch(() => [] as string[])
        for (const name of names) {
            const stat = await fs.promises.stat(path.join(folder, sha, name)).catch(() => null)
            if (!stat?.isFile()) continue
            size += stat.size
            if (!name.endsWith(".part")) count++
        }
    }
    return { folder, size, count }
}

// REQUESTS

interface RequestOptions {
    method: string
    token: string
    headers?: Record<string, string | number>
    body?: string | fs.ReadStream
    onChunk?: (size: number) => void
}

function open(url: string, { method, token, headers = {}, body, onChunk }: RequestOptions): Promise<http.IncomingMessage> {
    return new Promise((resolve, reject) => {
        const { protocol, hostname } = new URL(url)
        // the token must not travel unprotected, except to a test server on this computer
        if (protocol !== "https:" && !["127.0.0.1", "localhost"].includes(hostname)) return reject(new Error("NT Cloud needs an https address"))

        const req = (protocol === "https:" ? https : http).request(url, { method, headers: { authorization: "Bearer " + token, ...headers } }, (res) => {
            // the server may answer before it has read everything
            if (body && typeof body !== "string") body.destroy()
            resolve(res)
        })
        req.setTimeout(REQUEST_TIMEOUT, () => req.destroy(new Error("No answer from NT Cloud")))
        req.on("error", reject)

        if (!body || typeof body === "string") {
            req.end(body)
            return
        }
        body.on("data", (chunk) => onChunk?.(chunk.length))
        body.on("error", (err) => req.destroy(err))
        body.pipe(req)
    })
}

async function requestJson(url: string, options: RequestOptions): Promise<any> {
    const res = await open(url, options)
    const chunks: Buffer[] = []
    for await (const chunk of res) chunks.push(chunk as Buffer)
    let data: any = {}
    try {
        data = JSON.parse(Buffer.concat(chunks).toString() || "{}")
    } catch {
        // not JSON: the status tells enough
    }
    const status = res.statusCode || 0
    if (status < 200 || status >= 300) throw Object.assign(new Error(data.error || `Error ${status}`), { status })
    return data
}

/** tells the app about the progress, at most a few times a second */
function progressReporter(sha: string, direction: "up" | "down", total: number, done = 0) {
    let last = 0
    return (size: number) => {
        done += size
        if (Date.now() - last < 300) return
        last = Date.now()
        sendToMain(ToMain.NT_MEDIA_PROGRESS, { sha, direction, done, total })
    }
}

function failed(err: any): NtMediaResult {
    console.error("NT Cloud media:", err?.message || err)
    return { ok: false, error: String(err?.message || err), status: err?.status }
}

// UPLOAD

export async function ntMediaUpload({ url, token, sha, path: filePath }: NtMediaTransfer): Promise<NtMediaResult> {
    if (!isSha(sha)) return { ok: false, error: "Invalid file" }
    const address = `${url}/api/media/${sha}`

    try {
        const { size } = await fs.promises.stat(filePath)

        const existing = await open(address, { method: "HEAD", token })
        existing.resume()
        if (existing.statusCode === 200) return { ok: true, size }
        if (existing.statusCode !== 404) throw Object.assign(new Error(`Error ${existing.statusCode}`), { status: existing.statusCode })

        const headers = { "x-file-name": encodeURIComponent(path.basename(filePath)), "content-type": "application/octet-stream" }
        const report = progressReporter(sha, "up", size)

        if (size <= MAX_SINGLE_UPLOAD) {
            await requestJson(address, { method: "PUT", token, headers: { ...headers, "content-length": size }, body: fs.createReadStream(filePath), onChunk: report })
            return { ok: true, size }
        }

        const upload = await requestJson(address + "/uploads", { method: "POST", token, headers })
        if (upload.existed) return { ok: true, size }

        const uploadAddress = `${address}/uploads/${encodeURIComponent(upload.uploadId)}`
        try {
            const parts: any[] = []
            for (let start = 0; start < size; start += PART_SIZE) {
                const end = Math.min(start + PART_SIZE, size)
                parts.push(await uploadPart(`${uploadAddress}/${parts.length + 1}`, token, filePath, start, end, report))
            }
            await requestJson(uploadAddress + "/complete", { method: "POST", token, headers: { "content-type": "application/json" }, body: JSON.stringify({ parts }) })
        } catch (err) {
            await requestJson(uploadAddress, { method: "DELETE", token }).catch(() => null)
            throw err
        }
        return { ok: true, size }
    } catch (err) {
        return failed(err)
    }
}

async function uploadPart(url: string, token: string, filePath: string, start: number, end: number, report: (size: number) => void) {
    for (let attempt = 1; ; attempt++) {
        let sent = 0
        const onChunk = (size: number) => {
            sent += size
            report(size)
        }
        try {
            return await requestJson(url, { method: "PUT", token, headers: { "content-length": end - start }, body: fs.createReadStream(filePath, { start, end: end - 1 }), onChunk })
        } catch (err) {
            report(-sent)
            if (attempt >= PART_TRIES) throw err
            await new Promise((resolve) => setTimeout(resolve, 1000 * attempt))
        }
    }
}

// DOWNLOAD

const downloads = new Map<string, Promise<NtMediaResult>>()
export function ntMediaDownload(data: NtMediaTransfer): Promise<NtMediaResult> {
    const running = downloads.get(data.path)
    if (running) return running
    const started = download(data).finally(() => downloads.delete(data.path))
    downloads.set(data.path, started)
    return started
}

async function download({ url, token, sha, path: filePath }: NtMediaTransfer): Promise<NtMediaResult> {
    // the name comes from another computer: only write to the folder of this file
    if (!isSha(sha) || path.dirname(path.resolve(filePath)) !== path.join(getNtMediaFolder(), sha)) return { ok: false, error: "Invalid file" }

    const partPath = filePath + ".part"
    try {
        const ready = await fs.promises.stat(filePath).catch(() => null)
        if (ready?.isFile()) return { ok: true, size: ready.size }

        await fs.promises.mkdir(path.dirname(filePath), { recursive: true })
        // go on where the last try stopped
        const loaded = (await fs.promises.stat(partPath).catch(() => null))?.size || 0

        const res = await open(`${url}/api/media/${sha}`, { method: "GET", token, headers: loaded ? { range: `bytes=${loaded}-` } : {} })
        const status = res.statusCode || 0
        const isRest = status === 206
        if (status !== 200 && !isRest) {
            res.resume()
            // nothing left to load, or the file on the server is another one: start over next time
            if (loaded) await fs.promises.rm(partPath, { force: true })
            throw Object.assign(new Error(`Error ${status}`), { status })
        }

        const start = isRest ? loaded : 0
        const left = Number(res.headers["content-length"] || 0)
        const { bavail, bsize } = await fs.promises.statfs(path.dirname(filePath))
        if (bavail * bsize - left < MIN_FREE_SPACE) {
            res.destroy()
            throw Object.assign(new Error("Not enough free space on the disk"), { status: 507 })
        }

        const report = progressReporter(sha, "down", start + left, start)
        const counter = new Transform({
            transform(chunk, _encoding, callback) {
                report(chunk.length)
                callback(null, chunk)
            }
        })
        await pipeline(res, counter, fs.createWriteStream(partPath, { flags: isRest ? "a" : "w" }))

        if ((await ntMediaHash({ path: partPath })) !== sha) {
            await fs.promises.rm(partPath, { force: true })
            throw new Error("The file was damaged on the way")
        }
        await fs.promises.rename(partPath, filePath)
        return { ok: true, size: start + left }
    } catch (err) {
        return failed(err)
    }
}
