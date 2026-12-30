/**
 * WARNING: This file should ONLY be accessed through ChurchPlanningProvider and request.ts.
 *
 * Sign-in to Church Planning: OAuth 2.1 in the browser, with PKCE and without a client secret.
 * The tokens never leave the main process and are never logged.
 */

import { createHash, randomBytes } from "crypto"
import express from "express"
import type { Server } from "http"
import { ToMain } from "../../../types/IPC/ToMain"
import { getContentProviderAccess, setContentProviderAccess } from "../../data/contentProviders"
import { sendToMain } from "../../IPC/main"
import { openURL } from "../../IPC/responsesMain"
import { httpsRequest } from "../../utils/requests"

export type ChurchPlanningScopes = "read"
export type ChurchPlanningAuthData = {
    access_token: string
    refresh_token: string
    token_type: "Bearer"
    created_at: number
    expires_in: number
    scope: ChurchPlanningScopes
}

export const CHURCH_PLANNING_URL = (process.env.CHURCH_PLANNING_URL || "https://app.churchplanning.app").replace(/\/+$/, "")
export const CHURCH_PLANNING_PORT = 5504
// website/public/oauth/church-planning.json: says who NT Show is, and which address the browser may return to
export const CHURCH_PLANNING_CLIENT_ID = "https://ntshow.app/oauth/church-planning.json"

const PROVIDER_ID = "churchplanning"
const SCOPE: ChurchPlanningScopes = "read"
const OAUTH_SCOPES = "song:read chart:read service:read live:cue"
const RESOURCE = `${CHURCH_PLANNING_URL}/api`
const CALLBACK_PATH = "/auth/complete"
// "localhost" is refused by Church Planning
const REDIRECT_URI = `http://127.0.0.1:${CHURCH_PLANNING_PORT}${CALLBACK_PATH}`
const SIGN_IN_TIMEOUT = 10 * 60 * 1000
const EXPIRY_MARGIN = 60 // seconds

export type RequestError = Error & { statusCode?: number; headers?: { [key: string]: string | undefined } }

export function request<T>(path: string, method: "GET" | "POST", headers: object = {}, content: object = {}): Promise<T> {
    return new Promise((resolve, reject) => {
        httpsRequest(CHURCH_PLANNING_URL, path, method, headers, content, (err, result) => (err ? reject(err as RequestError) : resolve(result as T)))
    })
}

const postForm = <T>(path: string, content: object) => request<T>(path, "POST", { "Content-Type": "application/x-www-form-urlencoded" }, content)

// ACCESS

let pendingRefresh: Promise<ChurchPlanningAuthData | null> | null = null
let pendingSignIn: { promise: Promise<ChurchPlanningAuthData | null>; url: string; cancel: () => void } | null = null

const getStored = (): ChurchPlanningAuthData | null => getContentProviderAccess(PROVIDER_ID, SCOPE)

function store(tokens: Partial<ChurchPlanningAuthData>, previous?: ChurchPlanningAuthData): ChurchPlanningAuthData {
    const access: ChurchPlanningAuthData = {
        access_token: tokens.access_token || "",
        // a refresh token works only once, so the new one has to be saved every time
        refresh_token: tokens.refresh_token || previous?.refresh_token || "",
        token_type: "Bearer",
        created_at: Math.floor(Date.now() / 1000),
        expires_in: tokens.expires_in || 3600,
        scope: SCOPE
    }
    setContentProviderAccess(PROVIDER_ID, SCOPE, access)
    return access
}

/**
 * A token that works now, or null if the person has to sign in.
 * `signIn`: opens the browser when needed, only for something the person pressed.
 */
export async function getAccess(signIn = false, force = false): Promise<ChurchPlanningAuthData | null> {
    const stored = getStored()
    let access = stored
    if (stored && (force || Date.now() / 1000 >= stored.created_at + stored.expires_in - EXPIRY_MARGIN)) {
        // two refreshes at once would use the same token twice, which ends the connection
        if (!pendingRefresh) {
            pendingRefresh = refresh(stored).finally(() => {
                pendingRefresh = null
            })
        }
        access = await pendingRefresh
    }

    if (!access && signIn) access = await openSignIn()
    return access
}

/** Rejects if there is no internet: the connection is kept for the next time */
async function refresh(access: ChurchPlanningAuthData): Promise<ChurchPlanningAuthData | null> {
    try {
        const tokens = await postForm<Partial<ChurchPlanningAuthData>>("/oauth2/token", { grant_type: "refresh_token", refresh_token: access.refresh_token, client_id: CHURCH_PLANNING_CLIENT_ID, resource: RESOURCE })
        // disconnected in the meantime
        if (!getStored()) return null
        return store(tokens, access)
    } catch (err) {
        const status = (err as RequestError).statusCode
        if (status !== 400 && status !== 401) throw err

        // expired, or removed in Church Planning
        setContentProviderAccess(PROVIDER_ID, SCOPE, null)
        return null
    }
}

export function disconnect() {
    pendingSignIn?.cancel()

    const access = getStored()
    setContentProviderAccess(PROVIDER_ID, SCOPE, null)
    // a successful answer is empty, and offline there is nothing more to do
    if (access?.refresh_token) postForm("/oauth2/revoke", { token: access.refresh_token, client_id: CHURCH_PLANNING_CLIENT_ID }).catch(() => undefined)
}

// SIGN IN

function openSignIn(): Promise<ChurchPlanningAuthData | null> {
    if (pendingSignIn) {
        // the browser tab may have been closed
        openURL(pendingSignIn.url)
        return pendingSignIn.promise
    }

    const verifier = randomBytes(32).toString("base64url")
    const state = randomBytes(16).toString("base64url")
    const params = new URLSearchParams({
        response_type: "code",
        client_id: CHURCH_PLANNING_CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        scope: OAUTH_SCOPES,
        state,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        resource: RESOURCE
    })
    const url = `${CHURCH_PLANNING_URL}/oauth/authorize?${params.toString()}`

    let cancel: () => void = () => undefined
    const promise = new Promise<ChurchPlanningAuthData | null>((resolve) => {
        let server: Server | null = null
        const finish = (result: ChurchPlanningAuthData | null) => {
            clearTimeout(timeout)
            server?.close()
            pendingSignIn = null
            resolve(result)
        }
        const timeout = setTimeout(() => finish(null), SIGN_IN_TIMEOUT)
        cancel = () => finish(null)

        const app = express()
        app.get(CALLBACK_PATH, async (req, res) => {
            // not the answer to this sign-in
            if (req.query.state !== state) return void res.status(400).send(page("Something went wrong", "Go back to NT Show and connect again."))

            const code = req.query.code?.toString()
            if (!code) {
                res.send(page("Not connected", "You can close this page."))
                return finish(null)
            }

            try {
                const tokens = await postForm<Partial<ChurchPlanningAuthData>>("/oauth2/token", { grant_type: "authorization_code", code, client_id: CHURCH_PLANNING_CLIENT_ID, redirect_uri: REDIRECT_URI, code_verifier: verifier, resource: RESOURCE })
                const access = store(tokens)
                res.send(page("NT Show is connected", "You can close this page."))
                sendToMain(ToMain.PROVIDER_CONNECT, { providerId: PROVIDER_ID, success: true, isFirstConnection: true })
                finish(access)
            } catch (err) {
                console.error("Church Planning sign-in failed:", (err as Error).message)
                res.send(page("Could not connect", "Go back to NT Show and try again."))
                sendToMain(ToMain.ALERT, "nt.church_planning_sign_in_failed")
                finish(null)
            }
        })

        // only this computer may answer
        server = app.listen(CHURCH_PLANNING_PORT, "127.0.0.1", () => openURL(url))
        server.once("error", (err) => {
            console.error("Church Planning sign-in could not start:", err.message)
            sendToMain(ToMain.ALERT, "nt.church_planning_sign_in_failed")
            finish(null)
        })
    })

    pendingSignIn = { promise, url, cancel }
    return promise
}

const page = (title: string, text: string) => `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${title}</title></head>
<body style="padding: 80px;background: #141416;color: #f0f0ff;font-family: system-ui;font-size: 1.2em;">
<h1 style="color: #4c8dff;">${title}</h1><p>${text}</p>
</body></html>`
