// End-to-end test of NT Cloud against `wrangler dev` (local D1, R2 and Durable Objects).
// Run: npm test   (or NT_CLOUD_URL=https://... ADMIN_SECRET=... node --test test/e2e.test.mjs)

import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { createServer } from "node:http"
import { after, before, test } from "node:test"
import assert from "node:assert/strict"

const PORT = 8799
let BASE = process.env.NT_CLOUD_URL || `http://127.0.0.1:${PORT}`
const SECRET = process.env.ADMIN_SECRET || "test-secret"
let server = null

// a stand-in for the Telegram Bot API: records what the bot sends and serves files
const TG_PORT = 8798
const TG_SECRET = "hook-secret"
const tgCalls = []
const tgFiles = {}
let tgMessageId = 1000
const telegramApi = createServer((req, res) => {
    let body = ""
    req.on("data", (d) => (body += d))
    req.on("end", () => {
        const file = req.url.match(/^\/file\/bottest-token\/(.+)$/)
        if (file) {
            const data = tgFiles[decodeURIComponent(file[1])]
            res.writeHead(data ? 200 : 404)
            return res.end(data)
        }
        const method = req.url.match(/^\/bottest-token\/(\w+)$/)?.[1]
        const params = body ? JSON.parse(body) : {}
        tgCalls.push({ method, params })
        let result = true
        if (method === "sendMessage") result = { message_id: ++tgMessageId, chat: { id: params.chat_id }, text: params.text }
        if (method === "getMe") result = { id: 1, username: "nt_test_bot" }
        if (method === "copyMessages") result = params.message_ids.map((message_id) => ({ message_id }))
        if (method === "getFile") result = { file_id: params.file_id, file_path: "documents/" + params.file_id }
        res.writeHead(200, { "content-type": "application/json" })
        res.end(JSON.stringify({ ok: true, result }))
    })
})

before(async () => {
    if (process.env.NT_CLOUD_URL) return
    await new Promise((resolve) => telegramApi.listen(TG_PORT, "127.0.0.1", resolve))
    const telegramVars = ["--var", "TELEGRAM_BOT_TOKEN:test-token", "--var", `TELEGRAM_WEBHOOK_SECRET:${TG_SECRET}`, "--var", `TELEGRAM_API:http://127.0.0.1:${TG_PORT}`]
    server = spawn("npx", ["wrangler", "dev", "--local", "--port", String(PORT), "--ip", "127.0.0.1", ...telegramVars], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } })
    let log = ""
    server.stdout.on("data", (d) => (log += d))
    server.stderr.on("data", (d) => (log += d))
    for (let i = 0; i < 120; i++) {
        try {
            const res = await fetch(BASE + "/")
            if (res.ok) return
        } catch {}
        await sleep(500)
    }
    throw new Error("wrangler dev did not start:\n" + log)
})

after(() => {
    telegramApi.close()
    // wrangler starts child processes: stop the whole group
    if (server?.pid) {
        try {
            process.kill(-server.pid)
        } catch {}
    }
})

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function api(path, { token, method = "GET", body, headers = {} } = {}) {
    const res = await fetch(BASE + path, {
        method,
        headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(body && !(body instanceof Uint8Array) ? { "content-type": "application/json" } : {}), ...headers },
        body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined
    })
    const text = await res.text()
    let data = text
    try {
        data = JSON.parse(text)
    } catch {}
    return { status: res.status, data, headers: res.headers }
}

function socket(token, device) {
    const ws = new WebSocket(BASE.replace(/^http/, "ws") + `/api/ws?token=${encodeURIComponent(token)}&device=${encodeURIComponent(device)}`)
    const messages = []
    const waiters = []
    ws.addEventListener("message", (e) => {
        const msg = JSON.parse(e.data)
        messages.push(msg)
        waiters.slice().forEach((w) => w.check())
    })
    const next = (filter, timeout = 5000) =>
        new Promise((resolve, reject) => {
            const waiter = {
                check() {
                    const index = messages.findIndex(filter)
                    if (index < 0) return
                    const [msg] = messages.splice(index, 1)
                    waiters.splice(waiters.indexOf(waiter), 1)
                    clearTimeout(timer)
                    resolve(msg)
                }
            }
            const timer = setTimeout(() => {
                waiters.splice(waiters.indexOf(waiter), 1)
                reject(new Error("Timed out waiting, got: " + JSON.stringify(messages)))
            }, timeout)
            waiters.push(waiter)
            waiter.check()
        })
    const opened = new Promise((resolve, reject) => {
        ws.addEventListener("open", resolve)
        ws.addEventListener("error", reject)
    })
    return { ws, next, opened, send: (m) => ws.send(JSON.stringify(m)), messages }
}

let owner, editor, viewer

test("church, invites and members", async () => {
    const denied = await api("/api/churches", { method: "POST", body: { name: "Test" } })
    assert.equal(denied.status, 401)

    const created = await api("/api/churches", { method: "POST", body: { name: "Церковь Новый Завет" }, headers: { "x-admin-secret": SECRET } })
    assert.equal(created.status, 200, JSON.stringify(created.data))
    assert.match(created.data.ownerInvite, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/)

    const joined = await api("/api/join", { method: "POST", body: { code: created.data.ownerInvite.toLowerCase().replace("-", " "), name: "Andrei MacBook" } })
    assert.equal(joined.status, 200, JSON.stringify(joined.data))
    assert.equal(joined.data.member.role, "owner")
    owner = joined.data.token

    // owner invite is single use
    const again = await api("/api/join", { method: "POST", body: { code: created.data.ownerInvite, name: "x" } })
    assert.equal(again.status, 404)

    const me = await api("/api/me", { token: owner })
    assert.equal(me.data.church.name, "Церковь Новый Завет")

    const inviteEditor = await api("/api/invites", { token: owner, method: "POST", body: { role: "editor" } })
    const inviteViewer = await api("/api/invites", { token: owner, method: "POST", body: { role: "viewer", uses: 1 } })
    editor = (await api("/api/join", { method: "POST", body: { code: inviteEditor.data.code, name: "Editor iMac" } })).data.token
    viewer = (await api("/api/join", { method: "POST", body: { code: inviteViewer.data.code, name: "Phone" } })).data.token
    assert.ok(editor && viewer)

    const editorInvite = await api("/api/invites", { token: editor, method: "POST", body: {} })
    assert.equal(editorInvite.status, 403)

    const members = await api("/api/members", { token: owner })
    assert.equal(members.data.members.length, 3)

    assert.equal((await api("/api/me", { token: "ntc_wrong" })).status, 401)
})

test("live changes reach other devices and merge per slide", async () => {
    const a = socket(owner, "Operator Mac")
    const b = socket(editor, "Editor iMac")
    await Promise.all([a.opened, b.opened])
    await a.next((m) => m.type === "hello")
    await b.next((m) => m.type === "hello")
    const presence = await a.next((m) => m.type === "presence" && m.users.length === 2)
    assert.deepEqual(presence.users.map((u) => u.deviceName).sort(), ["Editor iMac", "Operator Mac"])

    const show = {
        name: "Великий Бог",
        category: "song",
        settings: { activeLayout: "L1", template: null },
        timestamps: { created: 1, modified: 1, used: 5 },
        meta: {},
        slides: { s1: { group: "Куплет 1", color: null, settings: {}, notes: "", items: [{ lines: [{ text: [{ value: "Строка 1" }] }] }] }, s2: { group: "Припев", color: null, settings: {}, notes: "", items: [] } },
        layouts: { L1: { name: "Default", notes: "", slides: [{ id: "s1" }, { id: "s2" }] } },
        media: {}
    }

    a.send({ type: "put", reqId: "1", kind: "show", id: "show1", base: 0, doc: show })
    const ack1 = await a.next((m) => m.type === "ack" && m.reqId === "1")
    assert.equal(ack1.version, 1)
    const got = await b.next((m) => m.type === "patch" && m.id === "show1")
    assert.equal(got.version, 1)
    assert.equal(got.byName, "Andrei MacBook")

    // the per-device "used" timestamp is not synced
    const stored = await api("/api/docs/show/show1", { token: editor })
    assert.equal(stored.data.doc.timestamps.used, undefined)
    assert.equal(stored.data.doc.slides.s1.group, "Куплет 1")

    // two devices change different slides at the same time: both changes stay
    a.send({ type: "patch", reqId: "2", kind: "show", id: "show1", base: 1, ops: [{ p: ["slides", "s1"], v: { ...show.slides.s1, notes: "от оператора" } }] })
    b.send({ type: "patch", reqId: "3", kind: "show", id: "show1", base: 1, ops: [{ p: ["slides", "s2"], v: { ...show.slides.s2, notes: "от редактора" } }] })
    const ackA = await a.next((m) => m.type === "ack" && m.reqId === "2")
    const ackB = await b.next((m) => m.type === "ack" && m.reqId === "3")
    assert.equal(ackA.conflicts, undefined)
    assert.equal(ackB.conflicts, undefined)
    const merged = (await api("/api/docs/show/show1", { token: viewer })).data
    assert.equal(merged.version, 3)
    assert.equal(merged.doc.slides.s1.notes, "от оператора")
    assert.equal(merged.doc.slides.s2.notes, "от редактора")

    // same slide from an old version: last change wins and the sender is told
    b.send({ type: "patch", reqId: "4", kind: "show", id: "show1", base: 1, ops: [{ p: ["slides", "s1"], v: { ...show.slides.s1, notes: "перезапись" } }] })
    const ack4 = await b.next((m) => m.type === "ack" && m.reqId === "4")
    assert.deepEqual(ack4.conflicts, ["slides/s1"])

    // the hash the server reports matches the stored document
    const index = (await api("/api/docs", { token: viewer })).data
    const entry = index.docs.find((d) => d.id === "show1")
    assert.equal(entry.version, 4)
    assert.equal(entry.name, "Великий Бог")

    // an offline copy does not undo what others changed meanwhile
    a.send({ type: "put", reqId: "5", kind: "show", id: "show1", base: 1, doc: { ...show, name: "Великий Бог (оффлайн)" } })
    const ack5 = await a.next((m) => m.type === "ack" && m.reqId === "5")
    assert.ok(ack5.conflicts.includes("slides/s1"))
    const afterOffline = (await api("/api/docs/show/show1", { token: owner })).data.doc
    assert.equal(afterOffline.name, "Великий Бог (оффлайн)")
    assert.equal(afterOffline.slides.s1.notes, "перезапись")
    assert.equal(afterOffline.slides.s2.notes, "от редактора")

    // viewers can't write
    const v = socket(viewer, "Phone")
    await v.opened
    await v.next((m) => m.type === "hello")
    v.send({ type: "patch", reqId: "6", kind: "show", id: "show1", base: 5, ops: [{ p: ["name"], v: "x" }] })
    const err = await v.next((m) => m.type === "error" && m.reqId === "6")
    assert.equal(err.code, "forbidden")
    assert.equal((await api("/api/docs/show/show1", { token: viewer, method: "PATCH", body: { base: 5, ops: [] } })).status, 403)

    // delete and revive
    a.send({ type: "delete", reqId: "7", kind: "show", id: "show1" })
    await a.next((m) => m.type === "ack" && m.reqId === "7")
    const del = await b.next((m) => m.type === "deleted" && m.id === "show1")
    assert.ok(del.version > 5)
    const idx2 = (await api("/api/docs", { token: owner })).data.docs.find((d) => d.id === "show1")
    assert.equal(idx2.deleted, true)

    const http = await api("/api/docs/show/show1", { token: editor, method: "PUT", body: { base: idx2.version, doc: show } })
    assert.equal(http.status, 200)
    const revived = await a.next((m) => m.type === "patch" && m.id === "show1" && m.version === http.data.version)
    assert.ok(revived.ops.some((op) => op.p[0] === "slides"))

    // ping is answered
    a.send({ type: "ping" })
    await a.next((m) => m.type === "pong")

    // presence update
    b.send({ type: "presence", activeShow: "show1", live: false })
    const p2 = await a.next((m) => m.type === "presence" && m.users.some((u) => u.activeShow === "show1"))
    assert.ok(p2)

    a.ws.close()
    b.ws.close()
    v.ws.close()
})

test("standard groups in different languages don't loop between devices", async () => {
    const a = socket(owner, "Mac (ru)")
    const b = socket(editor, "XPS (en)")
    await Promise.all([a.opened, b.opened])
    await a.next((m) => m.type === "hello")
    await b.next((m) => m.type === "hello")

    const slide = (group, color, notes = "") => ({ group, color, globalGroup: "verse", settings: {}, notes, items: [] })
    const show = (group, color) => ({ name: "Песня", category: "song", settings: {}, slides: { s1: slide(group, color) }, layouts: {}, media: {} })

    a.send({ type: "put", reqId: "g1", kind: "show", id: "groups", base: 0, doc: show("Куплет", "#3a67d6") })
    const first = await a.next((m) => m.type === "ack" && m.reqId === "g1")
    const stored = (await api("/api/docs/show/groups", { token: owner })).data
    assert.equal(stored.doc.slides.s1.group, "Verse")
    assert.equal(stored.doc.slides.s1.color, undefined)

    // the other device writes its own translation and colour: nothing is saved
    b.send({ type: "patch", reqId: "g2", kind: "show", id: "groups", base: first.version, ops: [{ p: ["slides", "s1"], v: slide("Verse", "#ff0000") }] })
    const same = await b.next((m) => m.type === "ack" && m.reqId === "g2")
    assert.equal(same.version, first.version)
    assert.equal((await api("/api/docs/show/groups", { token: owner })).data.version, first.version)

    // two devices that keep returning the document to the same two states are stopped
    let version = first.version
    const results = []
    for (let i = 0; i < 6; i++) {
        const ws = i % 2 ? b : a
        const reqId = "loop" + i
        ws.send({ type: "patch", reqId, kind: "show", id: "groups", base: version, ops: [{ p: ["slides", "s1"], v: slide("Verse", null, i % 2 ? "" : "x") }] })
        const reply = await ws.next((m) => (m.type === "ack" || m.type === "error") && m.reqId === reqId)
        results.push(reply.type === "error" ? reply.code : "ok")
        if (reply.type === "ack") version = reply.version
    }
    // (the 5th change is the state the server already has, so there is nothing to save)
    assert.deepEqual(results, ["ok", "ok", "ok", "loop", "ok", "loop"])
    assert.equal((await api("/api/docs/show/groups", { token: owner })).data.version, first.version + 3)

    // a real change still goes through
    a.send({ type: "patch", reqId: "g3", kind: "show", id: "groups", base: version, ops: [{ p: ["name"], v: "Песня 2" }] })
    const real = await a.next((m) => m.type === "ack" && m.reqId === "g3")
    assert.equal(real.version, version + 1)

    a.ws.close()
    b.ws.close()
})

test("a disconnected device loses its open connection at once", async () => {
    const invite = await api("/api/invites", { token: owner, method: "POST", body: { role: "editor", uses: 1 } })
    const joined = await api("/api/join", { method: "POST", body: { code: invite.data.code, name: "Lost laptop" } })
    const device = socket(joined.data.token, "Lost laptop")
    await device.opened
    await device.next((m) => m.type === "hello")

    const removed = await api("/api/members/" + joined.data.member.id, { token: owner, method: "DELETE" })
    assert.equal(removed.status, 200)
    // the server closes it (locally `wrangler dev` leaves the client in CLOSING, so check the state)
    for (let i = 0; i < 50 && device.ws.readyState === WebSocket.OPEN; i++) await sleep(100)
    assert.notEqual(device.ws.readyState, WebSocket.OPEN)
    assert.equal((await api("/api/me", { token: joined.data.token })).status, 401)
})

test("media upload and ranged download", async () => {
    const bytes = new Uint8Array(300_000).map((_, i) => i % 251)
    const sha = createHash("sha256").update(bytes).digest("hex")

    const wrong = await api("/api/media/" + "0".repeat(64), { token: editor, method: "PUT", body: bytes, headers: { "content-type": "video/mp4" } })
    assert.notEqual(wrong.status, 200)

    const up = await api("/api/media/" + sha, { token: editor, method: "PUT", body: bytes, headers: { "content-type": "video/mp4", "x-file-name": encodeURIComponent("Фон.mp4") } })
    assert.equal(up.status, 200, JSON.stringify(up.data))

    const head = await fetch(BASE + "/api/media/" + sha, { method: "HEAD", headers: { authorization: "Bearer " + viewer } })
    assert.equal(head.status, 200)
    assert.equal(decodeURIComponent(head.headers.get("x-file-name")), "Фон.mp4")

    const part = await fetch(BASE + "/api/media/" + sha, { headers: { authorization: "Bearer " + viewer, range: "bytes=100-199" } })
    assert.equal(part.status, 206)
    const partBytes = new Uint8Array(await part.arrayBuffer())
    assert.equal(partBytes.length, 100)
    assert.equal(partBytes[0], 100 % 251)

    // a file is never run as a page of the site, and a token in the link is not accepted
    assert.equal(part.headers.get("x-content-type-options"), "nosniff")
    assert.match(part.headers.get("content-security-policy") || "", /sandbox/)
    assert.equal((await fetch(BASE + "/api/media/" + sha + "?token=" + encodeURIComponent(viewer))).status, 401)

    const viewerUpload = await api("/api/media/" + sha, { token: viewer, method: "PUT", body: bytes })
    assert.equal(viewerUpload.status, 403)

    // multipart (each part but the last must be at least 5 MiB)
    const big = new Uint8Array(5 * 1024 * 1024 + 1000).map((_, i) => (i * 7) % 256)
    const bigSha = createHash("sha256").update(big).digest("hex")
    const start = await api(`/api/media/${bigSha}/uploads`, { token: editor, method: "POST", headers: { "content-type": "video/mp4" } })
    assert.ok(start.data.uploadId, JSON.stringify(start.data))
    const uid = encodeURIComponent(start.data.uploadId)
    const p1 = await api(`/api/media/${bigSha}/uploads/${uid}/1`, { token: editor, method: "PUT", body: big.slice(0, 5 * 1024 * 1024) })
    const p2 = await api(`/api/media/${bigSha}/uploads/${uid}/2`, { token: editor, method: "PUT", body: big.slice(5 * 1024 * 1024) })
    const done = await api(`/api/media/${bigSha}/uploads/${uid}/complete`, { token: editor, method: "POST", body: { parts: [p1.data, p2.data] } })
    assert.equal(done.status, 200, JSON.stringify(done.data))
    assert.equal(done.data.size, big.length)
})

test("AI agent: sign in with an invite code (OAuth + PKCE) and manage a service over MCP", async () => {
    // not signed in: the MCP client is told where to sign in
    const anonymous = await fetch(BASE + "/mcp", { method: "POST", body: "{}", headers: { "content-type": "application/json" } })
    assert.equal(anonymous.status, 401)
    assert.match(anonymous.headers.get("www-authenticate") || "", /resource_metadata=".+\/\.well-known\/oauth-protected-resource"/)
    const resource = await api("/.well-known/oauth-protected-resource")
    assert.equal(resource.data.resource, BASE + "/mcp")
    const meta = await api("/.well-known/oauth-authorization-server")
    assert.deepEqual(meta.data.code_challenge_methods_supported, ["S256"])

    const redirect = "https://claude.ai/api/mcp/auth_callback"
    assert.equal((await api("/oauth/register", { method: "POST", body: { redirect_uris: ["http://evil.example/cb"] } })).status, 400)
    const client = await api("/oauth/register", { method: "POST", body: { redirect_uris: [redirect], client_name: "Claude" } })
    assert.equal(client.status, 201, JSON.stringify(client.data))

    const verifier = "v".repeat(20) + createHash("sha256").update(String(Math.random())).digest("hex")
    const challenge = createHash("sha256").update(verifier).digest("base64url")
    const query = new URLSearchParams({ response_type: "code", client_id: client.data.client_id, redirect_uri: redirect, state: "xyz", code_challenge: challenge, code_challenge_method: "S256" })

    // another redirect address is refused
    const wrongRedirect = await fetch(BASE + "/oauth/authorize?" + query.toString().replace(encodeURIComponent(redirect), encodeURIComponent("https://evil.example/cb")), { redirect: "manual" })
    assert.equal(wrongRedirect.status, 400)

    const form = await fetch(BASE + "/oauth/authorize?" + query, { redirect: "manual" })
    assert.equal(form.status, 200)
    assert.match(await form.text(), /Код приглашения/)

    const badCode = await fetch(BASE + "/oauth/authorize", { method: "POST", redirect: "manual", body: new URLSearchParams({ ...Object.fromEntries(query), invite: "AAAA-AAAA" }) })
    assert.equal(badCode.status, 400)

    const invite = await api("/api/invites", { token: owner, method: "POST", body: { role: "owner", uses: 1 } })
    const allowed = await fetch(BASE + "/oauth/authorize", { method: "POST", redirect: "manual", body: new URLSearchParams({ ...Object.fromEntries(query), invite: invite.data.code, name: "Claude" }) })
    assert.equal(allowed.status, 302)
    const back = new URL(allowed.headers.get("location"))
    assert.equal(back.origin + back.pathname, redirect)
    assert.equal(back.searchParams.get("state"), "xyz")
    const code = back.searchParams.get("code")

    const tokenBody = { grant_type: "authorization_code", code, redirect_uri: redirect, client_id: client.data.client_id, code_verifier: verifier }
    const wrongVerifier = await fetch(BASE + "/oauth/token", { method: "POST", body: new URLSearchParams({ ...tokenBody, code_verifier: "x".repeat(50) }) })
    assert.equal(wrongVerifier.status, 400)
    // the code was used up by the failed try: sign in again
    const allowed2 = await fetch(BASE + "/oauth/authorize", { method: "POST", redirect: "manual", body: new URLSearchParams({ ...Object.fromEntries(query), invite: (await api("/api/invites", { token: owner, method: "POST", body: { role: "editor", uses: 1 } })).data.code, name: "Claude" }) })
    const code2 = new URL(allowed2.headers.get("location")).searchParams.get("code")
    const issued = await fetch(BASE + "/oauth/token", { method: "POST", body: new URLSearchParams({ ...tokenBody, code: code2 }) })
    const tokens = await issued.json()
    assert.equal(issued.status, 200, JSON.stringify(tokens))
    const agent = tokens.access_token
    const replay = await fetch(BASE + "/oauth/token", { method: "POST", body: new URLSearchParams({ ...tokenBody, code: code2 }) })
    assert.equal(replay.status, 400)

    // the agent is a member (editor, never owner)
    const me = await api("/api/me", { token: agent })
    assert.equal(me.data.member.role, "editor")
    assert.equal(me.data.member.name, "Claude")

    let rpcId = 0
    const rpc = async (method, params, token = agent) => {
        const res = await api("/mcp", { token, method: "POST", body: { jsonrpc: "2.0", id: ++rpcId, method, params } })
        assert.equal(res.status, 200, JSON.stringify(res.data))
        return res.data
    }
    const call = async (name, args, token) => {
        const res = await rpc("tools/call", { name, arguments: args }, token)
        const text = res.result.content[0].text
        let value = text
        try {
            value = JSON.parse(text)
        } catch {}
        return { error: res.result.isError, value, text }
    }
    const ok = async (name, args) => {
        const res = await call(name, args)
        assert.ok(!res.error, name + ": " + res.text)
        return res.value
    }

    const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } })
    assert.equal(init.result.protocolVersion, "2025-06-18")
    // the connector shows the NT Show icon
    const icon = init.result.serverInfo.icons[0]
    assert.equal(icon.mimeType, "image/png")
    const iconRes = await fetch(icon.src)
    assert.equal(iconRes.status, 200)
    assert.equal(iconRes.headers.get("content-type"), "image/png")
    assert.equal((await fetch(BASE + "/favicon.ico")).status, 200)
    assert.equal((await api("/mcp", { token: agent, method: "POST", body: { jsonrpc: "2.0", method: "notifications/initialized" } })).status, 202)
    const tools = (await rpc("tools/list", {})).result.tools.map((t) => t.name)
    for (const name of ["create_playlist", "add_to_playlist", "create_song", "set_arrangement", "check_slides", "list_macros"]) assert.ok(tools.includes(name), name)

    // a Mac sends its macros; the agent can use them later without it
    assert.equal((await api("/api/catalog", { token: owner, method: "PUT", body: { actions: [{ id: "act1", name: "Свет: служение" }], templates: [{ id: "default", name: "Default" }], overlays: [] } })).status, 200)
    assert.equal((await ok("list_macros", {})).macros[0].name, "Свет: служение")

    const mac = socket(owner, "Operator Mac")
    await mac.opened

    const song = await ok("create_song", { name: "Велик наш Бог", artist: "NT Worship", key: "G", lyrics: "[Куплет 1]\nСтрока один\nСтрока два\n\nСтрока три\n\n[Припев]\nВелик наш Бог\n\n[Куплет 2]\nЕщё куплет\n\n[Припев]" })
    assert.deepEqual(song.groups, ["Куплет 1", "Припев", "Куплет 2"])
    assert.deepEqual(song.arrangements[0].sequence, ["Куплет 1", "Припев", "Куплет 2", "Припев"])
    const created = await mac.next((m) => m.type === "patch" && m.kind === "show" && m.id === song.id)
    assert.equal(created.byName, "Claude")

    const full = await ok("get_song", { song: "велик наш" })
    assert.deepEqual(full.groups[0].slides, ["Строка один\nСтрока два", "Строка три"])

    const arranged = await ok("set_arrangement", { song: song.id, name: "Воскресенье", sequence: ["Куплет 1", "Припев", "Припев"], make_default: true })
    assert.equal(arranged.arrangements.find((a) => a.default).name, "Воскресенье")

    // fix a typo with a word that mixes Latin and Cyrillic letters, then let the check find another one
    const fixed = await ok("set_group_text", { song: song.id, group: "Припев", text: "Велик наш Бог\n\nВелик наш Бoг и это очень длинная строка, которая не влезет на экран" })
    assert.equal(fixed.slides.length, 2)

    const playlist = await ok("create_playlist", {
        name: "Воскресенье 20 декабря",
        items: [
            { type: "section", name: "Прославление", macro: "свет" },
            { type: "song", song: "Велик наш Бог", arrangement: "Default" }
        ]
    })
    assert.equal(playlist.items[0].macro, "Свет: служение")
    assert.equal(playlist.items[1].arrangement, "Default")
    const pushed = await mac.next((m) => m.type === "patch" && m.kind === "project" && m.id === playlist.id)
    assert.ok(pushed.ops.some((op) => op.p[0] === "shows"))

    await ok("add_to_playlist", { playlist: playlist.id, items: [{ type: "section", name: "Проповедь" }], position: 0 })
    await ok("move_playlist_item", { playlist: playlist.id, from: 0, to: 2 })
    const changed = await ok("update_playlist_item", { playlist: playlist.id, index: 1, arrangement: "Воскресенье", notes: "тональность G" })
    assert.equal(changed.arrangement, "Воскресенье")
    const view = await ok("get_playlist", { playlist: "воскресенье 20" })
    assert.deepEqual(
        view.items.map((i) => i.name || i.song),
        ["Прославление", "Велик наш Бог", "Проповедь"]
    )

    const check = await ok("check_slides", { playlist: playlist.id })
    const issues = check.songs[0].issues.join("\n")
    assert.match(issues, /Latin and Cyrillic.*Бoг/)
    assert.match(issues, /long line/)
    assert.match(issues, /not in arrangement "Воскресенье": Куплет 2/)

    const found = await ok("search_songs", { query: "строка три" })
    assert.equal(found[0].id, song.id)

    await ok("set_slide_macro", { song: song.id, position: 1, macro: "act1" })
    const doc = await api(`/api/docs/show/${song.id}`, { token: owner })
    const layout = doc.data.doc.layouts[doc.data.doc.settings.activeLayout]
    assert.deepEqual(layout.slides[0].actions.slideActions[0].actionValues, { run_action: { id: "act1" } })

    const removed = await ok("remove_playlist_item", { playlist: playlist.id, index: 2 })
    assert.equal(removed.removed, "Проповедь")

    // a picture sent by the agent goes to R2 and into the playlist; list_media sees it even when nothing uses it
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")
    const pngSha = createHash("sha256").update(png).digest("hex")
    // NT Show on a computer hears about a new file at once
    const listener = socket(owner, "MacBook")
    await listener.next((m) => m.type === "hello")
    const loose = await ok("upload_media", { data_base64: png.toString("base64"), name: "Фон: Рождество.png" })
    await listener.next((m) => m.type === "media")
    listener.ws.close()
    assert.equal(loose.path, `ntcloud://${pngSha}/${encodeURIComponent("Фон_ Рождество.png")}`)
    assert.equal(loose.type, "image")
    assert.ok((await ok("list_media", { query: "рождество" })).some((f) => f.path === loose.path))
    // the "NT Cloud" folder of the media library: every file, and where it is used
    const library = async () => (await api("/api/media", { token: viewer })).data.files
    const inLibrary = (await library()).find((f) => loose.path.includes(f.sha))
    assert.equal(inLibrary.name, "Фон_ Рождество.png")
    assert.equal(inLibrary.size, png.length)
    assert.equal(inLibrary.usedIn, null)
    assert.equal((await api("/api/media", {})).status, 401)
    const again = await ok("upload_media", { data_base64: png.toString("base64"), name: "Фон: Рождество.png", playlist: playlist.id })
    assert.equal(again.alreadyInCloud, true)
    assert.equal(again.playlist.id, playlist.id)
    const withMedia = await ok("get_playlist", { playlist: playlist.id })
    assert.equal(withMedia.items.at(-1).name, "Фон_ Рождество.png")
    assert.equal((await library()).find((f) => f.sha === pngSha).usedIn, "project")
    assert.equal((await api(`/api/media/${pngSha}`, { token: owner, method: "HEAD" })).status, 200)
    assert.ok((await call("upload_media", { url: "http://example.com/a.png" })).error)
    assert.ok((await call("upload_media", { data_base64: png.toString("base64"), name: "notes.txt" })).error)
    assert.ok((await call("upload_media", { data_base64: png.toString("base64"), name: "x.png" }, viewer)).error)
    await ok("remove_playlist_item", { playlist: playlist.id, index: withMedia.items.length - 1 })

    // a big video goes up in parts, straight from the computer that has it (no link needed)
    const video = Buffer.alloc(51 * 1024 * 1024, "NT Show video ")
    const videoSha = createHash("sha256").update(video).digest("hex")
    const upload = await ok("start_media_upload", { name: "Большое видео.mp4", size: video.length })
    assert.equal(upload.parts, 2)
    assert.ok(upload.part_size < 100e6)
    const putPart = (n, body, url = upload.upload_url) => fetch(`${url}/${n}`, { method: "PUT", body })
    // the link works only as it was given, and only for parts of the announced size
    assert.equal((await putPart(1, video.subarray(0, upload.part_size), upload.upload_url.slice(0, -4) + "AAAA")).status, 404)
    assert.equal((await putPart(1, video.subarray(0, 1000))).status, 400)
    assert.equal((await putPart(3, video.subarray(0, 1000))).status, 400)
    assert.equal((await putPart(1, video.subarray(0, upload.part_size))).status, 200)
    const early = await call("finish_media_upload", { upload: upload.upload })
    assert.ok(early.error)
    assert.match(early.text, /\b2\b/)
    assert.equal((await putPart(2, video.subarray(upload.part_size))).status, 200)
    const finished = await ok("finish_media_upload", { upload: upload.upload, playlist: playlist.id, muted: true })
    assert.equal(finished.path, `ntcloud://${videoSha}/${encodeURIComponent("Большое видео.mp4")}`)
    // asking again (the first answer got lost) neither fails nor adds the video twice
    const repeated = await ok("finish_media_upload", { upload: upload.upload, playlist: playlist.id, muted: true })
    assert.equal(repeated.path, finished.path)
    const withVideo = await ok("get_playlist", { playlist: playlist.id })
    assert.equal(withVideo.items.filter((i) => i.name === "Большое видео.mp4").length, 1)
    const stored = await fetch(`${BASE}/api/media/${videoSha}`, { headers: { authorization: "Bearer " + owner } })
    assert.equal(stored.headers.get("content-type"), "video/mp4")
    assert.equal(createHash("sha256").update(Buffer.from(await stored.arrayBuffer())).digest("hex"), videoSha)
    assert.equal((await putPart(2, video.subarray(upload.part_size))).status, 409)
    await ok("remove_playlist_item", { playlist: playlist.id, index: withVideo.items.length - 1 })
    assert.ok((await call("start_media_upload", { name: "a.mp4", size: 3e9 })).error)
    assert.ok((await call("start_media_upload", { name: "a.txt", size: 1000 })).error)
    assert.ok((await call("start_media_upload", { name: "a.mp4", size: 1000 }, viewer)).error)
    assert.ok((await call("finish_media_upload", { upload: "nope" })).error)

    // countdowns: the timer is inside the slide, so every computer can add it to its own list
    const showDoc = async (id) => (await api(`/api/docs/show/${id}`, { token: owner })).data.doc
    const timerOf = (show) => Object.values(show.slides)[0].items.find((i) => i.type === "timer").timer
    const refOf = (show) => show.layouts[show.settings.activeLayout].slides[0]
    const countdown = await ok("create_countdown", { name: "Отсчёт до служения", duration: "5:30", text: "Начинаем через", background: "рождество", go_next: true, playlist: playlist.id, position: 0 })
    assert.equal(countdown.duration, "05:30")
    assert.equal(countdown.playlist.index, 0)
    let shown = await showDoc(countdown.id)
    const firstTimer = timerOf(shown)
    assert.deepEqual({ ...firstTimer, id: "" }, { id: "", name: "Отсчёт до служения", type: "counter", start: 330, end: 0 })
    assert.deepEqual(refOf(shown).actions.slideActions[0].triggers, ["start_slide_timers"])
    assert.equal(refOf(shown).actions.nextAfterMedia, true)
    assert.equal(shown.media[refOf(shown).background].path, loose.path)
    const withCountdown = await ok("get_playlist", { playlist: playlist.id })
    assert.deepEqual(withCountdown.items[0].countdown, { duration: "05:30" })

    const until = await ok("update_countdown", { countdown: "отсчёт до", until: "9:30", go_next: false, background: "" })
    assert.equal(until.until, "09:30")
    shown = await showDoc(countdown.id)
    assert.equal(timerOf(shown).type, "clock")
    assert.equal(timerOf(shown).time, "09:30")
    assert.equal(timerOf(shown).start, undefined)
    assert.notEqual(timerOf(shown).id, firstTimer.id)
    assert.deepEqual(refOf(shown).actions, { slideActions: [] })
    assert.equal(refOf(shown).background, undefined)
    await ok("set_group_text", { song: countdown.id, group: "Отсчёт до служения", text: "Скоро начнём" })
    assert.equal(timerOf(await showDoc(countdown.id)).time, "09:30")
    assert.equal((await ok("update_countdown", { countdown: countdown.id, text: "" })).text, undefined)
    assert.equal(Object.values((await showDoc(countdown.id)).slides)[0].items.length, 1)
    assert.equal((await ok("update_countdown", { countdown: countdown.id, text: "Мы начинаем" })).text, "Мы начинаем")
    shown = await showDoc(countdown.id)
    assert.match(Object.values(shown.slides)[0].items[1].style, /top:400px/)
    assert.equal(timerOf(shown).time, "09:30")

    const plain = await ok("create_countdown", { name: "Перерыв", duration: "10" })
    assert.equal(plain.duration, "10:00")
    assert.equal((await ok("check_slides", { song: plain.id })).issues, 0)
    for (const args of [{}, { duration: "0" }, { duration: "abc" }, { duration: "5:75" }, { until: "25:00" }, { duration: "5", until: "10:00" }, { duration: "5", background: "нет такого" }, { duration: "5", playlist: "нет такого" }]) assert.ok((await call("create_countdown", { name: "x", ...args })).error, JSON.stringify(args))
    assert.ok((await call("update_countdown", { countdown: song.id, duration: "5" })).error)
    assert.ok((await call("create_countdown", { name: "x", duration: "5" }, viewer)).error)
    // a new song looks like the other songs, not like the text above a timer
    const after = await ok("create_song", { name: "После отсчёта", lyrics: "Строка" })
    const songItem = Object.values((await showDoc(after.id)).slides)[0].items[0]
    assert.equal(songItem.style, Object.values((await showDoc(song.id)).slides)[0].items[0].style)

    // PowerPoint: the file waits in the inbox, a computer with NT Show imports it and the agent sees the result
    const pptx = Buffer.from("PK pptx " + Date.now())
    const data_base64 = pptx.toString("base64")
    const sent = await ok("import_presentation", { data_base64, name: "Проповедь.pptx", playlist: playlist.id })
    assert.equal(sent.status, "waiting")
    assert.equal(sent.playlist.id, playlist.id)
    assert.ok(sent.computersOnline >= 1)
    await mac.next((m) => m.type === "inbox")
    const importStatus = async () => (await ok("list_imports", { id: sent.importId }))[0]
    assert.equal((await importStatus()).status, "waiting")

    const waiting = (await api("/api/inbox", { token: owner })).data.items.find((i) => i.id === sent.importId)
    assert.equal(waiting.format, "powerpoint")
    assert.equal(waiting.sha, createHash("sha256").update(pptx).digest("hex"))
    assert.equal(waiting.playlistId, playlist.id)
    assert.equal((await api(`/api/inbox/${sent.importId}/claim`, { token: owner, method: "POST" })).status, 200)
    assert.equal((await importStatus()).status, "importing")
    await api(`/api/inbox/${sent.importId}/done`, { token: owner, method: "POST", body: { ok: true, shows: [{ name: song.name, slides: 7 }], playlist: "Воскресенье" } })
    const imported = await importStatus()
    assert.equal(imported.status, "done")
    assert.ok(imported.computer)
    assert.deepEqual(imported.presentations, [{ name: song.name, slides: 7, songId: song.id }])

    const broken = await ok("import_presentation", { data_base64, name: "Сломанный.PPTX" })
    await api(`/api/inbox/${broken.importId}/claim`, { token: owner, method: "POST" })
    await api(`/api/inbox/${broken.importId}/done`, { token: owner, method: "POST", body: { ok: false, error: "nothing" } })
    const [failed] = await ok("list_imports", { limit: 1 })
    assert.equal(failed.id, broken.importId)
    assert.equal(failed.status, "failed")
    assert.match(failed.error, /could not read/)

    assert.match((await call("import_presentation", { data_base64, name: "Старая.ppt" })).text, /old PowerPoint format/)
    assert.ok((await call("import_presentation", { data_base64, name: "фото.png" })).error)
    assert.ok((await call("import_presentation", { data_base64, name: "a.pptx", playlist: "нет такого" })).error)
    assert.ok((await call("import_presentation", { data_base64, name: "a.pptx" }, viewer)).error)
    assert.ok((await call("upload_media", { data_base64, name: "a.pptx" })).error)

    // read-only devices can look but not change
    const denied = await call("create_playlist", { name: "x" }, viewer)
    assert.ok(denied.error)
    assert.ok(!(await call("list_playlists", {}, viewer)).error)

    // disconnecting the agent in NT Cloud ends its access
    await api(`/api/members/${me.data.member.id}`, { token: owner, method: "DELETE" })
    assert.equal((await api("/mcp", { token: agent, method: "POST", body: { jsonrpc: "2.0", id: 1, method: "ping" } })).status, 401)
    mac.ws.close()
})

test("Telegram bot: link with an invite code, then send pictures and lyrics into NT Cloud", { skip: !!process.env.NT_CLOUD_URL }, async () => {
    let updateId = 1
    const me = { id: 4242, first_name: "Иван", last_name: "Петров" }
    const chat = { id: 4242, type: "private" }
    const hook = (update, secret = TG_SECRET) => fetch(BASE + "/telegram", { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret }, body: JSON.stringify({ update_id: updateId++, ...update }) })
    const say = async (message) => {
        tgCalls.length = 0
        const res = await hook({ message: { message_id: updateId, from: me, chat, date: 1766246400, ...message } })
        assert.equal(res.status, 200)
        return tgCalls
    }
    const press = async (data) => {
        tgCalls.length = 0
        const res = await hook({ callback_query: { id: "cb" + updateId, from: me, data, message: { message_id: 77, chat, date: 0 } } })
        assert.equal(res.status, 200)
        return tgCalls
    }
    const sent = (calls) => calls.filter((c) => c.method === "sendMessage").at(-1)?.params
    const edited = (calls) => calls.filter((c) => c.method === "editMessageText").at(-1)?.params.text

    assert.equal((await hook({ message: { text: "hi" } }, "wrong")).status, 401)

    // not linked yet: the bot explains how to connect
    assert.match(sent(await say({ text: "привет" })).text, /Пригласить редактора/)
    assert.match(sent(await say({ text: "ZZZZ-ZZZZ" })).text, /не подошёл/)

    const invite = await api("/api/invites", { token: owner, method: "POST", body: { role: "owner" } })
    assert.match(sent(await say({ text: "/start " + invite.data.code.replace("-", "") })).text, /Готово/)
    const members = await api("/api/members", { token: owner })
    const bot = members.data.members.find((m) => m.name === "Telegram: Иван Петров")
    assert.equal(bot.role, "editor")

    // groups are ignored
    tgCalls.length = 0
    await hook({ message: { message_id: 1, from: me, chat: { id: -5, type: "group" }, date: 0, text: "Песня\nстрока" } })
    assert.equal(tgCalls.length, 0)

    // a picture as a file: choose a playlist, it is uploaded to R2 and added there
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
    const pngSha = createHash("sha256").update(png).digest("hex")
    tgFiles["documents/f1"] = png
    const asked = sent(await say({ document: { file_id: "f1", file_name: "Фон Пасха.png", mime_type: "image/png", file_size: png.length } }))
    assert.match(asked.text, /Картинка «Фон Пасха.png»/)
    const buttons = asked.reply_markup.inline_keyboard.flat()
    const toPlaylist = buttons.find((b) => b.text.startsWith("В плейлист"))
    assert.ok(toPlaylist, JSON.stringify(buttons))
    assert.match(edited(await press(toPlaylist.callback_data)), /загружен в облако\.\nДобавлен в конец плейлиста/)
    assert.equal((await api(`/api/media/${pngSha}`, { token: owner, method: "HEAD" })).status, 200)
    const docs = await api("/api/docs", { token: owner })
    const playlistId = docs.data.docs.filter((d) => d.kind === "project").sort((a, b) => b.updatedAt - a.updatedAt)[0].id
    const playlist = await api(`/api/docs/project/${playlistId}`, { token: owner })
    assert.equal(playlist.data.doc.shows.at(-1).id, `ntcloud://${pngSha}/${encodeURIComponent("Фон Пасха.png")}`)

    // the same button twice does nothing
    assert.match(edited(await press(toPlaylist.callback_data)), /устарел/)

    // several files at once (an album): one question for all of them, not one per file
    const album = async (group, files) => {
        tgCalls.length = 0
        for (const [i, f] of files.entries()) {
            tgFiles["documents/" + f.id] = Buffer.concat([png, Buffer.from(group + i)])
            const res = await hook({ message: { message_id: updateId, from: me, chat, date: 1766246400, media_group_id: group, document: { file_id: f.id, file_name: f.name, file_size: 80 } } })
            assert.equal(res.status, 200)
        }
        for (let i = 0; i < 40 && !sent(tgCalls); i++) await sleep(250)
        return sent(tgCalls)
    }
    const group = "g" + Math.random()
    const albumFiles = [
        { id: "a1", name: "Слайд 1.png" },
        { id: "a2", name: "Слайд 2.png" },
        { id: "a3", name: "Фон.mp4" }
    ]
    const albumAsked = await album(group, albumFiles)
    assert.equal(tgCalls.filter((c) => c.method === "sendMessage").length, 1)
    assert.match(albumAsked.text, /^3 файла: 2 картинки, видео: 1/)
    const albumButtons = albumAsked.reply_markup.inline_keyboard.flat()
    assert.ok(albumButtons.some((b) => b.text === "Выбрать для каждого отдельно"))
    assert.match(edited(await press(albumButtons.find((b) => b.text.startsWith("Все в плейлист")).callback_data)), /В облако загружено: 3 файла\.\nДобавлены в конец плейлиста/)
    const afterAlbum = await api(`/api/docs/project/${playlistId}`, { token: owner })
    assert.deepEqual(
        afterAlbum.data.doc.shows.slice(-3).map((s) => decodeURIComponent(s.id.split("/").pop())),
        albumFiles.map((f) => f.name)
    )

    // or one question per file, when the person wants them in different places
    const eachAsked = await album("g" + Math.random(), [
        { id: "b1", name: "Первая.png" },
        { id: "b2", name: "Вторая.png" }
    ])
    assert.match(eachAsked.text, /^2 файла: 2 картинки/)
    const each = await press(eachAsked.reply_markup.inline_keyboard.flat().find((b) => b.text === "Выбрать для каждого отдельно").callback_data)
    assert.deepEqual(
        each.filter((c) => c.method === "sendMessage").map((c) => c.params.text.split(".")[0]),
        ["Картинка «Первая", "Картинка «Вторая"]
    )

    // a bigger video streams into R2 in parts (the server never holds the whole file) and keeps its SHA-256 name
    const video = Buffer.alloc(19e6)
    for (let i = 0; i < video.length; i += 997) video[i] = i % 251
    const videoSha = createHash("sha256").update(video).digest("hex")
    tgFiles["documents/v1"] = video
    for (const expected of [/загружен в облако/, /уже был в облаке/]) {
        const askedVideo = sent(await say({ document: { file_id: "v1", file_name: "Фон.mp4", mime_type: "video/mp4", file_size: video.length } }))
        assert.match(edited(await press(askedVideo.reply_markup.inline_keyboard.flat().find((b) => b.text === "Только в медиатеку облака").callback_data)), expected)
    }
    const videoHead = await api(`/api/media/${videoSha}`, { token: owner, method: "HEAD" })
    assert.equal(videoHead.status, 200)
    assert.equal(videoHead.headers.get("content-length"), String(video.length))
    const videoBack = await fetch(`${BASE}/api/media/${videoSha}`, { headers: { authorization: `Bearer ${owner}` } })
    assert.equal(
        createHash("sha256")
            .update(Buffer.from(await videoBack.arrayBuffer()))
            .digest("hex"),
        videoSha
    )

    // a file bigger than Telegram allows is stopped while it streams, even when its size was not given
    tgFiles["documents/v2"] = Buffer.alloc(21e6, 1)
    const askedHuge = sent(await say({ document: { file_id: "v2", file_name: "Огромное.mp4", mime_type: "video/mp4" } }))
    assert.match(edited(await press(askedHuge.reply_markup.inline_keyboard.flat().find((b) => b.text === "Только в медиатеку облака").callback_data)), /больше 20 МБ/)

    // lyrics: the first line is the name
    const lyrics = sent(await say({ text: "Тестовая песня из Telegram\n\n[Куплет 1]\nПервая строка\nВторая строка\n\n[Припев]\nАллилуйя" }))
    assert.match(lyrics.text, /Песня «Тестовая песня из Telegram»/)
    assert.match(edited(await press(lyrics.reply_markup.inline_keyboard[0][0].callback_data)), /создана: Куплет 1, Припев/)
    const newest = (await api("/api/docs", { token: owner })).data.docs.filter((d) => d.kind === "show").sort((a, b) => b.updatedAt - a.updatedAt)[0]
    const song = await api(`/api/docs/show/${newest.id}`, { token: owner })
    assert.equal(song.data.doc.name, "Тестовая песня из Telegram")

    // the same name again: the bot warns; cancel keeps the library as it was
    const twice = sent(await say({ text: "Тестовая песня из Telegram\nДругой текст\nещё строка" }))
    assert.match(twice.text, /уже есть песня/)
    assert.equal(edited(await press(twice.reply_markup.inline_keyboard.flat().find((b) => b.text === "Отмена").callback_data)), "Отменено.")

    // what the bot can't take yet
    assert.match(sent(await say({ document: { file_id: "f2", file_name: "big.mp4", file_size: 25e6 } })).text, /20 МБ/)
    assert.match(sent(await say({ document: { file_id: "f3", file_name: "Old.ppt", file_size: 1000 } })).text, /сохраните как \.pptx/)
    assert.match(sent(await say({ document: { file_id: "f3", file_name: "Talk.key", file_size: 1000 } })).text, /не импортирует/)
    assert.match(sent(await say({ voice: { file_id: "f4" } })).text, /Голосовые/)

    // .pro, PowerPoint, PDF: the file goes to the inbox, a computer imports it and the bot reports back
    const device = socket(owner, "Mac для инбокса")
    await device.opened
    await device.next((m) => m.type === "hello")
    const pro = Buffer.from("not really a ProPresenter file " + Math.random())
    const proSha = createHash("sha256").update(pro).digest("hex")
    tgFiles["documents/f5"] = pro
    const proAsked = sent(await say({ document: { file_id: "f5", file_name: "Великий Бог.pro", file_size: pro.length } }))
    assert.match(proAsked.text, /Презентация ProPresenter «Великий Бог.pro»/)
    const proButton = proAsked.reply_markup.inline_keyboard.flat().find((b) => b.text.startsWith("В плейлист"))
    const queued = edited(await press(proButton.callback_data))
    assert.match(queued, /загружен в облако\.\nNT Show на компьютере импортирует его и добавит в конец плейлиста/)
    assert.match(queued, /Напишу, когда будет готово/)
    await device.next((m) => m.type === "inbox")
    device.ws.close()

    assert.equal((await api("/api/inbox", { token: viewer })).status, 403)
    const inbox = await api("/api/inbox", { token: owner })
    const item = inbox.data.items.find((i) => i.sha === proSha)
    assert.ok(item, JSON.stringify(inbox.data))
    assert.equal(item.format, "pro")
    assert.equal(item.name, "Великий Бог.pro")
    assert.equal(item.playlistId, playlistId)
    assert.equal((await api(`/api/media/${proSha}`, { token: owner })).data, pro.toString())

    // only one computer gets it, and only that one reports
    assert.equal((await api(`/api/inbox/${item.id}/claim`, { token: owner, method: "POST" })).status, 200)
    assert.equal((await api(`/api/inbox/${item.id}/claim`, { token: editor, method: "POST" })).status, 409)
    assert.ok(!(await api("/api/inbox", { token: editor })).data.items.some((i) => i.id === item.id))
    assert.equal((await api(`/api/inbox/${item.id}/done`, { token: editor, method: "POST", body: { ok: true } })).status, 409)
    tgCalls.length = 0
    assert.equal((await api(`/api/inbox/${item.id}/done`, { token: owner, method: "POST", body: { ok: true, shows: [{ name: "Великий Бог", slides: 12 }], playlist: "Воскресенье" } })).status, 200)
    const report = tgCalls.find((c) => c.method === "sendMessage").params
    assert.equal(report.chat_id, String(chat.id))
    assert.equal(report.reply_parameters.message_id, 77)
    assert.match(report.text, /^Готово: «Великий Бог.pro» импортирован/)
    assert.match(report.text, /Презентация «Великий Бог»: 12 слайдов\.\nДобавлено в конец плейлиста «Воскресенье»/)
    assert.equal((await api(`/api/inbox/${item.id}/done`, { token: owner, method: "POST", body: { ok: true } })).status, 409)

    // a .proPlaylist becomes its own playlist; a failure is reported too
    tgFiles["documents/f6"] = Buffer.from("playlist " + Math.random())
    const listAsked = sent(await say({ document: { file_id: "f6", file_name: "Служение.proPlaylist", file_size: 20 } }))
    assert.match(listAsked.text, /как новый плейлист/)
    assert.ok(!listAsked.reply_markup.inline_keyboard.flat().some((b) => b.text.startsWith("В плейлист")))
    assert.match(edited(await press(listAsked.reply_markup.inline_keyboard[0][0].callback_data)), /как новый плейлист/)
    const listItem = (await api("/api/inbox", { token: owner })).data.items.find((i) => i.format === "proplaylist")
    assert.equal((await api(`/api/inbox/${listItem.id}/claim`, { token: editor, method: "POST" })).status, 200)
    tgCalls.length = 0
    await api(`/api/inbox/${listItem.id}/done`, { token: editor, method: "POST", body: { ok: false, error: "nothing" } })
    assert.match(tgCalls.find((c) => c.method === "sendMessage").params.text, /^Не получилось импортировать «Служение.proPlaylist»/)

    // /stop disconnects: the member is revoked and the bot asks for a code again
    assert.match(sent(await say({ text: "/stop" })).text, /отключён/)
    assert.ok(!(await api("/api/members", { token: owner })).data.members.some((m) => m.id === bot.id))
    assert.match(sent(await say({ text: "Песня\nстрока" })).text, /Пригласить редактора/)

    // guessing codes: after 10 wrong ones even the right code is refused for a while
    me.id = chat.id = 100000 + Math.floor(Math.random() * 1e6)
    for (let i = 0; i < 10; i++) assert.match(sent(await say({ text: "ZZZZ-ZZZ" + ((i % 8) + 2) })).text, /не подошёл/)
    const right = await api("/api/invites", { token: owner, method: "POST", body: { role: "editor" } })
    assert.match(sent(await say({ text: right.data.code })).text, /Слишком много неверных кодов/)
})

test("Telegram bot: suggestion box, access requests and rights", { skip: !!process.env.NT_CLOUD_URL }, async () => {
    let updateId = 50000
    const person = (id, first_name) => ({ id, first_name, chat: { id, type: "private" } })
    const base = 200000 + Math.floor(Math.random() * 1e6) * 10
    const admin = person(base + 1, "Админ")
    const admin2 = person(base + 2, "Второй")
    const guest = person(base + 3, "Гость")
    const hook = async (update) => {
        tgCalls.length = 0
        const res = await fetch(BASE + "/telegram", { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": TG_SECRET }, body: JSON.stringify({ update_id: updateId++, ...update }) })
        assert.equal(res.status, 200)
        return tgCalls.slice()
    }
    const from = ({ chat, ...user }) => user
    const say = (who, message) => hook({ message: { message_id: updateId, from: from(who), chat: who.chat, date: 1766246400, ...message } })
    // presses a button of a message the bot sent: `card` is { id, buttons }
    const press = (who, card, label) => {
        const button = card.buttons.find((b) => (label instanceof RegExp ? label.test(b.text) : b.text === label))
        assert.ok(button, `${label} in ${JSON.stringify(card.buttons)}`)
        assert.ok(Buffer.byteLength(button.callback_data) <= 64, button.callback_data)
        return hook({ callback_query: { id: "cb" + updateId, from: from(who), data: button.callback_data, message: { message_id: card.id, chat: who.chat, date: 0, text: card.text } } })
    }
    const texts = (calls, who, method = "sendMessage") => calls.filter((c) => c.method === method && Number(c.params.chat_id) === who.id).map((c) => c.params.text)
    // the last message (new or edited) of a chat that has buttons; the stand-in API numbers new messages one by one
    const card = (calls, who) => {
        let id = tgMessageId - calls.filter((c) => c.method === "sendMessage").length
        let found = null
        for (const c of calls) {
            if (c.method === "sendMessage") id++
            if (Number(c.params?.chat_id) !== who.id || !c.params.reply_markup) continue
            found = { id: c.method === "sendMessage" ? id : c.params.message_id, text: c.params.text, buttons: c.params.reply_markup.inline_keyboard.flat() }
        }
        assert.ok(found, JSON.stringify(calls))
        return found
    }
    const boxFile = async (who, name, extra = {}) => {
        tgFiles["documents/" + name] = Buffer.from(name + Math.random())
        return say(who, { document: { file_id: name, file_name: name, file_size: 50 }, ...extra })
    }

    // two administrators join with editor codes, as before
    const code = (await api("/api/invites", { token: owner, method: "POST", body: { role: "editor" } })).data.code
    const joined = await say(admin, { text: code })
    assert.match(texts(joined, admin)[0], /Вы администратор бота/)
    const menu = joined.find((c) => c.method === "setMyCommands").params
    assert.equal(menu.scope.chat_id, admin.id)
    assert.ok(menu.commands.some((c) => c.command === "box"))
    await say(admin2, { text: code })

    // a stranger: nothing about the church, only a button to ask; then a request to both administrators
    const hello = await say(guest, { text: "/start" })
    assert.doesNotMatch(texts(hello, guest)[0], /Новый Завет/)
    let calls = await press(guest, card(hello, guest), "Попросить доступ")
    assert.match(texts(calls, guest)[0], /Заявка отправлена/)
    assert.match(texts(calls, admin2)[0], /Гость просит доступ/)
    const request = card(calls, admin)
    // still nothing works, and asking again does not bother anyone
    assert.match(texts(await boxFile(guest, "рано.png"), guest)[0], /нужен доступ/)
    const link = texts(await say(admin, { text: "/invite" }), admin)[0].match(/https:\/\/t\.me\/nt_test_bot\?start=(r_[a-f0-9]{16})/)
    assert.ok(link)
    calls = await say(guest, { text: "/start " + link[1] })
    assert.match(texts(calls, guest)[0], /уже отправлена/)
    assert.equal(texts(calls, admin).length, 0)
    // a guest can't approve themselves
    calls = await press(guest, { ...request, id: 5 }, /Сделать администратором/)
    assert.match(texts(calls, guest, "editMessageText")[0], /только администратор/)

    calls = await press(admin, request, "Разрешить: только предложка")
    assert.match(texts(calls, guest)[0], /Доступ открыт/)
    assert.match(texts(calls, admin2, "editMessageText")[0], /доступ открыт \(Админ\)/)
    const approved = card(calls, admin)
    const guestMember = (await api("/api/members", { token: owner })).data.members.find((m) => m.name === "Telegram: Гость")
    assert.equal(guestMember.role, "viewer")
    assert.match(texts(await press(admin2, request, "Сделать администратором"), admin2, "editMessageText")[0], /уже ответили/)

    // a file of a guest goes to the box without questions; administrators get it with the comment
    const cloudFiles = async () => (await api("/api/docs", { token: owner })).data.docs.length
    calls = await boxFile(guest, "Проповедь.png", { caption: "для воскресенья" })
    assert.match(texts(calls, guest)[0], /теперь в предложке.*Администратор решит/)
    assert.equal(card(calls, admin).text, "Предложка, от: Гость\nКартинка «Проповедь.png»\nКомментарий: для воскресенья")
    const first = card(calls, admin)
    const second = card(calls, admin2)
    calls = await press(admin, first, "Посмотреть")
    const copied = calls.find((c) => c.method === "copyMessages").params
    assert.equal(copied.from_chat_id, guest.id)
    assert.equal(copied.message_ids.length, 1)

    // the administrator picks any playlist from the full list; the others see it is settled, the guest is told
    calls = await press(admin, first, "Другой плейлист…")
    calls = await press(admin, card(calls, admin), /^В плейлист «Воскресенье 20/)
    assert.match(texts(calls, admin, "editMessageText").at(-1), /Добавлен в конец плейлиста «Воскресенье 20[^]*от: Гость/)
    assert.match(texts(calls, admin2, "editMessageText")[0], /Уже разобрано \(Админ\): плейлист/)
    assert.match(texts(calls, guest)[0], /принято, спасибо! Куда: плейлист «Воскресенье 20/)
    assert.match(texts(await press(admin2, second, "Только в медиатеку облака"), admin2, "editMessageText")[0], /уже разобрали/)

    // a failure keeps the suggestion; declining asks once more and tells the guest
    calls = await boxFile(guest, "Сломан.png")
    delete tgFiles["documents/Сломан.png"]
    const broken = card(calls, admin)
    calls = await press(admin, broken, "Только в медиатеку облака")
    assert.match(texts(calls, admin, "editMessageText").at(-1), /Не получилось/)
    assert.equal(texts(calls, guest).length, 0)
    assert.match(texts(await say(admin, { text: "/box" }), admin)[0], /В предложке: 1\./)
    calls = await press(admin, broken, "Отклонить")
    assert.equal(texts(calls, guest).length, 0)
    calls = await press(admin, card(calls, admin), "Да, отклонить")
    assert.match(texts(calls, guest)[0], /решил не добавлять/)
    assert.match(texts(await say(admin, { text: "/box" }), admin)[0], /пуста/)

    // an album is one suggestion
    calls = []
    for (const name of ["А1.png", "А2.png"]) await boxFile(guest, name, { media_group_id: "box" + base })
    for (let i = 0; i < 40 && tgCalls.filter((c) => c.method === "sendMessage").length < 3; i++) await sleep(250)
    const albumCard = card(tgCalls.slice(), admin)
    assert.match(albumCard.text, /2 файла \(2 картинки\)/)
    calls = await press(admin, albumCard, "Все только в медиатеку облака")
    assert.match(texts(calls, guest)[0], /принято/)

    // lyrics of a guest are confirmed first, and nothing is created until an administrator agrees
    const before = await cloudFiles()
    calls = await say(guest, { text: "Песня гостя\nСтрока один\nСтрока два" })
    assert.deepEqual(
        card(calls, guest).buttons.map((b) => b.text),
        ["В предложку", "Отмена"]
    )
    calls = await press(guest, card(calls, guest), "В предложку")
    assert.equal(await cloudFiles(), before)
    calls = await press(admin2, card(calls, admin2), "Создать песню")
    assert.match(texts(calls, admin2, "editMessageText").at(-1), /Песня «Песня гостя» создана/)
    assert.equal(await cloudFiles(), before + 1)

    // the administrator opens one playlist for the guest: now the guest is asked, and only about that one
    calls = await press(admin, approved, "Разрешить ещё и плейлисты")
    const grants = card(calls, admin)
    calls = await press(admin, grants, "«Воскресенье 20 декабря»")
    assert.ok(card(calls, admin).buttons.some((b) => b.text === "✅ «Воскресенье 20 декабря»"))
    calls = await boxFile(guest, "Сразу.png")
    const direct = card(calls, guest)
    assert.deepEqual(
        direct.buttons.map((b) => b.text),
        ["В плейлист «Воскресенье 20 декабря»", "В предложку", "Отмена"]
    )
    calls = await press(guest, direct, /^В плейлист/)
    assert.match(texts(calls, guest, "editMessageText").at(-1), /Добавлен в конец плейлиста/)
    // forbidden again: a question asked before that does not help, neither does the library
    const late = card(await boxFile(guest, "Поздно.png"), guest)
    await press(admin, grants, "«Воскресенье 20 декабря»")
    assert.match(texts(await press(guest, late, /^В плейлист/), guest, "editMessageText")[0], /добавлять нельзя/)

    // a folder opens the playlists in it, also the ones added later
    const socketMac = socket(owner, "Mac для папок")
    await socketMac.opened
    await socketMac.next((m) => m.type === "hello")
    const folder = "f" + base
    socketMac.send({ type: "put", reqId: "f1", kind: "folder", id: folder, base: 0, doc: { name: "Проповеди" + base, parent: "/" } })
    await socketMac.next((m) => m.type === "ack" && m.reqId === "f1")
    const addPlaylist = async (id, name) => {
        socketMac.send({ type: "put", reqId: id, kind: "project", id, base: 0, doc: { name, parent: folder, created: 1, shows: [] } })
        await socketMac.next((m) => m.type === "ack" && m.reqId === id)
    }
    await addPlaylist("p1" + base, "Первая неделя")
    const list = card(await press(admin, approved, "Разрешить ещё и плейлисты"), admin)
    await press(admin, list, /^Папка «Проповеди/)
    await addPlaylist("p2" + base, "Вторая неделя")
    socketMac.ws.close()
    const inFolder = card(await boxFile(guest, "Папка.png"), guest).buttons.map((b) => b.text)
    assert.deepEqual(inFolder.slice(0, 2).sort(), ["В плейлист «Вторая неделя»", "В плейлист «Первая неделя»"])

    // administrators can use the box too, and manage people; nobody changes their own rights
    calls = await press(admin, card(await boxFile(admin, "Не знаю куда.png"), admin), "В предложку")
    assert.match(texts(calls, admin, "editMessageText")[0], /\/box/)
    assert.match(card(calls, admin2).text, /от: Админ/)
    const people = card(await say(admin, { text: "/people" }), admin)
    assert.equal(people.buttons.length, 3)
    assert.equal(card(await press(admin, people, /^Админ ·/), admin).buttons.length, 1)
    calls = await press(admin, people, /^Гость ·/)
    calls = await press(admin, card(calls, admin), "Сделать администратором")
    assert.match(texts(calls, guest)[0], /Теперь вы администратор/)
    assert.match(texts(await say(guest, { text: "/box" }), guest)[0], /В предложке: 1/)
    const own = { id: 9, buttons: [{ text: "x", callback_data: `u:${guestMember.id}:viewer` }] }
    await press(guest, own, "x")
    assert.equal((await api("/api/members", { token: owner })).data.members.find((m) => m.id === guestMember.id).role, "editor")

    // disconnected: the bot does not know the person any more
    calls = await press(admin, card(await press(admin, people, /^Гость ·/), admin), "Отключить от бота")
    calls = await press(admin, card(calls, admin), "Да, отключить")
    assert.match(texts(calls, guest)[0], /отключил вас/)
    assert.match(texts(await boxFile(guest, "После.png"), guest)[0], /нужен доступ/)
    assert.equal(
        (await api("/api/members", { token: owner })).data.members.some((m) => m.id === guestMember.id),
        false
    )
})
