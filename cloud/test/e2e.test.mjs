// End-to-end test of NT Cloud against `wrangler dev` (local D1, R2 and Durable Objects).
// Run: npm test   (or NT_CLOUD_URL=https://... ADMIN_SECRET=... node --test test/e2e.test.mjs)

import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { after, before, test } from "node:test"
import assert from "node:assert/strict"

const PORT = 8799
let BASE = process.env.NT_CLOUD_URL || `http://127.0.0.1:${PORT}`
const SECRET = process.env.ADMIN_SECRET || "test-secret"
let server = null

before(async () => {
    if (process.env.NT_CLOUD_URL) return
    server = spawn("npx", ["wrangler", "dev", "--local", "--port", String(PORT), "--ip", "127.0.0.1"], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } })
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
    const loose = await ok("upload_media", { data_base64: png.toString("base64"), name: "Фон: Рождество.png" })
    assert.equal(loose.path, `ntcloud://${pngSha}/${encodeURIComponent("Фон_ Рождество.png")}`)
    assert.equal(loose.type, "image")
    assert.ok((await ok("list_media", { query: "рождество" })).some((f) => f.path === loose.path))
    const again = await ok("upload_media", { data_base64: png.toString("base64"), name: "Фон: Рождество.png", playlist: playlist.id })
    assert.equal(again.alreadyInCloud, true)
    assert.equal(again.playlist.id, playlist.id)
    const withMedia = await ok("get_playlist", { playlist: playlist.id })
    assert.equal(withMedia.items.at(-1).name, "Фон_ Рождество.png")
    assert.equal((await api(`/api/media/${pngSha}`, { token: owner, method: "HEAD" })).status, 200)
    assert.ok((await call("upload_media", { url: "http://example.com/a.png" })).error)
    assert.ok((await call("upload_media", { data_base64: png.toString("base64"), name: "notes.txt" })).error)
    assert.ok((await call("upload_media", { data_base64: png.toString("base64"), name: "x.png" }, viewer)).error)
    await ok("remove_playlist_item", { playlist: playlist.id, index: withMedia.items.length - 1 })

    // read-only devices can look but not change
    const denied = await call("create_playlist", { name: "x" }, viewer)
    assert.ok(denied.error)
    assert.ok(!(await call("list_playlists", {}, viewer)).error)

    // disconnecting the agent in NT Cloud ends its access
    await api(`/api/members/${me.data.member.id}`, { token: owner, method: "DELETE" })
    assert.equal((await api("/mcp", { token: agent, method: "POST", body: { jsonrpc: "2.0", id: 1, method: "ping" } })).status, 401)
    mac.ws.close()
})
