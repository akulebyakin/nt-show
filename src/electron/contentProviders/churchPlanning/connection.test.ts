// Sign-in and requests against a small local server that answers like Church Planning.
import http from "http"
import type { AddressInfo } from "net"
import { createHash } from "crypto"
import { readFileSync } from "fs"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({ access: null as any, sent: [] as [string, any][], openedUrl: "" }))
vi.mock("../../data/contentProviders", () => ({ getContentProviderAccess: () => state.access, setContentProviderAccess: (_id: string, _scope: string, data: any) => (state.access = data) }))
vi.mock("../../IPC/main", () => ({ sendToMain: (channel: string, data: any) => state.sent.push([channel, data]) }))
vi.mock("../../IPC/responsesMain", () => ({ openURL: (url: string) => (state.openedUrl = url), createLog: vi.fn(), logError: vi.fn() }))
vi.mock("../../utils/files", () => ({ createFolder: vi.fn() }))

let server: http.Server
let refreshes = 0
let limited = 0
let refuseRefresh = false
let validToken = "access-1"

const items = [
    { itemId: 3, position: 2, type: "SONG", title: null, notes: null, songId: 7, songTitle: "Песма", arrangementId: 5 },
    { itemId: 1, position: 0, type: "HEADER", title: "Начало", notes: null, songId: null, songTitle: null, arrangementId: null },
    { itemId: 2, position: 1, type: "SERMON", title: "Проповедь", notes: "40 min", songId: null, songTitle: null, arrangementId: null }
]
const answers: { [path: string]: any } = {
    "/api/v1/me/token": { organizationId: "church", organizationName: "Наша церковь" },
    "/api/v1/services": { content: [{ id: 9 }], last: true },
    "/api/v1/services/9/charts": { serviceId: 9, title: "Богослужение", serviceDate: "2027-01-03", startTime: "10:30", items },
    // long enough to arrive in several chunks
    "/api/v1/songs/7": { id: 7, title: "Песма", artist: null, ccliNumber: null, defaultKey: "D", chordChart: `{soc}\n${"Љубав ђак ш ".repeat(20000)}\n{eoc}` },
    "/api/v1/songs/7/arrangements": [{ id: 5, name: "Short", isDefault: true, chordChart: null, sections: [] }]
}

beforeAll(async () => {
    server = http.createServer(async (req, res) => {
        let body = ""
        for await (const chunk of req) body += chunk
        const send = (status: number, data: any, headers = {}) => res.writeHead(status, { "Content-Type": "application/json", ...headers }).end(JSON.stringify(data))
        const path = req.url!.split("?")[0]

        if (path === "/oauth2/token") {
            const params = new URLSearchParams(body)
            if (params.get("grant_type") === "refresh_token") {
                refreshes++
                if (refuseRefresh) return send(400, { error: "invalid_grant" })
                validToken = `access-${params.get("refresh_token")}`
                return send(200, { access_token: validToken, refresh_token: "next", expires_in: 3600 })
            }
            const challenge = new URL(state.openedUrl).searchParams.get("code_challenge")
            if (createHash("sha256").update(params.get("code_verifier")!).digest("base64url") !== challenge) return send(400, {})
            return send(200, { access_token: validToken, refresh_token: "first", expires_in: 3600 })
        }
        if (req.headers.authorization !== `Bearer ${validToken}`) return send(401, {})
        if (limited-- > 0) return send(429, {}, { "Retry-After": "1" })
        return answers[path] ? send(200, answers[path]) : send(404, {})
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    process.env.CHURCH_PLANNING_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => server.close())

const access = (expires_in = 3600) => ({ access_token: "access-1", refresh_token: "one", token_type: "Bearer", created_at: Math.floor(Date.now() / 1000), expires_in, scope: "read" })

beforeEach(() => {
    Object.assign(state, { access: access(), sent: [], openedUrl: "" })
    refreshes = 0
    limited = 0
    refuseRefresh = false
    validToken = "access-1"
})

describe("Church Planning sign-in", () => {
    it("signs in through the browser and refuses an answer that is not for it", async () => {
        state.access = null
        const { getAccess, CHURCH_PLANNING_CLIENT_ID } = await import("./connect")
        const signIn = getAccess(true)
        await vi.waitFor(() => expect(state.openedUrl).not.toBe(""))

        const asked = new URL(state.openedUrl).searchParams
        const redirect = asked.get("redirect_uri")!
        // the public file about NT Show has to say exactly the same
        const metadata = JSON.parse(readFileSync("website/public/oauth/church-planning.json", "utf8"))
        expect(metadata.redirect_uris).toEqual([redirect])
        expect(metadata.client_id).toBe(CHURCH_PLANNING_CLIENT_ID)

        const ask = (query: string) => new Promise<number>((resolve) => http.get(`${redirect}?${query}`, (res) => resolve(res.resume().statusCode!)))
        expect(await ask("code=x&state=wrong")).toBe(400)
        expect(state.access).toBeNull()

        expect(await ask(`code=x&state=${asked.get("state")}`)).toBe(200)
        expect((await signIn)?.refresh_token).toBe("first")
        expect(state.access.refresh_token).toBe("first")
    })

    it("uses a refresh token once and saves the new one", async () => {
        state.access = access(0)
        const { getAccess } = await import("./connect")
        await Promise.all([getAccess(), getAccess()])
        expect(refreshes).toBe(1)
        expect(state.access.refresh_token).toBe("next")
    })
})

describe("Church Planning services", () => {
    it("become playlists in the order of the service", async () => {
        const { loadServices } = await import("./request")
        limited = 1
        await loadServices(false)

        const { shows, projects } = state.sent.find(([channel]) => channel === "PROVIDER_PROJECTS")![1]
        expect(projects[0]).toMatchObject({ name: "2027-01-03 Богослужение", folderName: "Наша церковь" })
        expect(projects[0].items).toMatchObject([
            { type: "section", name: "Начало" },
            { type: "section", name: "Проповедь", notes: "40 min" },
            { type: "show", id: shows[0].id, layout: "cp_5" }
        ])
        expect(JSON.stringify(shows)).not.toContain("\uFFFD")
    })

    it("offers the songs of the next services, with the planned arrangement", async () => {
        const { getUpcomingServices, getSongs } = await import("./request")
        const services = answers["/api/v1/services"]
        const song = (songId: number, position: number) => ({ ...items[0], itemId: 100 + position, position, songId, songTitle: `Song ${songId}`, arrangementId: null })
        // not in order, one without songs, and more than are offered
        answers["/api/v1/services"] = {
            content: [
                { id: 13, serviceDate: "2027-01-24" },
                { id: 12, serviceDate: "2027-01-17" },
                { id: 11, serviceDate: "2027-01-10" },
                { id: 10, serviceDate: "2027-01-03", startTime: "18:00" },
                { id: 9, serviceDate: "2027-01-03", startTime: "10:30" }
            ],
            last: true
        }
        answers["/api/v1/services/10/charts"] = { serviceId: 10, title: null, serviceDate: "2027-01-03", startTime: "18:00", items: [song(2, 2), song(1, 1), song(2, 3)] }
        answers["/api/v1/services/11/charts"] = { serviceId: 11, title: "Prayer", serviceDate: "2027-01-10", startTime: null, items: [items[1]] }
        answers["/api/v1/services/12/charts"] = { serviceId: 12, title: "Sunday", serviceDate: "2027-01-17", startTime: null, items: [song(1, 0)] }
        answers["/api/v1/services/13/charts"] = { serviceId: 13, title: "Later", serviceDate: "2027-01-24", startTime: null, items: [song(1, 0)] }

        const upcoming = await getUpcomingServices()
        expect(upcoming!.map((a) => [a.id, a.songs.map(({ id }) => id)])).toEqual([
            [9, [7]],
            [10, [1, 2]],
            [12, [1]]
        ])
        expect(upcoming![0]).toEqual({ id: 9, title: "Богослужение", date: "2027-01-03", startTime: "10:30", songs: [{ id: 7, title: "Песма", arrangementId: 5 }] })
        answers["/api/v1/services"] = services

        const layouts = async (arrangementId?: number | null) => (await getSongs([{ id: 7, arrangementId }]))![0].layout
        expect(await layouts(5)).toBe("cp_5")
        expect(await layouts(null)).toBe("cp_song")
        expect(await layouts()).toBe("cp_5")
        // deleted after the list was opened
        expect(await layouts(99)).toBe("cp_5")
    })

    it("does not open the browser or a window only to offer services", async () => {
        const { getUpcomingServices } = await import("./request")
        state.access = null
        expect(await getUpcomingServices()).toBeNull()
        expect(state).toMatchObject({ openedUrl: "", sent: [] })
    })

    it("asks to sign in again at startup without opening the browser", async () => {
        const { loadServices } = await import("./request")
        state.access = access(0)
        refuseRefresh = true
        await loadServices(false)
        expect(state.sent).toEqual([["TOAST", "nt.church_planning_signed_out"]])
        expect(state.openedUrl).toBe("")
        expect(state.access).toBeNull()
    })

    it("gets a new token when the old one was ended early", async () => {
        const { searchSongs } = await import("./request")
        validToken = "something else"
        answers["/api/v1/songs"] = { content: [{ id: 7, title: "Песма", artist: null }], last: true }
        expect(await searchSongs("пес")).toEqual([{ id: 7, title: "Песма", artist: "" }])
        expect(refreshes).toBe(1)
    })
})
