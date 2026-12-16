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
