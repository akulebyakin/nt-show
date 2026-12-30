// NT Cloud Worker: accounts (churches, members, invite codes) in D1,
// documents and live updates in the church's Durable Object, media files in R2.

import { ChurchRoom, json, type MemberInfo } from "./room"
import { iconResponse, isIconPath } from "./icon"
import { handleInbox } from "./inbox"
import { handleMcp } from "./mcp"
import { authorize, oauthMetadata, register, resourceMetadata, token } from "./oauth"
import { handleTelegram, setupTelegram } from "./telegram"
import { handleUploadPart } from "./uploads"
import { clientAddress, codeFailed, codeTryAllowed, DAY, inviteCode, normalizeCode, randomToken, sha256 } from "./util"

export { ChurchRoom }

export interface Env {
    DB: D1Database
    BUCKET: R2Bucket
    ROOM: DurableObjectNamespace<ChurchRoom>
    ADMIN_SECRET?: string
    /** Telegram bot (see telegram.ts): token from @BotFather and a random secret for the webhook */
    TELEGRAM_BOT_TOKEN?: string
    TELEGRAM_WEBHOOK_SECRET?: string
    /** only for tests: another address of the Bot API */
    TELEGRAM_API?: string
}

type Role = MemberInfo["role"]
const ROLES: Role[] = ["owner", "editor", "viewer"]
const VERSION = "0.4.0"

// single uploads up to 95 MB, bigger files use multipart uploads (parts of 5 MB to 95 MB)
const MAX_SINGLE_UPLOAD = 95 * 1024 * 1024

export default {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
        if (request.method === "OPTIONS") return cors(new Response(null, { status: 204 }))
        try {
            return cors(await route(request, env, ctx))
        } catch (err) {
            console.error(err)
            return cors(json({ error: "Server error" }, 500))
        }
    }
} satisfies ExportedHandler<Env>

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, "") || "/"
    const method = request.method

    if (path === "/" || path === "/api") return json({ name: "NT Cloud", version: VERSION, ok: true })

    // PUBLIC

    // app icon: for AI apps that list NT Cloud as a connector, and for browsers
    if (isIconPath(path) && (method === "GET" || method === "HEAD")) return iconResponse(path)

    if (path === "/api/churches" && method === "POST") return createChurch(request, env)
    if (path === "/api/join" && method === "POST") return join(request, env)

    // TELEGRAM BOT (checks its own secret)

    if (path === "/telegram" && method === "POST") return handleTelegram(request, env, ctx)
    if (path === "/api/telegram/setup" && method === "POST") return setupTelegram(request, env)

    // AI AGENTS: OAuth sign-in with an invite code, then MCP

    if (path === "/.well-known/oauth-authorization-server") return json(oauthMetadata(url.origin))
    if (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp") return json(resourceMetadata(url.origin))
    if (path === "/oauth/register" && method === "POST") return register(request, env)
    if (path === "/oauth/authorize" && (method === "GET" || method === "POST")) return authorize(request, env)
    if (path === "/oauth/token" && method === "POST") return token(request, env)

    // parts of a big file from an AI agent (the secret upload id in the address is the permission)
    const partMatch = path.match(/^\/api\/uploads\/([a-f0-9-]{36})\/([\w-]{20,64})\/(\d{1,4})$/)
    if (partMatch) return handleUploadPart(request, env, partMatch[1], partMatch[2], Number(partMatch[3]))

    // MEMBERS ONLY

    const member = await authenticate(request, env)
    if (!member) {
        if (path === "/mcp") return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json", "www-authenticate": `Bearer resource_metadata="${url.origin}/.well-known/oauth-protected-resource"` } })
        return json({ error: "Unauthorized" }, 401)
    }

    if (path === "/mcp") return handleMcp(request, env, member)
    if (path === "/api/catalog" && (method === "GET" || method === "PUT")) return forwardToRoom(request, env, member, "/catalog")

    if (path === "/api/me" && method === "GET") return json({ member: { id: member.memberId, name: member.memberName, role: member.role }, church: { id: member.churchId, name: member.churchName } })

    if (path === "/api/invites") {
        if (member.role !== "owner") return json({ error: "Only the owner can manage invites" }, 403)
        if (method === "POST") return createInvite(request, env, member)
        if (method === "GET") {
            const { results } = await env.DB.prepare("SELECT code, role, created_at, expires_at, uses_left FROM invites WHERE church_id = ? ORDER BY created_at DESC").bind(member.churchId).all()
            return json({ invites: results })
        }
    }
    const inviteMatch = path.match(/^\/api\/invites\/([A-Z0-9-]+)$/)
    if (inviteMatch && method === "DELETE") {
        if (member.role !== "owner") return json({ error: "Only the owner can manage invites" }, 403)
        await env.DB.prepare("DELETE FROM invites WHERE code = ? AND church_id = ?").bind(inviteMatch[1], member.churchId).run()
        return json({ ok: true })
    }

    if (path === "/api/members" && method === "GET") {
        const { results } = await env.DB.prepare("SELECT id, name, role, created_at, last_seen FROM members WHERE church_id = ? AND revoked = 0 ORDER BY created_at").bind(member.churchId).all()
        return json({ members: results })
    }
    const memberMatch = path.match(/^\/api\/members\/([a-f0-9-]+)$/)
    if (memberMatch) {
        const self = memberMatch[1] === member.memberId
        if (!self && member.role !== "owner") return json({ error: "Only the owner can manage members" }, 403)
        if (method === "DELETE") {
            await env.DB.prepare("UPDATE members SET revoked = 1 WHERE id = ? AND church_id = ?").bind(memberMatch[1], member.churchId).run()
            // an open connection keeps its rights until it closes: close it now
            await disconnectMember(env, member.churchId, memberMatch[1])
            return json({ ok: true })
        }
        if (method === "PATCH") {
            const body = (await request.json().catch(() => ({}))) as { role?: Role; name?: string }
            if (body.name) await env.DB.prepare("UPDATE members SET name = ? WHERE id = ? AND church_id = ?").bind(String(body.name).slice(0, 80), memberMatch[1], member.churchId).run()
            if (body.role && ROLES.includes(body.role) && member.role === "owner" && !self) {
                await env.DB.prepare("UPDATE members SET role = ? WHERE id = ? AND church_id = ?").bind(body.role, memberMatch[1], member.churchId).run()
                // the device reconnects at once and gets the new rights
                await disconnectMember(env, member.churchId, memberMatch[1])
            }
            return json({ ok: true })
        }
    }

    // DOCUMENTS (songs, projects, folders) and LIVE UPDATES -> the church's Durable Object

    if (path === "/api/ws") return forwardToRoom(request, env, member, "/ws" + url.search)
    if (path === "/api/docs" && method === "GET") return forwardToRoom(request, env, member, "/index")
    const docMatch = path.match(/^\/api\/docs\/([a-z]+)\/([^/]+)$/)
    if (docMatch) return forwardToRoom(request, env, member, `/docs/${docMatch[1]}/${docMatch[2]}`)

    // INBOX: files from the Telegram bot that NT Show on a computer imports (inbox.ts)

    const inboxMatch = path.match(/^\/api\/inbox(?:\/([a-f0-9-]{36})\/(claim|done))?$/)
    if (inboxMatch) return handleInbox(request, env, member, inboxMatch[1], inboxMatch[2])

    // MEDIA (content addressed by SHA-256)

    if (path === "/api/media" && method === "GET") return forwardToRoom(request, env, member, "/media")

    const mediaMatch = path.match(/^\/api\/media\/([a-f0-9]{64})(?:\/uploads(?:\/([^/]+)(?:\/(\d+|complete))?)?)?$/)
    if (mediaMatch) return media(request, env, member, mediaMatch[1], path.includes("/uploads"), mediaMatch[2], mediaMatch[3])

    return json({ error: "Not found" }, 404)
}

// ACCOUNTS

async function createChurch(request: Request, env: Env) {
    if (!env.ADMIN_SECRET || request.headers.get("x-admin-secret") !== env.ADMIN_SECRET) return json({ error: "Unauthorized" }, 401)

    const body = (await request.json().catch(() => ({}))) as { name?: string }
    const name = String(body.name || "")
        .trim()
        .slice(0, 120)
    if (!name) return json({ error: "Name is required" }, 400)

    const id = crypto.randomUUID()
    const now = Date.now()
    await env.DB.prepare("INSERT INTO churches (id, name, created_at) VALUES (?, ?, ?)").bind(id, name, now).run()

    const code = inviteCode()
    await env.DB.prepare("INSERT INTO invites (code, church_id, role, created_by, created_at, expires_at, uses_left) VALUES (?, ?, 'owner', NULL, ?, ?, 1)")
        .bind(code, id, now, now + 30 * DAY)
        .run()

    return json({ church: { id, name }, ownerInvite: code })
}

async function join(request: Request, env: Env) {
    const tries = clientAddress(request)
    if (!(await codeTryAllowed(env, tries))) return json({ error: "Too many wrong codes. Try again in 15 minutes." }, 429)
    const body = (await request.json().catch(() => ({}))) as { code?: string; name?: string }
    const code = normalizeCode(body.code)
    const name =
        String(body.name || "")
            .trim()
            .slice(0, 80) || "Device"
    if (!code) return json({ error: "Invalid code" }, 400)

    const invite = await env.DB.prepare("SELECT i.code, i.church_id, i.role, i.expires_at, i.uses_left, c.name AS church_name FROM invites i JOIN churches c ON c.id = i.church_id WHERE i.code = ?").bind(code).first<{ code: string; church_id: string; role: Role; expires_at: number | null; uses_left: number | null; church_name: string }>()
    if (!invite || (invite.expires_at && invite.expires_at < Date.now()) || (invite.uses_left !== null && invite.uses_left <= 0)) {
        await codeFailed(env, tries)
        return json({ error: "The code is not valid or has expired" }, 404)
    }

    if (invite.uses_left !== null) {
        const res = await env.DB.prepare("UPDATE invites SET uses_left = uses_left - 1 WHERE code = ? AND uses_left > 0").bind(code).run()
        if (!res.meta.changes) return json({ error: "The code is not valid or has expired" }, 404)
    }

    const token = randomToken()
    const memberId = crypto.randomUUID()
    await env.DB.prepare("INSERT INTO members (id, church_id, token_hash, name, role, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(memberId, invite.church_id, await sha256(token), name, invite.role, Date.now(), Date.now())
        .run()

    return json({ token, member: { id: memberId, name, role: invite.role }, church: { id: invite.church_id, name: invite.church_name } })
}

async function createInvite(request: Request, env: Env, member: MemberInfo) {
    const body = (await request.json().catch(() => ({}))) as { role?: Role; days?: number; uses?: number | null }
    const role: Role = body.role && ROLES.includes(body.role) ? body.role : "editor"
    const days = Math.min(Math.max(Number(body.days) || 14, 1), 365)
    const uses = body.uses === null ? null : Math.min(Math.max(Number(body.uses) || 20, 1), 1000)

    const code = inviteCode()
    const now = Date.now()
    await env.DB.prepare("INSERT INTO invites (code, church_id, role, created_by, created_at, expires_at, uses_left) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(code, member.churchId, role, member.memberId, now, now + days * DAY, uses)
        .run()
    return json({ code, role, expiresAt: now + days * DAY, uses })
}

async function authenticate(request: Request, env: Env): Promise<MemberInfo | null> {
    const header = request.headers.get("authorization") || ""
    // browsers can't set headers on a WebSocket, so there (and only there) it may come in the query:
    // a link with a token would work for anyone it is passed to and stays in logs and browser history
    const url = new URL(request.url)
    const queryToken = url.pathname.replace(/\/+$/, "") === "/api/ws" ? url.searchParams.get("token") || "" : ""
    const token = header.startsWith("Bearer ") ? header.slice(7) : queryToken
    if (!token || token.length > 200) return null

    const row = await env.DB.prepare("SELECT m.id, m.name, m.role, m.church_id, m.last_seen, c.name AS church_name FROM members m JOIN churches c ON c.id = m.church_id WHERE m.token_hash = ? AND m.revoked = 0")
        .bind(await sha256(token))
        .first<{ id: string; name: string; role: Role; church_id: string; last_seen: number | null; church_name: string }>()
    if (!row) return null

    // keep "last seen" without writing on every request
    if (!row.last_seen || Date.now() - row.last_seen > 10 * 60 * 1000) {
        await env.DB.prepare("UPDATE members SET last_seen = ? WHERE id = ?").bind(Date.now(), row.id).run()
    }

    return { churchId: row.church_id, churchName: row.church_name, memberId: row.id, memberName: row.name, role: row.role }
}

function disconnectMember(env: Env, churchId: string, memberId: string) {
    return env.ROOM.get(env.ROOM.idFromName(churchId)).disconnectMember(memberId)
}

function forwardToRoom(request: Request, env: Env, member: MemberInfo, path: string) {
    const stub = env.ROOM.get(env.ROOM.idFromName(member.churchId))
    const headers = new Headers(request.headers)
    headers.delete("authorization")
    headers.set("x-church-id", member.churchId)
    headers.set("x-church-name", encodeURIComponent(member.churchName))
    headers.set("x-member-id", member.memberId)
    headers.set("x-member-name", encodeURIComponent(member.memberName))
    headers.set("x-role", member.role)

    const url = new URL(request.url)
    // the token is not needed past this point
    const target = new URL(path, url.origin)
    target.searchParams.delete("token")
    return stub.fetch(new Request(target.toString(), { method: request.method, headers, body: request.body }))
}

// MEDIA

async function media(request: Request, env: Env, member: MemberInfo, sha: string, isUpload: boolean, uploadId?: string, part?: string) {
    const key = `churches/${member.churchId}/media/${sha}`
    const method = request.method
    const canWrite = member.role !== "viewer"

    if (!isUpload) {
        if (method === "HEAD" || method === "GET") {
            const object = method === "HEAD" ? await env.BUCKET.head(key) : await env.BUCKET.get(key, { range: request.headers, onlyIf: request.headers })
            if (!object) return json({ error: "Not found" }, 404)

            const headers = new Headers()
            object.writeHttpMetadata(headers)
            headers.set("etag", object.httpEtag)
            headers.set("accept-ranges", "bytes")
            headers.set("cache-control", "private, max-age=31536000, immutable")
            // a file is never run as a page of this site (an uploaded .html could otherwise act on the sign-in page)
            headers.set("x-content-type-options", "nosniff")
            headers.set("content-security-policy", "sandbox; default-src 'none'")
            if (object.customMetadata?.name) headers.set("x-file-name", encodeURIComponent(object.customMetadata.name))

            if (method === "HEAD" || !("body" in object)) {
                headers.set("content-length", String(object.size))
                return new Response(null, { status: method === "HEAD" ? 200 : 304, headers })
            }

            const range = (object as R2ObjectBody).range as { offset?: number; length?: number } | undefined
            if (range && request.headers.has("range")) {
                const offset = range.offset || 0
                const length = range.length ?? object.size - offset
                headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${object.size}`)
                headers.set("content-length", String(length))
                return new Response((object as R2ObjectBody).body, { status: 206, headers })
            }
            headers.set("content-length", String(object.size))
            return new Response((object as R2ObjectBody).body, { headers })
        }

        if (method === "PUT") {
            if (!canWrite) return json({ error: "Read only access" }, 403)
            const size = Number(request.headers.get("content-length") || 0)
            if (!size) return json({ error: "Content-Length is required" }, 411)
            if (size > MAX_SINGLE_UPLOAD) return json({ error: "Use a multipart upload for files over 95 MB" }, 413)

            const existing = await env.BUCKET.head(key)
            if (existing) return json({ ok: true, size: existing.size, existed: true })

            const object = await env.BUCKET.put(key, request.body, {
                sha256: sha,
                httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" },
                customMetadata: fileMeta(request, member)
            })
            return json({ ok: true, size: object?.size })
        }

        return json({ error: "Method not allowed" }, 405)
    }

    // MULTIPART UPLOAD
    if (!canWrite) return json({ error: "Read only access" }, 403)

    if (!uploadId && method === "POST") {
        const existing = await env.BUCKET.head(key)
        if (existing) return json({ existed: true, size: existing.size })
        const upload = await env.BUCKET.createMultipartUpload(key, {
            httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" },
            customMetadata: fileMeta(request, member)
        })
        return json({ uploadId: upload.uploadId })
    }
    if (!uploadId) return json({ error: "Not found" }, 404)

    const upload = env.BUCKET.resumeMultipartUpload(key, decodeURIComponent(uploadId))

    if (part === "complete" && method === "POST") {
        const body = (await request.json().catch(() => ({}))) as { parts?: R2UploadedPart[] }
        if (!Array.isArray(body.parts) || !body.parts.length) return json({ error: "Parts are required" }, 400)
        const object = await upload.complete(body.parts)
        return json({ ok: true, size: object.size })
    }
    if (part && part !== "complete" && method === "PUT") {
        if (!request.body) return json({ error: "Missing body" }, 400)
        const uploaded = await upload.uploadPart(Number(part), request.body)
        return json(uploaded)
    }
    if (!part && method === "DELETE") {
        await upload.abort()
        return json({ ok: true })
    }

    return json({ error: "Method not allowed" }, 405)
}

function fileMeta(request: Request, member: MemberInfo) {
    const name = decodeURIComponent(request.headers.get("x-file-name") || "").slice(0, 300)
    return { name, by: member.memberName.slice(0, 80) }
}

// HELPERS

function cors(response: Response) {
    // a WebSocket upgrade response can't be changed
    if (response.status === 101) return response
    const res = new Response(response.body, response)
    res.headers.set("access-control-allow-origin", "*")
    res.headers.set("access-control-allow-methods", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS")
    res.headers.set("access-control-allow-headers", "authorization, content-type, range, x-file-name, x-admin-secret, mcp-protocol-version, mcp-session-id")
    res.headers.set("access-control-expose-headers", "content-range, content-length, etag, x-file-name, www-authenticate, mcp-session-id")
    return res
}
