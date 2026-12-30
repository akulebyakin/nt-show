// ChurchRoom: one Durable Object per church.
// Holds every synced document (songs/shows, projects, folders) in its own SQLite storage,
// keeps the WebSocket of every connected device and sends each change to all of them at once.
// Changed documents are copied to R2 a minute later as a backup.

import { DurableObject } from "cloudflare:workers"
import { applyOps, diffDoc, docHash, isDocKind, normalizeDoc, pathId, stableStringify, type ClientMessage, type DocKind, type DocMeta, type LibraryFile, type Op, type PresenceUser, type ServerMessage } from "../../src/frontend/utils/ntCloud/ops"
import type { Env } from "./index"
import { storeMedia, type StoredMedia } from "./media"
import { createUploadTables, finishUpload, savePart, startUpload, uploadTarget, type PartTarget } from "./uploads"
import { insertInbox, listInbox } from "./inbox"
import { runTool, type AgentStore, type Catalog, type CloudMedia, type ToolResult } from "./agent"

export interface MemberInfo {
    churchId: string
    churchName: string
    memberId: string
    memberName: string
    role: "owner" | "editor" | "viewer"
}

interface Attachment extends PresenceUser {
    churchId: string
}

type DocRow = {
    key: string
    kind: DocKind
    id: string
    version: number
    hash: string
    name: string | null
    deleted: number
    json: string
    key_versions: string
    updated_at: number
    updated_by: string | null
    updated_by_name: string | null
    history_at: number
    backed_up: number
} & Record<string, SqlStorageValue>

type KeyVersions = Record<string, [number, string]>

export type ChangeRequest = { mode: "patch"; ops: Op[]; base: number } | { mode: "put"; doc: Record<string, unknown>; base: number } | { mode: "delete" }

export interface ChangeResult {
    ok: boolean
    status?: number
    error?: string
    version?: number
    hash?: string
    conflicts?: string[]
    changed?: boolean
    code?: string
}

// Two devices that keep turning a document back into the same states (A, B, A, B...)
// are stopped after this many returns within LOOP_WINDOW. Nothing is saved for them.
const LOOP_RETURNS = 3
const LOOP_WINDOW = 2 * 60 * 1000
type RecentChange = { hash: string; by: string; at: number }

// a WebSocket message is limited to 1 MiB, bigger changes are fetched over HTTP
const MAX_WS_MESSAGE = 900 * 1024
// one SQLite value is limited to 2 MB
const MAX_DOC_SIZE = 1900 * 1024
const BACKUP_DELAY = 60 * 1000
const HISTORY_INTERVAL = 60 * 60 * 1000

export class ChurchRoom extends DurableObject<Env> {
    sql: SqlStorage
    /** the last few states of recently changed documents (in memory only, for loop detection) */
    recent = new Map<string, RecentChange[]>()

    constructor(ctx: DurableObjectState, env: Env) {
        super(ctx, env)
        this.sql = ctx.storage.sql
        this.sql.exec(`CREATE TABLE IF NOT EXISTS docs (
            key TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            id TEXT NOT NULL,
            version INTEGER NOT NULL,
            hash TEXT NOT NULL,
            name TEXT,
            deleted INTEGER NOT NULL DEFAULT 0,
            json TEXT NOT NULL,
            key_versions TEXT NOT NULL DEFAULT '{}',
            updated_at INTEGER NOT NULL,
            updated_by TEXT,
            updated_by_name TEXT,
            history_at INTEGER NOT NULL DEFAULT 0,
            backed_up INTEGER NOT NULL DEFAULT 0
        )`)
        this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)`)
        createUploadTables(this.sql)
        // answer keep-alive pings without waking the object
        ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'))
    }

    // HTTP (called by the Worker after it checked the token)

    async fetch(request: Request): Promise<Response> {
        const member = readMember(request)
        if (!member) return json({ error: "Missing member" }, 400)
        this.rememberChurch(member)

        const url = new URL(request.url)
        const path = url.pathname

        if (path === "/ws") return this.openSocket(request, member)
        if (path === "/catalog") {
            if (request.method === "GET") return json({ catalog: this.catalog() })
            if (request.method !== "PUT") return json({ error: "Method not allowed" }, 405)
            if (member.role === "viewer") return json({ error: "Read only access" }, 403)
            const body = (await request.json().catch(() => null)) as Catalog | null
            if (!body || typeof body !== "object") return json({ error: "Invalid JSON" }, 400)
            const list = (value: unknown, extra: string[] = []) =>
                (Array.isArray(value) ? value : [])
                    .filter((a) => a && typeof a.id === "string" && typeof a.name === "string")
                    .slice(0, 2000)
                    .map((a) => Object.fromEntries([["id", a.id.slice(0, 100)], ["name", a.name.slice(0, 200)], ...extra.filter((k) => Array.isArray(a[k])).map((k) => [k, a[k].slice(0, 20).map(String)])]))
            const catalog: Catalog = { actions: list(body.actions, ["tags"]), templates: list(body.templates), overlays: list(body.overlays), device: str(body.device, 80) || member.memberName, updatedAt: Date.now() }
            this.sql.exec("INSERT INTO meta (k, v) VALUES ('catalog', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", JSON.stringify(catalog))
            return json({ ok: true })
        }
        if (path === "/media" && request.method === "GET") return json({ files: await this.mediaLibrary(member.churchId) })
        if (path === "/index" && request.method === "GET") return json({ docs: this.index(), users: this.presence() })

        const match = path.match(/^\/docs\/([a-z]+)\/([^/]+)$/)
        if (match) {
            const kind = match[1]
            const id = decodeURIComponent(match[2])
            if (!isDocKind(kind)) return json({ error: "Unknown document kind" }, 400)

            if (request.method === "GET") {
                const row = this.getRow(kind, id)
                if (!row) return json({ error: "Not found" }, 404)
                return json({ ...this.meta(row), doc: JSON.parse(row.json) })
            }

            if (member.role === "viewer") return json({ error: "Read only access" }, 403)

            let change: ChangeRequest
            if (request.method === "DELETE") change = { mode: "delete" }
            else {
                const body = (await request.json().catch(() => null)) as any
                if (!body) return json({ error: "Invalid JSON" }, 400)
                if (request.method === "PUT") change = { mode: "put", doc: body.doc, base: Number(body.base) || 0 }
                else if (request.method === "PATCH") change = { mode: "patch", ops: body.ops, base: Number(body.base) || 0 }
                else return json({ error: "Method not allowed" }, 405)
            }

            const result = this.change(kind, id, change, member, null)
            return json(result, result.ok ? 200 : result.status || 400)
        }

        return json({ error: "Not found" }, 404)
    }

    /** closes the connections of a member who was disconnected or got another role (called by the Worker over RPC) */
    async disconnectMember(memberId: string) {
        this.ctx.getWebSockets(memberId).forEach((ws) => {
            try {
                ws.close(4001, "access changed")
            } catch {
                // already closed
            }
        })
        this.broadcastPresence()
    }

    /** a file waits in the inbox (inbox.ts): computers with NT Show import it. Returns how many of them can do it now. */
    async inboxChanged(): Promise<number> {
        this.broadcast({ type: "inbox" }, null)
        return this.presence().filter((user) => user.role !== "viewer").length
    }

    // AI AGENTS (MCP tools, see agent.ts and mcp.ts), called by the Worker over RPC

    async agentTool(member: MemberInfo, name: string, args: unknown, origin = ""): Promise<ToolResult> {
        this.rememberChurch(member)
        const room = this
        const store: AgentStore = {
            churchName: member.churchName,
            list(kind) {
                return room.sql
                    .exec<DocRow>("SELECT id, name, version, updated_at, json FROM docs WHERE kind = ? AND deleted = 0", kind)
                    .toArray()
                    .map((row) => {
                        let parsed: any
                        return { id: row.id, name: row.name || "", version: row.version, updatedAt: row.updated_at, doc: () => (parsed ??= JSON.parse(row.json)) }
                    })
            },
            get(kind, id) {
                const row = room.getRow(kind, id)
                if (!row || row.deleted) return null
                return { version: row.version, doc: JSON.parse(row.json) }
            },
            change(kind, id, ops, base) {
                return room.change(kind, id, { mode: "patch", ops, base }, member, null)
            },
            catalog: () => room.catalog(),
            online: () => room.presence().map((u) => ({ name: u.name, device: u.deviceName, live: u.live || undefined, activeShow: u.activeShow })),
            mediaExists: async (sha) => !!(await room.env.BUCKET.head(`churches/${member.churchId}/media/${sha}`)),
            mediaFiles: () => room.mediaFiles(member.churchId),
            putMedia: (source, name, contentType, max) => room.putMedia(member, source, name, contentType, max),
            async startUpload(name, contentType, size) {
                const upload = await startUpload(room.sql, room.env.BUCKET, member, name, contentType, size)
                return { ...upload, url: `${origin}/api/uploads/${member.churchId}/${upload.id}` }
            },
            async finishUpload(id) {
                const finished = await finishUpload(room.sql, room.env.BUCKET, member, id)
                if (!("error" in finished)) room.broadcast({ type: "media" }, null)
                return finished
            },
            async queueImport(item) {
                const id = await insertInbox(room.env, member, item)
                return { id, computers: await room.inboxChanged() }
            },
            imports: (limit) => listInbox(room.env, member.churchId, limit)
        }
        return runTool(name, args, store, { memberId: member.memberId, memberName: member.memberName, role: member.role })
    }

    /** stores a media file (also from the Telegram bot): hashed here, where a request gets 30 s of CPU, not in the Worker (10 ms on the free plan) */
    async putMedia(member: MemberInfo, source: ReadableStream<Uint8Array> | ArrayBuffer, name: string, contentType: string, max: number): Promise<StoredMedia> {
        const stored = await storeMedia(this.env.BUCKET, source, { churchId: member.churchId, name, contentType, by: member.memberName, max })
        this.broadcast({ type: "media" }, null)
        return stored
    }

    /** the media files of the church in R2 */
    async mediaFiles(churchId: string): Promise<CloudMedia[]> {
        const prefix = `churches/${churchId}/media/`
        const files: CloudMedia[] = []
        let cursor: string | undefined
        // up to 5 000 files is plenty for a church; R2 lists 1 000 at a time
        for (let page = 0; page < 5; page++) {
            // `include` is supported by R2 but missing in older workers-types
            const options = { prefix, cursor, include: ["customMetadata"] }
            const list = await this.env.BUCKET.list(options as R2ListOptions)
            list.objects.forEach((o) => files.push({ sha: o.key.slice(prefix.length), name: o.customMetadata?.name || "", size: o.size, uploaded: o.uploaded.getTime() }))
            if (!list.truncated) break
            cursor = list.cursor
        }
        return files
    }

    /** the same files for the "NT Cloud" folder of the media library, and where each one is used */
    async mediaLibrary(churchId: string): Promise<LibraryFile[]> {
        const shows = new Set<string>()
        const projects = new Set<string>()
        const rows = this.sql.exec<{ kind: string; json: string }>("SELECT kind, json FROM docs WHERE kind IN ('show', 'project') AND deleted = 0 AND json LIKE '%ntcloud://%'")
        for (const row of rows) for (const match of row.json.matchAll(/ntcloud:\/\/([a-f0-9]{64})\//g)) (row.kind === "show" ? shows : projects).add(match[1])

        const now = Date.now()
        return (await this.mediaFiles(churchId)).filter((a) => a.name).map(({ sha, name, size, uploaded }) => ({ sha, name, size, age: Math.max(0, now - uploaded), usedIn: projects.has(sha) ? "project" : shows.has(sha) ? "show" : null }))
    }

    /** parts of a big file (uploads.ts): the Worker streams them to R2 itself */
    uploadTarget(id: string, part: number): PartTarget {
        return uploadTarget(this.sql, id, part)
    }
    saveUploadPart(id: string, part: number, etag: string) {
        savePart(this.sql, id, part, etag)
    }

    catalog(): Catalog | null {
        const row = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'catalog'").toArray()[0]
        return row ? JSON.parse(row.v) : null
    }

    // WEBSOCKETS

    openSocket(request: Request, member: MemberInfo) {
        if (request.headers.get("Upgrade") !== "websocket") return json({ error: "Expected WebSocket" }, 426)

        const pair = new WebSocketPair()
        const [client, server] = Object.values(pair)

        const url = new URL(request.url)
        const attachment: Attachment = {
            churchId: member.churchId,
            sessionId: crypto.randomUUID(),
            memberId: member.memberId,
            name: member.memberName,
            role: member.role,
            deviceName: (url.searchParams.get("device") || "").slice(0, 80) || undefined
        }

        this.ctx.acceptWebSocket(server, [member.memberId])
        server.serializeAttachment(attachment)

        send(server, { type: "hello", sessionId: attachment.sessionId, memberId: member.memberId, role: member.role, churchName: member.churchName, users: this.presence() })
        this.broadcastPresence()

        return new Response(null, { status: 101, webSocket: client })
    }

    async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
        const session = ws.deserializeAttachment() as Attachment
        if (typeof raw !== "string") return

        let msg: ClientMessage
        try {
            msg = JSON.parse(raw)
        } catch {
            return send(ws, { type: "error", message: "Invalid JSON" })
        }

        if (msg.type === "ping") return send(ws, { type: "pong" })

        if (msg.type === "presence") {
            const updated: Attachment = {
                ...session,
                deviceName: str(msg.deviceName, 80) ?? session.deviceName,
                color: str(msg.color, 20) ?? session.color,
                activeShow: str(msg.activeShow, 120),
                activePage: str(msg.activePage, 40),
                activeSlide: Number.isInteger(msg.activeSlide) ? msg.activeSlide : undefined,
                live: !!msg.live
            }
            ws.serializeAttachment(updated)
            this.broadcastPresence()
            return
        }

        if (msg.type === "patch" || msg.type === "put" || msg.type === "delete") {
            const reqId = msg.reqId
            if (!isDocKind(msg.kind) || typeof msg.id !== "string" || !msg.id) return send(ws, { type: "error", reqId, message: "Invalid document" })
            if (session.role === "viewer") return send(ws, { type: "error", reqId, message: "Read only access", code: "forbidden" })

            const member: MemberInfo = { churchId: session.churchId, churchName: "", memberId: session.memberId, memberName: session.name, role: session.role as MemberInfo["role"] }
            const change: ChangeRequest = msg.type === "patch" ? { mode: "patch", ops: msg.ops, base: Number(msg.base) || 0 } : msg.type === "put" ? { mode: "put", doc: msg.doc, base: Number(msg.base) || 0 } : { mode: "delete" }

            const result = this.change(msg.kind, msg.id, change, member, session.sessionId)
            if (!result.ok) return send(ws, { type: "error", reqId, message: result.error || "Error", code: result.code })
            return send(ws, { type: "ack", reqId, kind: msg.kind, id: msg.id, version: result.version!, hash: result.hash!, conflicts: result.conflicts?.length ? result.conflicts : undefined })
        }

        send(ws, { type: "error", message: "Unknown message" })
    }

    async webSocketClose(ws: WebSocket, code: number) {
        try {
            ws.close(code === 1005 ? 1000 : code, "closing")
        } catch {
            // already closed
        }
        this.broadcastPresence(ws)
    }

    async webSocketError(ws: WebSocket) {
        this.broadcastPresence(ws)
    }

    presence(exclude?: WebSocket): PresenceUser[] {
        return this.ctx
            .getWebSockets()
            .filter((ws) => ws !== exclude && ws.readyState === WebSocket.OPEN)
            .map((ws) => {
                const { churchId: _churchId, ...user } = (ws.deserializeAttachment() || {}) as Attachment
                return user
            })
            .filter((user) => user.sessionId)
    }

    broadcastPresence(exclude?: WebSocket) {
        this.broadcast({ type: "presence", users: this.presence(exclude) }, null, exclude)
    }

    broadcast(message: ServerMessage, skipSessionId: string | null, exclude?: WebSocket) {
        const text = JSON.stringify(message)
        this.ctx.getWebSockets().forEach((ws) => {
            if (ws === exclude) return
            if (skipSessionId && (ws.deserializeAttachment() as Attachment | null)?.sessionId === skipSessionId) return
            try {
                ws.send(text)
            } catch {
                // closed socket, removed on close event
            }
        })
    }

    // DOCUMENTS

    index(): DocMeta[] {
        return this.sql
            .exec<DocRow>("SELECT key, kind, id, version, hash, name, deleted, updated_at, updated_by_name FROM docs")
            .toArray()
            .map((row) => this.meta(row))
    }

    meta(row: Pick<DocRow, "kind" | "id" | "version" | "hash" | "name" | "deleted" | "updated_at" | "updated_by_name">): DocMeta {
        const meta: DocMeta = { kind: row.kind, id: row.id, version: row.version, hash: row.hash, updatedAt: row.updated_at }
        if (row.name) meta.name = row.name
        if (row.deleted) meta.deleted = true
        if (row.updated_by_name) meta.updatedBy = row.updated_by_name
        return meta
    }

    getRow(kind: DocKind, id: string): DocRow | null {
        const rows = this.sql.exec<DocRow>("SELECT * FROM docs WHERE key = ?", kind + ":" + id).toArray()
        return rows[0] || null
    }

    change(kind: DocKind, id: string, change: ChangeRequest, member: MemberInfo, sessionId: string | null): ChangeResult {
        if (id.length > 200) return { ok: false, error: "Invalid id" }

        const row = this.getRow(kind, id)
        const current: Record<string, any> = row ? JSON.parse(row.json) : {}
        const keyVersions: KeyVersions = row ? JSON.parse(row.key_versions || "{}") : {}
        const version = row?.version || 0
        const newVersion = version + 1
        const now = Date.now()

        if (change.mode === "delete") {
            if (!row || row.deleted) return { ok: true, version, hash: row?.hash || "", changed: false }
            this.sql.exec("UPDATE docs SET deleted = 1, version = ?, updated_at = ?, updated_by = ?, updated_by_name = ?, backed_up = 0 WHERE key = ?", newVersion, now, member.memberId, member.memberName, row.key)
            this.broadcast({ type: "deleted", kind, id, version: newVersion, by: member.memberId, byName: member.memberName }, sessionId)
            this.scheduleBackup()
            return { ok: true, version: newVersion, hash: row.hash, changed: true }
        }

        let ops: Op[]
        const conflicts: string[] = []
        const changedSince = (p: string[], base: number) => {
            const id = pathId(p)
            const own = keyVersions[id]
            if (own && own[0] > base && own[1] !== member.memberId) return true
            if (p.length === 2) {
                const parent = keyVersions[p[0]]
                if (parent && parent[0] > base && parent[1] !== member.memberId) return true
            } else {
                return Object.entries(keyVersions).some(([key, [v, by]]) => key.startsWith(p[0] + "/") && v > base && by !== member.memberId)
            }
            return false
        }

        if (change.mode === "put") {
            if (!change.doc || typeof change.doc !== "object" || Array.isArray(change.doc)) return { ok: false, error: "Invalid document" }
            ops = diffDoc(kind, current, change.doc)
            if (row && !row.deleted && change.base < version) {
                // an offline copy: keep what others changed after this device last synced
                ops = ops.filter((op) => {
                    if (!changedSince(op.p, change.base)) return true
                    conflicts.push(pathId(op.p))
                    return false
                })
            }
        } else {
            if (!Array.isArray(change.ops)) return { ok: false, error: "Invalid ops" }
            ops = change.ops.filter((op) => Array.isArray(op?.p) && op.p.length >= 1 && op.p.length <= 2 && op.p.every((k) => typeof k === "string" && k.length > 0))
            // the last change wins, but tell the sender that it overwrote someone else's change
            if (row && change.base < version) ops.forEach((op) => changedSince(op.p, change.base) && conflicts.push(pathId(op.p)))
        }

        if (!ops.length && row && !row.deleted) return { ok: true, version, hash: row.hash, conflicts, changed: false }

        const before = row && !row.deleted ? stableStringify(normalizeDoc(kind, current)) : null
        const next = normalizeDoc(kind, applyOps(current, ops))
        const text = JSON.stringify(next)
        if (text.length > MAX_DOC_SIZE) return { ok: false, status: 413, error: "Document is too large" }

        // nothing really changed (e.g. only values that are normalized away): don't save, don't send
        if (before !== null && before === stableStringify(next)) return { ok: true, version, hash: row!.hash, conflicts, changed: false }

        const hash = docHash(kind, next)
        const device = sessionId || "member:" + member.memberId
        if (row && !row.deleted && this.isLoop(row.key, row.hash, hash, device, now)) {
            console.warn(`Sync loop stopped: ${row.key}`)
            return { ok: false, status: 409, code: "loop", error: "The document keeps changing back and forth between devices" }
        }
        ops.forEach((op) => {
            const key = pathId(op.p)
            keyVersions[key] = [newVersion, member.memberId]
            // a whole map replaced: the entries inside now have this version too
            if (op.p.length === 1) Object.keys(keyVersions).forEach((k) => k.startsWith(op.p[0] + "/") && delete keyVersions[k])
        })
        const name = typeof next.name === "string" ? next.name.slice(0, 300) : null

        this.sql.exec(
            `INSERT INTO docs (key, kind, id, version, hash, name, deleted, json, key_versions, updated_at, updated_by, updated_by_name, backed_up)
             VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 0)
             ON CONFLICT(key) DO UPDATE SET version = excluded.version, hash = excluded.hash, name = excluded.name, deleted = 0, json = excluded.json,
                key_versions = excluded.key_versions, updated_at = excluded.updated_at, updated_by = excluded.updated_by, updated_by_name = excluded.updated_by_name, backed_up = 0`,
            kind + ":" + id,
            kind,
            id,
            newVersion,
            hash,
            name,
            text,
            JSON.stringify(keyVersions),
            now,
            member.memberId,
            member.memberName
        )

        // a revived (previously deleted) document is sent whole; otherwise the changed paths as saved (normalized)
        const sendOps: Op[] = row?.deleted ? Object.entries(next).map(([k, v]) => ({ p: [k], v })) : ops.map((op) => ({ p: op.p, v: valueAt(next, op.p) }))
        const message: ServerMessage = { type: "patch", kind, id, version: newVersion, hash, ops: sendOps, by: member.memberId, byName: member.memberName }
        if (JSON.stringify(message).length > MAX_WS_MESSAGE) this.broadcast({ type: "patch", kind, id, version: newVersion, hash, ops: [], fetch: true, by: member.memberId, byName: member.memberName }, sessionId)
        else this.broadcast(message, sessionId)

        this.scheduleBackup()
        return { ok: true, version: newVersion, hash, conflicts, changed: true }
    }

    /**
     * True when this change returns the document to the state it had two changes ago,
     * after another device changed it, and that already happened LOOP_RETURNS times recently.
     */
    isLoop(key: string, currentHash: string, nextHash: string, device: string, now: number): boolean {
        const list = (this.recent.get(key) || []).filter((c) => now - c.at < LOOP_WINDOW)
        if (!list.length || list[list.length - 1].hash !== currentHash) list.splice(0, list.length, { hash: currentHash, by: "", at: now })

        const candidate = [...list, { hash: nextHash, by: device, at: now }]
        let returns = 0
        for (let i = 2; i < candidate.length; i++) {
            const c = candidate[i]
            const prev = candidate[i - 1]
            if (c.hash === candidate[i - 2].hash && prev.by && prev.by !== c.by) returns++
        }
        if (returns >= LOOP_RETURNS) {
            this.recent.set(key, list)
            return true
        }

        this.recent.set(key, candidate.slice(-8))
        if (this.recent.size > 500) {
            // forget the oldest documents
            const oldest = this.recent.keys().next().value
            if (oldest !== undefined) this.recent.delete(oldest)
        }
        return false
    }

    // BACKUP TO R2

    rememberChurch(member: MemberInfo) {
        if (!member.churchId) return
        this.sql.exec("INSERT INTO meta (k, v) VALUES ('churchId', ?) ON CONFLICT(k) DO NOTHING", member.churchId)
    }

    scheduleBackup() {
        this.ctx.storage.getAlarm().then((alarm) => {
            if (!alarm) this.ctx.storage.setAlarm(Date.now() + BACKUP_DELAY)
        })
    }

    async alarm() {
        const churchId = this.sql.exec<{ v: string }>("SELECT v FROM meta WHERE k = 'churchId'").toArray()[0]?.v
        if (!churchId) return

        const rows = this.sql.exec<DocRow>("SELECT * FROM docs WHERE backed_up = 0 LIMIT 200").toArray()
        const now = Date.now()
        for (const row of rows) {
            const base = `churches/${churchId}/docs/${row.kind}/${encodeURIComponent(row.id)}`
            const body = JSON.stringify({ ...this.meta(row), doc: JSON.parse(row.json) })
            await this.env.BUCKET.put(base + ".json", body, { httpMetadata: { contentType: "application/json" } })

            let historyAt = row.history_at
            if (now - row.history_at > HISTORY_INTERVAL) {
                await this.env.BUCKET.put(`churches/${churchId}/history/${row.kind}/${encodeURIComponent(row.id)}/${row.version}.json`, body, { httpMetadata: { contentType: "application/json" } })
                historyAt = now
            }

            // the history copy is saved even if the document changed while uploading;
            // it is marked as backed up only if nothing changed
            this.sql.exec("UPDATE docs SET history_at = ?, backed_up = CASE WHEN version = ? THEN 1 ELSE backed_up END WHERE key = ?", historyAt, row.version, row.key)
        }

        const left = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM docs WHERE backed_up = 0").toArray()[0]?.n || 0
        if (left) await this.ctx.storage.setAlarm(Date.now() + (rows.length === 200 ? 1000 : BACKUP_DELAY))
    }
}

function readMember(request: Request): MemberInfo | null {
    const h = request.headers
    const memberId = h.get("x-member-id")
    const churchId = h.get("x-church-id")
    if (!memberId || !churchId) return null
    return {
        churchId,
        churchName: decodeURIComponent(h.get("x-church-name") || ""),
        memberId,
        memberName: decodeURIComponent(h.get("x-member-name") || ""),
        role: (h.get("x-role") as MemberInfo["role"]) || "viewer"
    }
}

function valueAt(doc: Record<string, any>, p: string[]): unknown {
    return p.length === 1 ? doc[p[0]] : doc[p[0]]?.[p[1]]
}

function send(ws: WebSocket, message: ServerMessage) {
    try {
        ws.send(JSON.stringify(message))
    } catch {
        // closed
    }
}

function str(value: unknown, max: number): string | undefined {
    if (typeof value !== "string") return undefined
    return value.slice(0, max)
}

export function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8" } })
}
