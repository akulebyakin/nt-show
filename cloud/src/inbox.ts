// Inbox: files that only NT Show on a computer can import (.pro, .proPlaylist, PowerPoint, PDF).
//
// - the Telegram bot puts the file into R2 (churches/<id>/media/<sha256>, like every media file) and adds a row
//   to the D1 table `inbox`; the church's Durable Object tells the connected computers ({ type: "inbox" })
// - a computer asks for the waiting files (GET /api/inbox), takes one (POST /api/inbox/<id>/claim: only one
//   computer gets it), downloads it like any cloud file, imports it with its own converters and reports
//   the result (POST /api/inbox/<id>/done); the songs and playlists it made reach the cloud by the usual sync
// - the bot writes the result into the Telegram message where the person chose the playlist
// - an AI agent adds PowerPoint files the same way (import_presentation in agent.ts) and asks for the result (list_imports)

import type { Env } from "./index"
import { json, type MemberInfo } from "./room"
import { DAY } from "./util"

export type InboxFormat = "pro" | "proplaylist" | "powerpoint" | "pdf"
export const INBOX_FORMATS: InboxFormat[] = ["pro", "proplaylist", "powerpoint", "pdf"]

/** a computer that took a file and went quiet (closed, crashed) gives it back after this time */
const CLAIM_TIMEOUT = 15 * 60 * 1000
/** files nobody imported in this time are not offered any more */
const WAIT_LIMIT = 14 * DAY
const KEEP_ROWS = 30 * DAY

export interface InboxItem {
    sha: string
    name: string
    format: InboxFormat
    size: number
    playlist?: { id: string; name: string }
    /** where the bot reports the result */
    chatId?: number
    messageId?: number
}

/** what the computer reports */
export interface DoneReport {
    ok?: boolean
    /** songs (shows) it made */
    shows?: { name?: string; slides?: number }[]
    /** the playlist the songs were added to */
    playlist?: string
    /** playlists it made (.proPlaylist) */
    playlists?: string[]
    /** why it failed: download | nothing | media_off | other text */
    error?: string
}

/** adds a file and tells the computers; returns how many computers that can import it are online */
export async function addToInbox(env: Env, member: MemberInfo, item: InboxItem): Promise<number> {
    await insertInbox(env, member, item)
    return env.ROOM.get(env.ROOM.idFromName(member.churchId)).inboxChanged()
}

/** only the row: whoever calls it tells the computers (the church's Durable Object does it itself) */
export async function insertInbox(env: Env, member: MemberInfo, item: InboxItem): Promise<string> {
    const now = Date.now()
    const id = crypto.randomUUID()
    await env.DB.batch([
        env.DB.prepare("DELETE FROM inbox WHERE church_id = ? AND created_at < ?").bind(member.churchId, now - KEEP_ROWS),
        env.DB.prepare("INSERT INTO inbox (id, church_id, sha, name, format, size, playlist_id, playlist_name, by_name, chat_id, message_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, member.churchId, item.sha, item.name.slice(0, 300), item.format, item.size, item.playlist?.id ?? null, item.playlist?.name.slice(0, 200) ?? null, member.memberName.slice(0, 80), item.chatId === undefined ? null : String(item.chatId), item.messageId ?? null, now)
    ])
    return id
}

export interface ImportStatus {
    id: string
    name: string
    format: InboxFormat
    playlist?: string
    status: "waiting" | "importing" | "done" | "failed" | "expired"
    computer?: string
    createdAt: number
    result?: DoneReport
}

/** the newest files of the inbox with what became of them */
export async function listInbox(env: Env, churchId: string, limit: number): Promise<ImportStatus[]> {
    const now = Date.now()
    const { results } = await env.DB.prepare("SELECT * FROM inbox WHERE church_id = ? AND created_at > ? ORDER BY created_at DESC LIMIT ?")
        .bind(churchId, now - KEEP_ROWS, limit)
        .all<Row>()
    return results.map((row) => {
        let status = row.status as ImportStatus["status"]
        // the computer went quiet: the file is offered again
        if (status === "importing" && (row.claimed_at || 0) < now - CLAIM_TIMEOUT) status = "waiting"
        if (status === "waiting" && row.created_at <= now - WAIT_LIMIT) status = "expired"
        return {
            id: row.id,
            name: row.name,
            format: row.format,
            playlist: row.playlist_name || undefined,
            status,
            computer: status === "waiting" || status === "expired" ? undefined : row.claimed_name || undefined,
            createdAt: row.created_at,
            result: row.result ? (JSON.parse(row.result) as DoneReport) : undefined
        }
    })
}

type Row = {
    id: string
    sha: string
    name: string
    format: InboxFormat
    size: number
    playlist_id: string | null
    playlist_name: string | null
    by_name: string | null
    chat_id: string | null
    message_id: number | null
    status: string
    claimed_by: string | null
    claimed_name: string | null
    claimed_at: number | null
    result: string | null
    created_at: number
}

/** /api/inbox and /api/inbox/<id>/(claim|done), for computers of the church */
export async function handleInbox(request: Request, env: Env, member: MemberInfo, id?: string, action?: string): Promise<Response> {
    if (member.role === "viewer") return json({ error: "Read only access" }, 403)
    const now = Date.now()

    if (!id && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT * FROM inbox WHERE church_id = ? AND created_at > ? AND (status = 'waiting' OR (status = 'importing' AND claimed_at < ?)) ORDER BY created_at LIMIT 20")
            .bind(member.churchId, now - WAIT_LIMIT, now - CLAIM_TIMEOUT)
            .all<Row>()
        return json({ items: results.map(publicItem) })
    }
    if (!id || request.method !== "POST") return json({ error: "Not found" }, 404)

    if (action === "claim") {
        const row = await env.DB.prepare("UPDATE inbox SET status = 'importing', claimed_by = ?, claimed_name = ?, claimed_at = ? WHERE id = ? AND church_id = ? AND (status = 'waiting' OR (status = 'importing' AND claimed_at < ?)) RETURNING *")
            .bind(member.memberId, member.memberName.slice(0, 80), now, id, member.churchId, now - CLAIM_TIMEOUT)
            .first<Row>()
        if (!row) return json({ error: "Another computer is importing this file" }, 409)
        return json({ ok: true, item: publicItem(row) })
    }

    if (action === "done") {
        const body = ((await request.json().catch(() => null)) || {}) as DoneReport
        const report = cleanReport(body)
        const row = await env.DB.prepare("UPDATE inbox SET status = ?, result = ?, finished_at = ? WHERE id = ? AND church_id = ? AND status = 'importing' AND claimed_by = ? RETURNING *")
            .bind(report.ok ? "done" : "failed", JSON.stringify(report), now, id, member.churchId, member.memberId)
            .first<Row>()
        if (!row) return json({ error: "This file is not being imported by this computer" }, 409)
        if (row.chat_id && env.TELEGRAM_BOT_TOKEN) await reportToTelegram(env, row, report, member.memberName).catch((err) => console.error("inbox report", err))
        return json({ ok: true })
    }

    return json({ error: "Not found" }, 404)
}

function publicItem(row: Row) {
    return { id: row.id, sha: row.sha, name: row.name, format: row.format, size: row.size, playlistId: row.playlist_id || undefined, playlistName: row.playlist_name || undefined, by: row.by_name || undefined, createdAt: row.created_at }
}

function cleanReport(body: DoneReport): DoneReport {
    const text = (value: unknown, max: number) => String(value ?? "").slice(0, max)
    return {
        ok: body.ok === true,
        shows: (Array.isArray(body.shows) ? body.shows : []).slice(0, 200).map((s) => ({ name: text(s?.name, 120), slides: Math.max(0, Math.floor(Number(s?.slides) || 0)) })),
        playlist: body.playlist ? text(body.playlist, 120) : undefined,
        playlists: (Array.isArray(body.playlists) ? body.playlists : []).slice(0, 20).map((p) => text(p, 120)),
        error: body.error ? text(body.error, 300) : undefined
    }
}

// TELEGRAM

const ERRORS: Record<string, string> = {
    download: "компьютер не смог скачать файл из облака",
    nothing: "в файле не нашлось слайдов, или NT Show не смог его прочитать",
    media_off: "на этом компьютере выключена отправка картинок и видео в облако (Настройки → NT Cloud), а без неё другие компьютеры не увидят слайды"
}

/** the text for the Telegram message (exported for tests) */
export function reportText(name: string, report: DoneReport, device: string) {
    if (!report.ok) return `Не получилось импортировать «${name}» на компьютере «${device}»: ${ERRORS[report.error || ""] || report.error || "неизвестная ошибка"}.`

    const lines = [`Готово: «${name}» импортирован на компьютере «${device}».`]
    const shows = report.shows || []
    if (shows.length === 1) lines.push(`Презентация «${shows[0].name}»${shows[0].slides ? `: ${slidesText(shows[0].slides)}` : ""}.`)
    else if (shows.length > 1) {
        lines.push(`Презентаций: ${shows.length}.`)
        shows.slice(0, 10).forEach((s) => lines.push(`• ${s.name}${s.slides ? ` (${slidesText(s.slides)})` : ""}`))
        if (shows.length > 10) lines.push("• …")
    }
    if (report.playlists?.length) lines.push(`Новый плейлист: ${report.playlists.map((p) => `«${p}»`).join(", ")}.`)
    else if (report.playlist) lines.push(`Добавлено в конец плейлиста «${report.playlist}».`)
    else lines.push("Она в библиотеке NT Show, в плейлист её можно добавить позже.")
    lines.push("Остальные компьютеры получат это при синхронизации.")
    return lines.join("\n")
}

function slidesText(count: number) {
    const last = count % 10
    const lastTwo = count % 100
    const word = last === 1 && lastTwo !== 11 ? "слайд" : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "слайда" : "слайдов"
    return `${count} ${word}`
}

async function reportToTelegram(env: Env, row: Row, report: DoneReport, device: string) {
    const base = (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/+$/, "")
    const text = reportText(row.name, report, device)
    const call = (method: string, body: Record<string, unknown>) => fetch(`${base}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((res) => res.json() as Promise<{ ok?: boolean }>)
    // a new message (as an answer to the one with the buttons), so the person gets a notification
    const reply = row.message_id ? { reply_parameters: { message_id: row.message_id, allow_sending_without_reply: true } } : {}
    const sent = await call("sendMessage", { chat_id: row.chat_id, text, ...reply })
    if (!sent?.ok) console.error("inbox report: Telegram did not take the message")
}
