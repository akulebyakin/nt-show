// Telegram bot: people send pictures, videos, audio and song lyrics to the bot, it asks with buttons where
// they go (media library, a playlist, a new song) and puts them into the church's NT Cloud.
// .pro, .proPlaylist, PowerPoint and PDF go to the inbox (inbox.ts): NT Show on a computer imports them
// with its own converters, and the bot tells the person when it is done.
//
// - POST /telegram is the webhook (Telegram sends the X-Telegram-Bot-Api-Secret-Token header we gave it)
// - POST /api/telegram/setup (x-admin-secret) points the bot at this server and sets its commands
// - who may do what (administrators, people with the suggestion box, asking for access) is in telegramAccess.ts,
//   the suggestion box in telegramBox.ts, what they share in telegramShared.ts
// - a Telegram user joins a church with an invite code and becomes a member of it, like a device or an AI agent
// - the bot's own state (links, files waiting for an answer) is in D1; the church's Durable Object is only
//   used for what the person asked for: reading playlists and making the change they chose

import type { Env } from "./index"
import { json, type MemberInfo } from "./room"
import { cloudPath, mediaType, safeFileName } from "./agent"
import { addToInbox, type InboxFormat } from "./inbox"
import { greetStranger, helpText, link, linkedMember, onAskPress, onPeoplePress, onRequestPress, requestByLink, sendInviteLink, setCommands, showPeople, unlink } from "./telegramAccess"
import { onBoxPress, showBox, suggest } from "./telegramBox"
import { albumKinds, allowedPlaylists, apiBase, count, edit, FORMAT_NAMES, isAdmin, mb, mediaKind, playlistsOf, send, shortId, targetButtons, tg, tool, type Button, type MediaFile, type Pending, type Playlist, type Press, type TgCallback, type TgFile, type TgMessage, type TgUser } from "./telegramShared"
import { DAY, normalizeCode } from "./util"

// Telegram's Bot API lets a bot download files up to 20 MB
const MAX_FILE = 20 * 1000 * 1000
const MAX_LYRICS = 20000
const PENDING_TTL = DAY
/** files of an album arrive as separate messages within a second or so: the bot waits this long after the last one */
const ALBUM_WAIT = 2000
/** files that NT Show on a computer imports, by extension */
const PRESENTATION: Record<string, InboxFormat> = { pro: "pro", proplaylist: "proplaylist", pptx: "powerpoint", pdf: "pdf" }

interface Update {
    update_id: number
    message?: TgMessage
    callback_query?: TgCallback
}

// ENTRY POINTS

export async function handleTelegram(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return json({ error: "Telegram bot is not set up" }, 404)
    if (request.headers.get("x-telegram-bot-api-secret-token") !== env.TELEGRAM_WEBHOOK_SECRET) return json({ error: "Unauthorized" }, 401)

    const update = (await request.json().catch(() => null)) as Update | null
    if (!update) return json({ ok: true })

    // always answer 200: Telegram sends an update again and again while it gets errors
    try {
        if (update.message) await onMessage(env, update.message, ctx)
        else if (update.callback_query) await onCallback(env, update.callback_query)
    } catch (err) {
        console.error("telegram", err)
        const chat = update.message?.chat.id ?? update.callback_query?.message?.chat.id
        if (chat) await send(env, chat, "Что-то пошло не так. Попробуйте ещё раз чуть позже.").catch(() => null)
    }
    return json({ ok: true })
}

export async function setupTelegram(request: Request, env: Env): Promise<Response> {
    if (!env.ADMIN_SECRET || request.headers.get("x-admin-secret") !== env.ADMIN_SECRET) return json({ error: "Unauthorized" }, 401)
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) return json({ error: "Set the TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET secrets first" }, 400)

    const url = new URL("/telegram", request.url).toString()
    const webhook = await tg(env, "setWebhook", { url, secret_token: env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ["message", "callback_query"], drop_pending_updates: true })
    const commands = await tg(env, "setMyCommands", {
        commands: [
            { command: "start", description: "Подключить к церкви" },
            { command: "help", description: "Что умеет бот" },
            { command: "stop", description: "Отключить бота от церкви" }
        ]
    })
    const me = await tg(env, "getMe", {})
    return json({ ok: true, url, bot: me?.result?.username, webhook, commands })
}

// MESSAGES

async function onMessage(env: Env, message: TgMessage, ctx: ExecutionContext) {
    // only private chats: in a group everyone would act with one person's rights
    if (message.chat.type !== "private" || !message.from) return
    const chat = message.chat.id
    const user = message.from
    const text = (message.text || "").trim()
    const command = text.match(/^\/(\w+)(?:@\w+)?\s*(.*)$/s)

    const member = await linkedMember(env, user.id)

    const startLink = command?.[1] === "start" ? command[2].trim().match(/^r_([a-f0-9]{16})$/) : null
    if (startLink) return member ? send(env, chat, `Вы уже подключены к церкви «${member.churchName}».\n\n${helpText(member)}`) : requestByLink(env, chat, user, startLink[1])
    if (command?.[1] === "start" && command[2]) return link(env, chat, user, command[2])
    if (!member) {
        if (normalizeCode(text)) return link(env, chat, user, text)
        return greetStranger(env, chat)
    }

    if (command) {
        const name = command[1].toLowerCase()
        if (name === "stop") return unlink(env, chat, user.id, member)
        if (isAdmin(member)) {
            if (name === "box") return showBox(env, chat, member)
            if (name === "people") return showPeople(env, chat, member)
            if (name === "invite") return sendInviteLink(env, chat, member)
        }
        await setCommands(env, chat, member)
        return send(env, chat, (name === "start" ? `Бот подключён к церкви «${member.churchName}».\n\n` : "") + helpText(member))
    }

    const file = fileOf(message)
    if (file) return onFile(env, chat, user, member, file, message, ctx)
    if (text) return onText(env, chat, user, member, text, message.message_id)
    return send(env, chat, helpText(member))
}

function fileOf(message: TgMessage): (TgFile & { compressed?: boolean; unsupported?: boolean }) | null {
    const stamp = new Date(message.date * 1000).toISOString().slice(0, 16).replace("T", " ").replace(":", "-")
    if (message.document) return message.document
    if (message.photo?.length) {
        const biggest = message.photo.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a))
        return { ...biggest, file_name: `Фото ${stamp}.jpg`, compressed: true }
    }
    if (message.video) return { ...message.video, file_name: message.video.file_name || `Видео ${stamp}.mp4`, compressed: !message.video.file_name }
    if (message.animation) return { ...message.animation, file_name: message.animation.file_name || `Анимация ${stamp}.mp4` }
    if (message.audio) {
        const title = [message.audio.performer, message.audio.title].filter(Boolean).join(" — ")
        return { ...message.audio, file_name: message.audio.file_name || `${title || "Аудио " + stamp}.mp3` }
    }
    if (message.voice || message.video_note) return { file_id: "", unsupported: true }
    return null
}

async function onFile(env: Env, chat: number, user: TgUser, member: MemberInfo, file: TgFile & { compressed?: boolean; unsupported?: boolean }, message: TgMessage, ctx: ExecutionContext) {
    if (file.unsupported) return send(env, chat, "Голосовые и видеосообщения я не принимаю. Пришлите обычный файл.")

    const name = safeFileName(file.file_name || "")
    const ext = name.split(".").pop()?.toLowerCase() || ""
    const size = file.file_size || 0

    if (size > MAX_FILE) return send(env, chat, `Файл ${mb(size)} МБ, а Telegram даёт боту скачивать только до 20 МБ. Добавьте его в NT Show на компьютере.`)

    const format = PRESENTATION[ext]
    if (format) return onPresentation(env, chat, user, member, file, name, format, message)
    if (ext === "ppt") return send(env, chat, `«${name}» — старый формат PowerPoint. Откройте его в PowerPoint или Keynote, сохраните как .pptx и пришлите ещё раз.`)
    if (ext === "key" || ext === "odp") return send(env, chat, `«${name}»: такие презентации NT Show не импортирует. Сохраните её как .pptx или PDF и пришлите ещё раз.`)

    if (ext === "txt" || file.mime_type === "text/plain") {
        const data = await download(env, file.file_id)
        const text = new TextDecoder().decode(data).trim()
        return onText(env, chat, user, member, (message.caption ? message.caption.trim() + "\n\n" : "") + text, message.message_id, message.caption ? "" : name.replace(/\.txt$/i, ""))
    }

    if (!mediaType(name)) return send(env, chat, `«${name}» — не похоже на картинку, видео, аудио или текст песни. Я такое пока не умею.`)

    const media: MediaFile = { fileId: file.file_id, name, size, ...(file.compressed ? { compressed: true } : {}), ...(message.caption ? { note: noteOf(message) } : {}), messageId: message.message_id }
    if (message.media_group_id) return collectAlbum(env, chat, user, member, media, message.message_id, ctx)
    return askMedia(env, chat, user, member, media, await targets(env, member))
}

async function askMedia(env: Env, chat: number, user: TgUser, member: MemberInfo, file: MediaFile, playlists: Playlist[]) {
    const { name, size } = file
    const pending: Pending = { kind: "media", fileId: file.fileId, name, playlists, ...origin([file]) }

    const lines = [`${mediaKind(name)} «${name}»${size ? ` (${mb(size)} МБ)` : ""}. Куда добавить?`]
    if (file.compressed) lines.push("", COMPRESSED_ONE)
    return ask(env, chat, user, member, pending, lines.join("\n"), file.compressed ? COMPRESSED_ONE : "")
}

const COMPRESSED_ONE = "Telegram сжал этот файл. Для экрана лучше отправить его как файл (скрепка → Файл)."
const COMPRESSED_MANY = "Telegram сжал фото и видео. Для экрана лучше отправлять их как файлы (скрепка → Файл)."

/** asks where to put it. A person who has nothing to choose from (only the suggestion box) is not asked. */
async function ask(env: Env, chat: number, user: TgUser, member: MemberInfo, pending: Pending, text: string, hint = "") {
    // lyrics are always confirmed: a message to the bot can be just a message
    if (!isAdmin(member) && !pending.playlists.length && pending.kind !== "song") {
        const done = await suggest(env, chat, user, member, pending)
        return send(env, chat, done + (hint ? "\n\n" + hint : ""))
    }
    const id = await savePending(env, user.id, pending)
    return send(env, chat, text, askButtons(id, pending, member))
}

function askButtons(id: string, pending: Pending, member: MemberInfo, page?: number): Button[][] {
    const buttons = targetButtons(id, pending, pending.playlists, { admin: isAdmin(member), page })
    if (pending.kind === "album") buttons.push([{ text: "Выбрать для каждого отдельно", callback_data: `${id}:each` }])
    buttons.push([{ text: pending.kind === "album" ? "Все в предложку" : "В предложку", callback_data: `${id}:box` }])
    buttons.push([{ text: "Отмена", callback_data: `${id}:no` }])
    return buttons
}

/** the playlists to offer: administrators get the newest ones (and a button for the rest), others what they were given */
async function targets(env: Env, member: MemberInfo, count = 3) {
    return isAdmin(member) ? playlistsOf(env, member, count) : (await allowedPlaylists(env, member)).slice(0, 8)
}

function noteOf(message: TgMessage) {
    return (message.caption || "").trim().slice(0, 500)
}

function origin(files: MediaFile[]) {
    const note = [...new Set(files.map((f) => f.note).filter(Boolean))].join("\n").slice(0, 1000)
    return { messages: files.flatMap((f) => (f.messageId ? [f.messageId] : [])), ...(note ? { note } : {}) }
}

// ALBUMS: several files sent together get one question

// Telegram sends each file of an album as its own message (an album holds up to 10 files, more files come as
// several albums). Each file is written down, and the bot waits a moment after it: the message that is still
// the last one when the wait ends asks one question for all the files written down so far.
async function collectAlbum(env: Env, chat: number, user: TgUser, member: MemberInfo, file: MediaFile, messageId: number, ctx: ExecutionContext) {
    const now = Date.now()
    const userId = String(user.id)
    const [, added] = await env.DB.batch([env.DB.prepare("DELETE FROM telegram_album WHERE created_at < ?").bind(now - PENDING_TTL), env.DB.prepare("INSERT INTO telegram_album (user_id, message_id, data, created_at) VALUES (?, ?, ?, ?) RETURNING id").bind(userId, messageId, JSON.stringify(file), now)])
    const ownId = (added.results[0] as { id: number }).id

    // answer Telegram at once and ask after the wait, so it does not hold back the next files
    ctx.waitUntil(
        (async () => {
            await new Promise((resolve) => setTimeout(resolve, ALBUM_WAIT))
            const last = await env.DB.prepare("SELECT MAX(id) AS id FROM telegram_album WHERE user_id = ?").bind(userId).first<{ id: number | null }>()
            if (last?.id !== ownId) return
            // taking the rows deletes them, so a file that comes later starts a new question
            const taken = await env.DB.prepare("DELETE FROM telegram_album WHERE user_id = ? RETURNING message_id, data").bind(userId).all<{ message_id: number; data: string }>()
            const files = taken.results.sort((a, b) => a.message_id - b.message_id).map((r) => JSON.parse(r.data) as MediaFile)
            if (!files.length) return
            const playlists = await targets(env, member)
            if (files.length === 1) return askMedia(env, chat, user, member, files[0], playlists)
            await askAlbum(env, chat, user, member, files, playlists)
        })().catch(async (err) => {
            console.error("telegram album", err)
            await send(env, chat, "Что-то пошло не так. Попробуйте ещё раз чуть позже.").catch(() => null)
        })
    )
}

async function askAlbum(env: Env, chat: number, user: TgUser, member: MemberInfo, files: MediaFile[], playlists: Playlist[]) {
    const size = files.reduce((sum, f) => sum + f.size, 0)
    const compressed = files.some((f) => f.compressed)
    const lines = [`${count(files.length, "файл", "файла", "файлов")}: ${albumKinds(files)}${size ? ` (${mb(size)} МБ)` : ""}.`, "", "Куда их добавить?"]
    if (compressed) lines.push("", COMPRESSED_MANY)
    return ask(env, chat, user, member, { kind: "album", files, playlists, chat, ...origin(files) }, lines.join("\n"), compressed ? COMPRESSED_MANY : "")
}

async function onPresentation(env: Env, chat: number, user: TgUser, member: MemberInfo, file: TgFile, name: string, format: InboxFormat, message: TgMessage) {
    const size = file.file_size || 0
    // a .proPlaylist becomes a playlist of its own
    const playlists = format === "proplaylist" ? [] : await targets(env, member)
    const note = noteOf(message)
    const pending: Pending = { kind: "import", fileId: file.file_id, name, format, size, playlists, chat, messages: [message.message_id], ...(note ? { note } : {}) }

    const lines = [`${FORMAT_NAMES[format]} «${name}»${size ? ` (${mb(size)} МБ)` : ""}.`, format === "proplaylist" ? "Импортировать как новый плейлист?" : "Куда добавить?"]
    if (format === "pdf") lines.push("", "Каждая страница станет слайдом-картинкой.")
    return ask(env, chat, user, member, pending, lines.join("\n"))
}

async function onText(env: Env, chat: number, user: TgUser, member: MemberInfo, text: string, messageId: number, fileName = "") {
    const lines = text.replace(/\r\n?/g, "\n").split("\n")
    if (lines.filter((l) => l.trim()).length < 2) return send(env, chat, helpText(member))
    if (text.length > MAX_LYRICS) return send(env, chat, "Слишком длинный текст для одной песни.")

    // the first line is the name when it is not a part header like [Куплет 1]
    let name = fileName
    let lyrics = text
    const first = lines.findIndex((l) => l.trim())
    if (!name && !isHeader(lines[first])) {
        name = lines[first].trim().replace(/^[«"]|[»"]$/g, "")
        lyrics = lines
            .slice(first + 1)
            .join("\n")
            .trim()
    }
    if (!name) name = lines.find((l) => l.trim() && !isHeader(l))?.trim() || "Новая песня"
    name = name.slice(0, 120)

    const [playlists, existing] = await Promise.all([targets(env, member, 2), sameNameSongs(env, member, name)])
    const pending: Pending = { kind: "song", name, lyrics, playlists, messages: [messageId] }

    const preview = lyrics
        .split("\n")
        .filter((l) => l.trim())
        .slice(0, 4)
        .join("\n")
    const message = [`Песня «${name}»:`, preview + (lyrics.split("\n").filter((l) => l.trim()).length > 4 ? "\n…" : "")]
    if (existing) message.push("", `В библиотеке уже есть песня «${existing}». Новая будет отдельной песней.`)
    message.push("", isAdmin(member) || playlists.length ? "Создать?" : "Отправить в предложку?")
    return ask(env, chat, user, member, pending, message.join("\n"))
}

function isHeader(line = "") {
    const text = line.trim()
    return /^\[.+\]$/.test(text) || /^(куплет|припев|бридж|мост|запев|предприпев|кода|окончание|verse|chorus|bridge|pre-?chorus|intro|outro|tag|ending)\b.{0,12}:?$/i.test(text)
}

// BUTTONS

async function onCallback(env: Env, callback: TgCallback) {
    const answer = (text?: string) => tg(env, "answerCallbackQuery", { callback_query_id: callback.id, text })
    const parts = String(callback.data || "").split(":")
    const chat = callback.message?.chat.id
    const messageId = callback.message?.message_id
    if (parts.length < 2 || !parts[1] || !chat || !messageId || callback.message?.chat.type !== "private") return answer()

    const press: Press = { chat, messageId, text: callback.message.text || "", answer }
    const member = await linkedMember(env, callback.from.id)

    if (parts[0] === "r" && parts[1] === "ask") {
        if (!member) return onAskPress(env, press, callback.from)
        await answer("Вы уже подключены")
        return
    }
    // s: suggestion box, r: access requests, u: people. Only administrators, also when the button is an old one
    if (["s", "r", "u"].includes(parts[0])) {
        if (!member || !isAdmin(member)) {
            await answer("Это может только администратор")
            return edit(env, chat, messageId, "Это может только администратор.")
        }
        if (parts[0] === "s") return onBoxPress(env, press, callback.from, member, parts[1], parts[2] || "", place)
        if (parts[0] === "r") return onRequestPress(env, press, member, parts[1], parts[2] || "")
        return onPeoplePress(env, press, member, parts[1], parts[2] || "")
    }

    const [id, choice] = parts
    // the full list of playlists: the question stays open
    if (/^m\d+$/.test(choice) && member && isAdmin(member)) return browse(env, press, callback.from, member, id, Number(choice.slice(1)))

    const row = await env.DB.prepare("DELETE FROM telegram_pending WHERE id = ? AND user_id = ? RETURNING data, created_at").bind(id, String(callback.from.id)).first<{ data: string; created_at: number }>()
    if (!row || row.created_at < Date.now() - PENDING_TTL) {
        await answer("Это уже неактуально")
        return edit(env, chat, messageId, "Этот запрос устарел. Пришлите файл ещё раз.")
    }
    if (choice === "no") {
        await answer()
        return edit(env, chat, messageId, "Отменено.")
    }
    if (!member) {
        await answer()
        return edit(env, chat, messageId, "Бот больше не подключён к церкви. Напишите /start.")
    }

    const pending = JSON.parse(row.data) as Pending

    if (choice === "box") {
        await answer()
        return edit(env, chat, messageId, await suggest(env, chat, callback.from, member, pending))
    }
    if (pending.kind === "album" && choice === "each") {
        await answer()
        await edit(env, chat, messageId, "Спрашиваю про каждый файл отдельно.")
        // the ones on the full list are too many for buttons under every file
        const playlists = await targets(env, member)
        for (const file of pending.files) await askMedia(env, chat, callback.from, member, file, playlists)
        return
    }

    const playlist = choice.startsWith("p") ? pending.playlists[Number(choice.slice(1))] : undefined
    if (!playlist && choice !== "lib") {
        await answer()
        return edit(env, chat, messageId, "Этот запрос устарел. Пришлите файл ещё раз.")
    }
    // rights are checked again: they may have changed since the question
    if (!isAdmin(member) && (!playlist || !(await allowedPlaylists(env, member)).some((p) => p.id === playlist.id))) {
        await answer()
        return edit(env, chat, messageId, "Туда вам добавлять нельзя. Пришлите файл ещё раз, и он попадёт в предложку.")
    }

    await answer("Добавляю…")
    await edit(env, chat, messageId, "Добавляю…")

    try {
        // the choice was allowed above; the tools themselves refuse viewers
        const actor: MemberInfo = isAdmin(member) ? member : { ...member, role: "editor" }
        return edit(env, chat, messageId, await place(env, actor, pending, chat, messageId, playlist))
    } catch (err) {
        return edit(env, chat, messageId, "Не получилось: " + (err instanceof Error ? err.message : String(err)))
    }
}

/** "Другой плейлист…": all playlists, page by page, in the same message */
async function browse(env: Env, press: Press, user: TgUser, member: MemberInfo, id: string, page: number) {
    await press.answer()
    const row = await env.DB.prepare("SELECT data FROM telegram_pending WHERE id = ? AND user_id = ? AND created_at > ?")
        .bind(id, String(user.id), Date.now() - PENDING_TTL)
        .first<{ data: string }>()
    if (!row) return edit(env, press.chat, press.messageId, "Этот запрос устарел. Пришлите файл ещё раз.")
    const pending = { ...(JSON.parse(row.data) as Pending), playlists: await playlistsOf(env, member) }
    await env.DB.prepare("UPDATE telegram_pending SET data = ? WHERE id = ?").bind(JSON.stringify(pending), id).run()
    return edit(env, press.chat, press.messageId, press.text || "Куда добавить?", askButtons(id, pending, member, page))
}

/** puts it where the person (or the administrator, for a suggestion) chose; returns the text about it */
async function place(env: Env, member: MemberInfo, pending: Pending, chat: number, messageId: number, playlist?: Playlist) {
    if (pending.kind === "album") return importAlbum(env, member, pending, chat, messageId, playlist)
    if (pending.kind === "media") return importMedia(env, member, pending, playlist)
    if (pending.kind === "song") return importSong(env, member, pending, playlist)
    return queueImport(env, member, { ...pending, chat }, messageId, playlist)
}

async function importMedia(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "media" }>, playlist?: Playlist) {
    const { sha, existed } = await storeFile(env, member, pending.fileId, pending.name)
    const path = cloudPath(sha, pending.name)
    const lines = [existed ? `«${pending.name}» уже был в облаке.` : `«${pending.name}» загружен в облако.`]
    if (playlist) {
        await tool(env, member, "add_to_playlist", { playlist: playlist.id, items: [{ type: "media", media: path }] })
        lines.push(`Добавлен в конец плейлиста «${playlist.name}».`)
    } else {
        lines.push("Он в медиатеке облака: его видно AI-агенту, а в плейлист его можно добавить позже.")
    }
    return lines.join("\n")
}

async function importAlbum(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "album" }>, chat: number, messageId: number, playlist?: Playlist) {
    const stored: string[] = []
    const failed: string[] = []
    let existed = 0
    for (const [i, file] of pending.files.entries()) {
        if (i) await edit(env, chat, messageId, `Загружаю ${i + 1} из ${pending.files.length}…`)
        try {
            const result = await storeFile(env, member, file.fileId, file.name)
            stored.push(cloudPath(result.sha, file.name))
            if (result.existed) existed++
        } catch (err) {
            failed.push(`«${file.name}»: ${err instanceof Error ? err.message : String(err)}`)
        }
    }

    if (!stored.length) throw new Error(failed.join("\n"))

    const lines: string[] = []
    if (stored.length) lines.push(`В облако загружено: ${count(stored.length, "файл", "файла", "файлов")}${existed ? ` (уже были там: ${existed})` : ""}.`)
    if (stored.length && playlist) {
        await tool(env, member, "add_to_playlist", { playlist: playlist.id, items: stored.map((media) => ({ type: "media", media })) })
        lines.push(`Добавлены в конец плейлиста «${playlist.name}» в том же порядке.`)
    } else if (stored.length) {
        lines.push("Они в медиатеке облака: их видно AI-агенту, а в плейлист их можно добавить позже.")
    }
    if (failed.length) lines.push("", "Не получилось:", ...failed)
    return lines.join("\n").trim()
}

async function queueImport(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "import" }>, messageId: number, playlist?: Playlist) {
    const { sha, size } = await storeFile(env, member, pending.fileId, pending.name)

    const online = await addToInbox(env, member, { sha, name: pending.name, format: pending.format, size, playlist, chatId: pending.chat, messageId })
    const lines = [`«${pending.name}» загружен в облако.`]
    if (playlist) lines.push(`NT Show на компьютере импортирует его и добавит в конец плейлиста «${playlist.name}».`)
    else lines.push(pending.format === "proplaylist" ? "NT Show на компьютере импортирует его как новый плейлист." : "NT Show на компьютере импортирует его в библиотеку.")
    lines.push(online ? "Напишу, когда будет готово." : "Сейчас ни один компьютер с NT Show не подключён к облаку: импорт начнётся, когда NT Show откроют. Я напишу, когда будет готово.")
    return lines.join("\n")
}

// the file streams through the church's Durable Object into R2: hashing it in the Worker would take more CPU
// than it gets on the free plan (10 ms, a 20 MB video needs about 20 ms)
async function storeFile(env: Env, member: MemberInfo, fileId: string, name: string) {
    const res = await fileResponse(env, fileId)
    const stub = env.ROOM.get(env.ROOM.idFromName(member.churchId))
    return stub.putMedia(member, res.body!, name, contentType(name), MAX_FILE).catch((err) => {
        throw String(err).includes("MediaTooBig") ? new Error("файл больше 20 МБ") : err
    })
}

async function importSong(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "song" }>, playlist?: Playlist) {
    const song = JSON.parse(await tool(env, member, "create_song", { name: pending.name, lyrics: pending.lyrics })) as { id: string; groups?: string[] }
    const lines = [`Песня «${pending.name}» создана${song.groups?.length ? ": " + song.groups.join(", ") : ""}.`]
    if (playlist) {
        await tool(env, member, "add_to_playlist", { playlist: playlist.id, items: [{ type: "song", song: song.id }] })
        lines.push(`Добавлена в конец плейлиста «${playlist.name}».`)
    }
    return lines.join("\n")
}

// CHURCH DATA

async function sameNameSongs(env: Env, member: MemberInfo, name: string) {
    const found = JSON.parse(await tool(env, member, "search_songs", { query: name, limit: 5 })) as { name: string }[]
    const wanted = name.toLowerCase().replace(/ё/g, "е").trim()
    return found.find((s) => String(s.name).toLowerCase().replace(/ё/g, "е").trim() === wanted)?.name || ""
}

// PENDING ANSWERS

async function savePending(env: Env, userId: number, pending: Pending) {
    const id = shortId()
    const now = Date.now()
    await env.DB.batch([env.DB.prepare("DELETE FROM telegram_pending WHERE created_at < ?").bind(now - PENDING_TTL), env.DB.prepare("INSERT INTO telegram_pending (id, user_id, data, created_at) VALUES (?, ?, ?, ?)").bind(id, String(userId), JSON.stringify(pending), now)])
    return id
}

// TELEGRAM API

async function download(env: Env, fileId: string) {
    const data = await (await fileResponse(env, fileId)).arrayBuffer()
    if (data.byteLength > MAX_FILE) throw new Error("файл больше 20 МБ")
    return data
}

async function fileResponse(env: Env, fileId: string) {
    const info = await tg(env, "getFile", { file_id: fileId })
    const path = info?.result?.file_path
    if (!path) throw new Error(info?.description?.includes("too big") ? "файл больше 20 МБ" : "Telegram не отдал файл")
    const res = await fetch(`${apiBase(env)}/file/bot${env.TELEGRAM_BOT_TOKEN}/${path}`)
    if (!res.ok || !res.body) throw new Error(`Telegram не отдал файл (${res.status})`)
    return res
}

// HELPERS

const TYPES: Record<string, string> = { pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg" }

function contentType(name: string) {
    return TYPES[name.split(".").pop()?.toLowerCase() || ""] || "application/octet-stream"
}
