// Big files sent by an AI agent straight from the computer that has them, without a public link.
//
// start_media_upload gives a secret address, the agent PUTs the file there in parts (a request to a Worker is
// limited to 100 MB), finish_media_upload puts them together. The parts go into an R2 multipart upload under a
// temporary key; the SHA-256 is counted at the end, in the Durable Object (see media.ts about CPU limits).
// What was started is kept in the Durable Object, so finishing can be repeated if the answer got lost.

import { hashStream, mediaKey, moveMedia, type StoredMedia } from "./media"
import type { Env } from "./index"
import { json, type MemberInfo } from "./room"
import { DAY, randomToken } from "./util"

/** R2 wants every part but the last to be the same size */
export const UPLOAD_PART_SIZE = 50 * 1024 * 1024
/** an address works for a day; R2 itself drops unfinished uploads after a week */
const UPLOAD_LIFETIME = DAY

type UploadRow = { id: string; temp_key: string; r2_id: string; name: string; content_type: string; size: number; created_at: number; joined: number; sha: string | null }

export interface StartedUpload {
    id: string
    parts: number
    partSize: number
}
export type FinishedUpload = { error: string } | { name: string; stored: StoredMedia; repeated: boolean }
export type PartTarget = { status: number; error: string } | { key: string; uploadId: string; size: number }

export function createUploadTables(sql: SqlStorage) {
    sql.exec(`CREATE TABLE IF NOT EXISTS uploads (
        id TEXT PRIMARY KEY,
        temp_key TEXT NOT NULL,
        r2_id TEXT NOT NULL,
        name TEXT NOT NULL,
        content_type TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        joined INTEGER NOT NULL DEFAULT 0,
        sha TEXT
    )`)
    sql.exec(`CREATE TABLE IF NOT EXISTS upload_parts (id TEXT NOT NULL, part INTEGER NOT NULL, etag TEXT NOT NULL, PRIMARY KEY (id, part))`)
}

export async function startUpload(sql: SqlStorage, bucket: R2Bucket, member: MemberInfo, name: string, contentType: string, size: number): Promise<StartedUpload> {
    await dropOldUploads(sql, bucket)
    const id = randomToken().slice(4)
    const tempKey = `churches/${member.churchId}/uploading/${crypto.randomUUID()}`
    const upload = await bucket.createMultipartUpload(tempKey)
    sql.exec("INSERT INTO uploads (id, temp_key, r2_id, name, content_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", id, tempKey, upload.uploadId, name, contentType, size, Date.now())
    return { id, parts: partCount(size), partSize: UPLOAD_PART_SIZE }
}

/** where a part goes, and how big it must be */
export function uploadTarget(sql: SqlStorage, id: string, part: number): PartTarget {
    const row = findUpload(sql, id)
    if (!row) return { status: 404, error: "This upload does not exist or is too old: start a new one" }
    if (row.joined) return { status: 409, error: "This upload is finished already" }
    const parts = partCount(row.size)
    if (part < 1 || part > parts) return { status: 400, error: `This file has parts 1 to ${parts}` }
    return { key: row.temp_key, uploadId: row.r2_id, size: part < parts ? UPLOAD_PART_SIZE : row.size - (parts - 1) * UPLOAD_PART_SIZE }
}

export function savePart(sql: SqlStorage, id: string, part: number, etag: string) {
    sql.exec("INSERT INTO upload_parts (id, part, etag) VALUES (?, ?, ?) ON CONFLICT(id, part) DO UPDATE SET etag = excluded.etag", id, part, etag)
}

export async function finishUpload(sql: SqlStorage, bucket: R2Bucket, member: MemberInfo, id: string): Promise<FinishedUpload> {
    const row = findUpload(sql, id)
    if (!row) return { error: "This upload does not exist or is too old: start a new one" }
    if (row.sha) return { name: row.name, stored: { sha: row.sha, size: row.size, existed: true }, repeated: true }

    if (!row.joined) {
        const sent = sql.exec<{ part: number; etag: string }>("SELECT part, etag FROM upload_parts WHERE id = ? ORDER BY part", id).toArray()
        const missing = Array.from({ length: partCount(row.size) }, (_, i) => i + 1).filter((n) => !sent.some((p) => p.part === n))
        if (missing.length) return { error: `These parts are not uploaded yet: ${missing.join(", ")}. Send them, then finish again.` }
        await bucket.resumeMultipartUpload(row.temp_key, row.r2_id).complete(sent.map((p) => ({ partNumber: p.part, etag: p.etag })))
        sql.exec("UPDATE uploads SET joined = 1 WHERE id = ?", id)
    }

    const file = await bucket.get(row.temp_key)
    if (!file) return { error: "The uploaded file is gone: start a new upload" }
    const sha = await hashStream(file.body)
    const meta = { httpMetadata: { contentType: row.content_type }, customMetadata: { name: row.name.slice(0, 300), by: member.memberName.slice(0, 80) } }
    const existed = await moveMedia(bucket, row.temp_key, mediaKey(member.churchId, sha), sha, meta)
    sql.exec("UPDATE uploads SET sha = ? WHERE id = ?", sha, id)
    await bucket.delete(row.temp_key)
    return { name: row.name, stored: { sha, size: row.size, existed }, repeated: false }
}

/** PUT /api/uploads/<church>/<upload>/<part>: no sign-in, the secret upload id in the address is the permission */
export async function handleUploadPart(request: Request, env: Env, churchId: string, id: string, part: number): Promise<Response> {
    if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405)
    // a made-up church must not create a Durable Object
    if (!(await env.DB.prepare("SELECT 1 FROM churches WHERE id = ?").bind(churchId).first())) return json({ error: "Not found" }, 404)

    const room = env.ROOM.get(env.ROOM.idFromName(churchId))
    const target = await room.uploadTarget(id, part)
    if ("error" in target) return json({ error: target.error }, target.status)
    const size = Number(request.headers.get("content-length") || 0)
    if (size !== target.size || !request.body) return json({ error: `Part ${part} must be ${target.size} bytes, got ${size}` }, 400)

    const uploaded = await env.BUCKET.resumeMultipartUpload(target.key, target.uploadId).uploadPart(part, request.body)
    await room.saveUploadPart(id, part, uploaded.etag)
    return json({ ok: true, part })
}

/** a shell command that sends the whole file, for macOS and Linux */
export function uploadCommand(url: string, upload: StartedUpload) {
    return `FILE='path/to/file'; for i in $(seq 1 ${upload.parts}); do tail -c +$(( (i - 1) * ${upload.partSize} + 1 )) "$FILE" | head -c ${upload.partSize} | curl -fsS --retry 3 -X PUT -H 'content-type: application/octet-stream' --data-binary @- "${url}/$i" || break; done`
}

function partCount(size: number) {
    return Math.ceil(size / UPLOAD_PART_SIZE)
}

function findUpload(sql: SqlStorage, id: string) {
    return sql.exec<UploadRow>("SELECT * FROM uploads WHERE id = ? AND created_at > ?", id, Date.now() - UPLOAD_LIFETIME).toArray()[0]
}

async function dropOldUploads(sql: SqlStorage, bucket: R2Bucket) {
    for (const row of sql.exec<UploadRow>("SELECT * FROM uploads WHERE created_at <= ?", Date.now() - UPLOAD_LIFETIME).toArray()) {
        try {
            if (!row.joined) await bucket.resumeMultipartUpload(row.temp_key, row.r2_id).abort()
            else if (!row.sha) await bucket.delete(row.temp_key)
        } catch (err) {
            // R2 has dropped it already
            console.warn("old upload", err)
        }
        sql.exec("DELETE FROM upload_parts WHERE id = ?", row.id)
        sql.exec("DELETE FROM uploads WHERE id = ?", row.id)
    }
}
