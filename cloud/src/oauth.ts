// OAuth 2.1 for AI agents (MCP connectors such as Claude's "custom connector").
// The person signs in with an NT Cloud invite code; the agent then becomes a member of the church
// with its own token, like any other device: it is listed in NT Cloud and can be disconnected there.
// Only what MCP clients need: metadata, dynamic client registration, authorization code + PKCE (S256).

import { json } from "./room"
import type { Env } from "./index"
import { clientAddress, codeFailed, codeTryAllowed, DAY, normalizeCode, randomToken, sha256 } from "./util"

const CODE_TTL = 5 * 60 * 1000

export function oauthMetadata(origin: string) {
    return {
        issuer: origin,
        authorization_endpoint: origin + "/oauth/authorize",
        token_endpoint: origin + "/oauth/token",
        registration_endpoint: origin + "/oauth/register",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
        scopes_supported: ["nt"]
    }
}

export function resourceMetadata(origin: string) {
    return { resource: origin + "/mcp", authorization_servers: [origin], bearer_methods_supported: ["header"], scopes_supported: ["nt"], resource_name: "NT Cloud" }
}

function validRedirect(uri: unknown): uri is string {
    if (typeof uri !== "string" || uri.length > 500) return false
    try {
        const url = new URL(uri)
        if (url.hash) return false
        if (url.protocol === "https:") return true
        // local apps (Claude Code, desktop clients) listen on loopback
        return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    } catch {
        return false
    }
}

export async function register(request: Request, env: Env) {
    const body = (await request.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown } | null
    const uris = Array.isArray(body?.redirect_uris) ? body!.redirect_uris : []
    if (!uris.length || uris.length > 10 || !uris.every(validRedirect)) return json({ error: "invalid_redirect_uri", error_description: "redirect_uris must be https or loopback URLs" }, 400)
    const name = String(body?.client_name || "AI agent").slice(0, 80)
    const id = "ntc-client-" + crypto.randomUUID()
    const now = Date.now()
    await env.DB.prepare("INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)").bind(id, name, JSON.stringify(uris), now).run()
    return json(
        {
            client_id: id,
            client_name: name,
            redirect_uris: uris,
            client_id_issued_at: Math.floor(now / 1000),
            grant_types: ["authorization_code"],
            response_types: ["code"],
            token_endpoint_auth_method: "none"
        },
        201
    )
}

async function getClient(env: Env, id: string | null) {
    if (!id) return null
    const row = await env.DB.prepare("SELECT id, name, redirect_uris FROM oauth_clients WHERE id = ?").bind(id).first<{ id: string; name: string; redirect_uris: string }>()
    return row ? { id: row.id, name: row.name, redirectUris: JSON.parse(row.redirect_uris) as string[] } : null
}

interface AuthParams {
    clientId: string
    redirectUri: string
    state: string
    challenge: string
}

function readParams(source: URLSearchParams): AuthParams & { responseType: string; method: string } {
    return {
        clientId: source.get("client_id") || "",
        redirectUri: source.get("redirect_uri") || "",
        state: source.get("state") || "",
        challenge: source.get("code_challenge") || "",
        method: source.get("code_challenge_method") || "",
        responseType: source.get("response_type") || ""
    }
}

function redirectHost(uri: string) {
    try {
        return new URL(uri).host
    } catch {
        return uri
    }
}

function redirectWith(uri: string, values: Record<string, string>) {
    const url = new URL(uri)
    Object.entries(values).forEach(([k, v]) => v && url.searchParams.set(k, v))
    return new Response(null, { status: 302, headers: { location: url.toString() } })
}

export async function authorize(request: Request, env: Env) {
    const url = new URL(request.url)
    const params = request.method === "POST" ? new URLSearchParams(await request.text()) : url.searchParams
    const p = readParams(params)

    const client = await getClient(env, p.clientId)
    if (!client) return page("Неизвестное приложение", "<p>Это приложение не зарегистрировано в NT Cloud. Подключите коннектор заново.</p>", 400)
    // never redirect to an address the client did not register
    if (!client.redirectUris.includes(p.redirectUri)) return page("Неверный адрес возврата", "<p>Адрес возврата не совпадает с зарегистрированным.</p>", 400)
    if (p.responseType !== "code") return redirectWith(p.redirectUri, { error: "unsupported_response_type", state: p.state })
    if (p.method !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(p.challenge)) return redirectWith(p.redirectUri, { error: "invalid_request", error_description: "PKCE S256 is required", state: p.state })

    if (request.method === "POST" && params.get("action") === "deny") return redirectWith(p.redirectUri, { error: "access_denied", state: p.state })

    let error = ""
    if (request.method === "POST" && !(await codeTryAllowed(env, clientAddress(request)))) error = "Слишком много неверных кодов. Попробуйте через 15 минут."
    else if (request.method === "POST") {
        const code = normalizeCode(params.get("invite"))
        const name =
            String(params.get("name") || "")
                .trim()
                .slice(0, 80) || client.name
        const invite = code
            ? await env.DB.prepare("SELECT code, church_id, role, expires_at, uses_left FROM invites WHERE code = ?").bind(code).first<{ code: string; church_id: string; role: string; expires_at: number | null; uses_left: number | null }>()
            : null
        if (!invite || (invite.expires_at && invite.expires_at < Date.now()) || (invite.uses_left !== null && invite.uses_left <= 0)) {
            error = "Код не подходит или устарел. Создайте новый код в NT Show: NT Cloud → Пригласить."
            await codeFailed(env, clientAddress(request))
        }
        else {
            if (invite.uses_left !== null) {
                const res = await env.DB.prepare("UPDATE invites SET uses_left = uses_left - 1 WHERE code = ? AND uses_left > 0").bind(code).run()
                if (!res.meta.changes) error = "Код уже использован."
            }
            if (!error) {
                const authCode = randomToken()
                // an agent never gets the owner role (it can't invite or remove people)
                const role = invite.role === "viewer" ? "viewer" : "editor"
                await env.DB.prepare("INSERT INTO oauth_codes (code_hash, client_id, redirect_uri, code_challenge, church_id, role, name, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                    .bind(await sha256(authCode), client.id, p.redirectUri, p.challenge, invite.church_id, role, name, Date.now() + CODE_TTL)
                    .run()
                return redirectWith(p.redirectUri, { code: authCode, state: p.state })
            }
        }
    }

    const hidden = (["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "response_type"] as const).map((k) => `<input type="hidden" name="${k}" value="${esc(params.get(k) || "")}">`).join("")
    return page(
        "Подключить к NT Cloud",
        `<p><b>${esc(client.name)}</b> просит доступ к песням и плейлистам вашей церкви в NT Cloud.</p>
        <p class="muted">После входа доступ получит адрес <b>${esc(redirectHost(p.redirectUri))}</b>. Если вы не узнаёте его, нажмите «Отмена».</p>
        <p class="muted">Создайте код приглашения в NT Show (NT Cloud → Пригласить, роль «Редактор») и введите его здесь. Агент появится в списке устройств церкви, там же его можно отключить.</p>
        <form method="post">${hidden}
            <label>Код приглашения<input name="invite" placeholder="ABCD-EFGH" autocomplete="off" autofocus required></label>
            <label>Как назвать агента<input name="name" value="${esc(client.name)}" maxlength="80"></label>
            ${error ? `<p class="error">${esc(error)}</p>` : ""}
            <div class="row"><button name="action" value="allow" type="submit">Подключить</button><button name="action" value="deny" type="submit" class="secondary" formnovalidate>Отмена</button></div>
        </form>`,
        error ? 400 : 200
    )
}

export async function token(request: Request, env: Env) {
    const type = request.headers.get("content-type") || ""
    const params = type.includes("application/json") ? new URLSearchParams((await request.json().catch(() => ({}))) as Record<string, string>) : new URLSearchParams(await request.text())
    const fail = (error: string, description: string) => json({ error, error_description: description }, 400)

    if (params.get("grant_type") !== "authorization_code") return fail("unsupported_grant_type", "Only authorization_code is supported")
    const code = params.get("code") || ""
    const verifier = params.get("code_verifier") || ""
    if (!code || !verifier) return fail("invalid_request", "code and code_verifier are required")

    const codeHash = await sha256(code)
    // single use: take the code out before checking it
    const row = await env.DB.prepare("DELETE FROM oauth_codes WHERE code_hash = ? RETURNING *").bind(codeHash).first<{ client_id: string; redirect_uri: string; code_challenge: string; church_id: string; role: string; name: string; expires_at: number }>()
    if (!row || row.expires_at < Date.now()) return fail("invalid_grant", "The code is not valid or has expired")
    if (params.get("client_id") && params.get("client_id") !== row.client_id) return fail("invalid_grant", "Wrong client")
    if (params.get("redirect_uri") && params.get("redirect_uri") !== row.redirect_uri) return fail("invalid_grant", "Wrong redirect_uri")
    if ((await s256(verifier)) !== row.code_challenge) return fail("invalid_grant", "PKCE check failed")

    const accessToken = randomToken()
    const memberId = crypto.randomUUID()
    const now = Date.now()
    await env.DB.prepare("INSERT INTO members (id, church_id, token_hash, name, role, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(memberId, row.church_id, await sha256(accessToken), row.name, row.role, now, now)
        .run()

    // the token lives until the agent is disconnected in NT Cloud (like a device)
    return json({ access_token: accessToken, token_type: "Bearer", scope: "nt", expires_in: Math.floor((365 * DAY) / 1000) })
}

async function s256(verifier: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "")
}

function esc(text: string) {
    return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

function page(title: string, body: string, status = 200) {
    const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · NT Cloud</title><link rel="icon" href="/icon-64.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141416;color:#e8e8ec;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{width:min(420px,92vw);background:#1a1a1d;border:1px solid #2c2c33;border-radius:14px;padding:28px}
h1{font-size:20px;margin:0 0 14px}.brand{color:#4c8dff;font-weight:700;letter-spacing:.04em;font-size:12px;margin-bottom:6px}
.muted{color:#9a9aa5;font-size:13px}label{display:block;margin:14px 0 0;font-size:13px;color:#b4b4bd}
input{display:block;width:100%;margin-top:6px;padding:10px 12px;border-radius:8px;border:1px solid #33333b;background:#24242a;color:#fff;font-size:16px}
input[name=invite]{letter-spacing:.12em;text-transform:uppercase}.row{display:flex;gap:10px;margin-top:20px}
button{flex:1;padding:11px;border:0;border-radius:8px;background:#4c8dff;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
button.secondary{background:#2c2c33;color:#ddd}.error{color:#ff453a;font-size:13px}
</style></head><body><main><div class="brand">NT CLOUD</div><h1>${esc(title)}</h1>${body}</main></body></html>`
    return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'", "cache-control": "no-store" } })
}
