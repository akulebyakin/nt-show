// Telegram bot: what its parts share (telegram.ts, telegramAccess.ts, telegramBox.ts):
// types, calls to the Bot API, the church's playlists, the buttons "where to put it".

import { mediaType } from "./agent"
import type { InboxFormat } from "./inbox"
import type { Env } from "./index"
import type { MemberInfo } from "./room"

export interface TgUser {
    id: number
    first_name?: string
    last_name?: string
    username?: string
}

export interface TgFile {
    file_id: string
    file_name?: string
    mime_type?: string
    file_size?: number
}

export interface TgMessage {
    message_id: number
    from?: TgUser
    chat: { id: number; type: string }
    date: number
    media_group_id?: string
    text?: string
    caption?: string
    document?: TgFile
    photo?: (TgFile & { width: number; height: number })[]
    video?: TgFile
    audio?: TgFile & { title?: string; performer?: string }
    animation?: TgFile
    voice?: TgFile
    video_note?: TgFile
}

export interface TgCallback {
    id: string
    from: TgUser
    data?: string
    message?: TgMessage
}

/** a pressed button of a message */
export interface Press {
    chat: number
    messageId: number
    /** the text of the message with the button */
    text: string
    answer: (text?: string) => Promise<unknown>
}

export interface Button {
    text: string
    callback_data: string
}

export interface Playlist {
    id: string
    name: string
    folder?: string
}

/** a picture, video or audio file that waits for the person's answer */
export interface MediaFile {
    fileId: string
    name: string
    size: number
    compressed?: boolean
    note?: string
    messageId?: number
}

/** what waits for the person's answer; `messages` are the person's own messages it came in, `note` is their caption */
export type Pending = { playlists: Playlist[]; messages?: number[]; note?: string } & ({ kind: "media"; fileId: string; name: string } | { kind: "album"; files: MediaFile[]; chat: number } | { kind: "song"; name: string; lyrics: string } | { kind: "import"; fileId: string; name: string; format: InboxFormat; size: number; chat: number })

/** puts what waited where the person chose; returns the text for them */
export type Place = (env: Env, member: MemberInfo, pending: Pending, chat: number, messageId: number, playlist?: Playlist) => Promise<string>

export const FORMAT_NAMES: Record<InboxFormat, string> = { pro: "Презентация ProPresenter", proplaylist: "Плейлист ProPresenter", powerpoint: "Презентация PowerPoint", pdf: "PDF" }

export const PAGE = 8

// PEOPLE

/** administrators put files anywhere and decide about others; everybody else has the suggestion box and the playlists they were given */
export const isAdmin = (member: MemberInfo) => member.role !== "viewer"

export const personName = (memberName: string) => memberName.replace(/^Telegram: /, "") || "Без имени"

/** Telegram user ids of the church's administrators in the bot (a private chat has the same id) */
export async function adminChats(env: Env, churchId: string, except?: number) {
    // the free plan allows 50 outgoing requests for one update: 15 messages leave enough for the rest
    const { results } = await env.DB.prepare("SELECT t.user_id FROM telegram_users t JOIN members m ON m.id = t.member_id WHERE m.church_id = ? AND m.revoked = 0 AND m.role != 'viewer' AND t.user_id != ? ORDER BY m.last_seen DESC LIMIT 15")
        .bind(churchId, String(except ?? ""))
        .all<{ user_id: string }>()
    return results.map((r) => Number(r.user_id))
}

// CHURCH DATA (through the same tools AI agents use)

export async function tool(env: Env, member: MemberInfo, name: string, args: Record<string, unknown>) {
    const stub = env.ROOM.get(env.ROOM.idFromName(member.churchId))
    const result = await stub.agentTool(member, name, args)
    if (result.isError) throw new Error(result.text)
    return result.text
}

/** playlists that are not archived, the last changed first */
export async function playlistsOf(env: Env, member: MemberInfo, count = 100): Promise<Playlist[]> {
    const list = JSON.parse(await tool(env, member, "list_playlists", { limit: 200 })) as (Playlist & { archived?: boolean })[]
    return list
        .filter((p) => !p.archived)
        .slice(0, count)
        .map((p) => ({ id: p.id, name: p.name, folder: p.folder }))
}

/** the playlists a person who is not an administrator may add to */
export async function allowedPlaylists(env: Env, member: MemberInfo): Promise<Playlist[]> {
    const { results } = await env.DB.prepare("SELECT kind, target FROM telegram_grants WHERE member_id = ?").bind(member.memberId).all<{ kind: string; target: string }>()
    if (!results.length) return []
    const ids = new Set(results.filter((g) => g.kind === "playlist").map((g) => g.target))
    const folders = results.filter((g) => g.kind === "folder").map((g) => g.target)
    return (await playlistsOf(env, member, 200)).filter((p) => ids.has(p.id) || folders.some((f) => p.folder === f || p.folder?.startsWith(f + FOLDER_SEPARATOR)))
}

/** between folder names in the paths list_playlists gives */
export const FOLDER_SEPARATOR = " / "

// BUTTONS

/** The buttons for "where to put it". `prefix` starts their callback data: `<prefix>:p<index>` is a playlist,
 *  `m<page>` the full list, `lib` the library. */
export function targetButtons(prefix: string, pending: Pending, playlists: Playlist[], options: { admin: boolean; page?: number }): Button[][] {
    const all = pending.kind === "album" ? "Все " : ""
    const song = pending.kind === "song"
    const newPlaylist = pending.kind === "import" && pending.format === "proplaylist"

    const library: Button[] = [{ text: song ? "Создать песню" : newPlaylist ? "Импортировать" : pending.kind === "import" ? "Только в библиотеку" : all ? "Все только в медиатеку облака" : "Только в медиатеку облака", callback_data: `${prefix}:lib` }]
    const rows: Button[][] = []
    if (!newPlaylist) {
        const start = (options.page || 0) * PAGE
        playlists.slice(start, start + PAGE).forEach((p, i) => rows.push([{ text: song ? `Создать и добавить в «${short(p.name)}»` : `${all ? "Все в" : "В"} плейлист «${short(p.name)}»`, callback_data: `${prefix}:p${start + i}` }]))
        if (options.admin && options.page === undefined && playlists.length) rows.push([{ text: "Другой плейлист…", callback_data: `${prefix}:m0` }])
        if (options.page !== undefined) rows.push(...pageButtons(playlists.length, options.page, `${prefix}:m`))
    }
    if (!options.admin) return rows
    return song ? [library, ...rows] : [...rows, library]
}

export function pageButtons(total: number, page: number, data: string): Button[][] {
    const row: Button[] = []
    if (page > 0) row.push({ text: "← Назад", callback_data: `${data}${page - 1}` })
    if ((page + 1) * PAGE < total) row.push({ text: "Дальше →", callback_data: `${data}${page + 1}` })
    return row.length ? [row] : []
}

// CARDS: messages with buttons whose list is kept in D1

export async function saveCard(env: Env, chat: number, messageId: number, ref: string, list: unknown[]) {
    await env.DB.prepare("INSERT INTO telegram_cards (chat_id, message_id, ref, list, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(chat_id, message_id) DO UPDATE SET ref = excluded.ref, list = excluded.list").bind(String(chat), messageId, ref, JSON.stringify(list), Date.now()).run()
}

export async function cardList<T>(env: Env, chat: number, messageId: number, ref: string): Promise<T[]> {
    const row = await env.DB.prepare("SELECT list FROM telegram_cards WHERE chat_id = ? AND message_id = ? AND ref = ?").bind(String(chat), messageId, ref).first<{ list: string }>()
    return row ? JSON.parse(row.list) : []
}

/** sends a message with buttons to a chat; an older message there about the same thing goes away */
export async function sendCard(env: Env, chat: number, ref: string, text: string, buttons: Button[][], list: unknown[] = []) {
    const old = await env.DB.prepare("DELETE FROM telegram_cards WHERE chat_id = ? AND ref = ? RETURNING message_id").bind(String(chat), ref).all<{ message_id: number }>()
    for (const row of old.results) await tg(env, "deleteMessage", { chat_id: chat, message_id: row.message_id })
    const sent = await send(env, chat, text, buttons)
    if (sent?.ok) await saveCard(env, chat, sent.result.message_id, ref, list)
}

/** the matter is settled: every message about it, except the one where it was decided, says so and loses its buttons */
export async function closeCards(env: Env, ref: string, text: string, chat: number, messageId: number) {
    const { results } = await env.DB.prepare("DELETE FROM telegram_cards WHERE ref = ? RETURNING chat_id, message_id").bind(ref).all<{ chat_id: string; message_id: number }>()
    await Promise.all(results.filter((r) => r.chat_id !== String(chat) || r.message_id !== messageId).map((r) => edit(env, Number(r.chat_id), r.message_id, text)))
}

// TELEGRAM API

export function apiBase(env: Env) {
    return (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/+$/, "")
}

export async function tg(env: Env, method: string, body: Record<string, unknown>) {
    const res = await fetch(`${apiBase(env)}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => null)) as { ok: boolean; result?: any; description?: string } | null
    if (!data?.ok) console.error("telegram", method, res.status, data?.description)
    return data
}

export function send(env: Env, chat: number, text: string, buttons?: Button[][]) {
    return tg(env, "sendMessage", { chat_id: chat, text, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) })
}

export function edit(env: Env, chat: number, messageId: number, text: string, buttons?: Button[][]) {
    return tg(env, "editMessageText", { chat_id: chat, message_id: messageId, text, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) })
}

// HELPERS

export function shortId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("")
}

export function mb(size: number) {
    return (Math.round(size / 1e5) / 10).toLocaleString("ru-RU")
}

/** "3 файла", "10 файлов" */
export function count(n: number, one: string, few: string, many: string) {
    const mod10 = n % 10
    const mod100 = n % 100
    const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
    return `${n} ${word}`
}

export function short(name: string) {
    return name.length > 28 ? name.slice(0, 27) + "…" : name
}

export function albumKinds(files: MediaFile[]) {
    const by = { image: 0, video: 0, audio: 0 }
    files.forEach((f) => by[mediaType(f.name) || "image"]++)
    return [by.image && count(by.image, "картинка", "картинки", "картинок"), by.video && `видео: ${by.video}`, by.audio && `аудио: ${by.audio}`].filter(Boolean).join(", ")
}

export function mediaKind(name: string) {
    return { image: "Картинка", video: "Видео", audio: "Аудио" }[mediaType(name) || "image"]
}
