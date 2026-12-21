// Telegram bot: people send pictures, videos, audio and song lyrics to the bot, it asks with buttons where
// they go (media library, a playlist, a new song) and puts them into the church's NT Cloud.
// .pro, .proPlaylist, PowerPoint and PDF go to the inbox (inbox.ts): NT Show on a computer imports them
// with its own converters, and the bot tells the person when it is done.
//
// - POST /telegram is the webhook (Telegram sends the X-Telegram-Bot-Api-Secret-Token header we gave it)
// - POST /api/telegram/setup (x-admin-secret) points the bot at this server and sets its commands
// - a Telegram user joins a church with an invite code and becomes a member of it, like a device or an AI agent
// - the bot's own state (links, files waiting for an answer) is in D1; the church's Durable Object is only
//   used for what the person asked for: reading playlists and making the change they chose

import type { Env } from "./index"
import { json, type MemberInfo } from "./room"
import { cloudPath, mediaType, safeFileName } from "./agent"
import { addToInbox, type InboxFormat } from "./inbox"
import { codeFailed, codeTryAllowed, DAY, normalizeCode, randomToken, sha256 } from "./util"

// Telegram's Bot API lets a bot download files up to 20 MB
const MAX_FILE = 20 * 1000 * 1000
const MAX_LYRICS = 20000
const PENDING_TTL = DAY
/** files of an album arrive as separate messages within a second or so: the bot waits this long after the last one */
const ALBUM_WAIT = 2000
/** files that NT Show on a computer imports, by extension */
const PRESENTATION: Record<string, InboxFormat> = { pro: "pro", proplaylist: "proplaylist", pptx: "powerpoint", pdf: "pdf" }
const FORMAT_NAMES: Record<InboxFormat, string> = { pro: "Презентация ProPresenter", proplaylist: "Плейлист ProPresenter", powerpoint: "Презентация PowerPoint", pdf: "PDF" }

interface TgUser {
    id: number
    first_name?: string
    last_name?: string
    username?: string
}

interface TgFile {
    file_id: string
    file_name?: string
    mime_type?: string
    file_size?: number
}

interface TgMessage {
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

interface TgCallback {
    id: string
    from: TgUser
    data?: string
    message?: TgMessage
}

interface Update {
    update_id: number
    message?: TgMessage
    callback_query?: TgCallback
}

interface Button {
    text: string
    callback_data: string
}

/** a picture, video or audio file that waits for the person's answer */
interface MediaFile {
    fileId: string
    name: string
    size: number
    compressed?: boolean
}

/** what waits for the person's answer */
type Pending = { kind: "media"; fileId: string; name: string; playlists: { id: string; name: string }[] } | { kind: "album"; files: MediaFile[]; playlists: { id: string; name: string }[]; chat: number } | { kind: "song"; name: string; lyrics: string; playlists: { id: string; name: string }[] } | { kind: "import"; fileId: string; name: string; format: InboxFormat; size: number; playlists: { id: string; name: string }[]; chat: number }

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

const HELP = `Пришлите мне картинку, видео, аудио, текст песни или презентацию (.pro, PowerPoint, PDF) — я спрошу, куда их положить, и добавлю в NT Cloud. Компьютеры с NT Show получат их при синхронизации.

• Картинки и видео лучше отправлять как файл (скрепка → Файл): так Telegram их не сжимает.
• Файлы до 20 МБ. Большие видео добавляйте в NT Show на компьютере.
• Несколько картинок или видео сразу: я спрошу один раз — все в один плейлист или каждый отдельно.
• Текст песни: первая строка — название, дальше куплеты. Части можно подписать: [Куплет 1], [Припев].
• .pro, .proPlaylist, PowerPoint (.pptx) и PDF импортирует NT Show на компьютере, подключённом к облаку. Я напишу, когда будет готово.

/stop — отключить бота от церкви.`

const NOT_LINKED = `Это бот NT Show. Чтобы присылать файлы, подключите его к своей церкви:

1. В NT Show откройте Настройки → NT Cloud → «Пригласить редактора».
2. Пришлите сюда полученный код, например ABCD-EFGH.`

async function onMessage(env: Env, message: TgMessage, ctx: ExecutionContext) {
    // only private chats: in a group everyone would act with one person's rights
    if (message.chat.type !== "private" || !message.from) return
    const chat = message.chat.id
    const user = message.from
    const text = (message.text || "").trim()
    const command = text.match(/^\/(\w+)(?:@\w+)?\s*(.*)$/s)

    const member = await linkedMember(env, user.id)

    if (command?.[1] === "start" && command[2]) return link(env, chat, user, command[2])
    if (!member) {
        if (normalizeCode(text)) return link(env, chat, user, text)
        return send(env, chat, NOT_LINKED)
    }

    if (command) {
        const name = command[1].toLowerCase()
        if (name === "stop") return unlink(env, chat, user, member)
        if (name === "start") return send(env, chat, `Бот подключён к церкви «${member.churchName}».\n\n${HELP}`)
        return send(env, chat, HELP)
    }
    if (member.role === "viewer") return send(env, chat, "Бот подключён с правами только на просмотр. Чтобы добавлять файлы, подключите его кодом «Пригласить редактора».")

    const file = fileOf(message)
    if (file) return onFile(env, chat, user, member, file, message, ctx)
    if (text) return onText(env, chat, user, member, text)
    return send(env, chat, HELP)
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
    if (format) return onPresentation(env, chat, user, member, file, name, format)
    if (ext === "ppt") return send(env, chat, `«${name}» — старый формат PowerPoint. Откройте его в PowerPoint или Keynote, сохраните как .pptx и пришлите ещё раз.`)
    if (ext === "key" || ext === "odp") return send(env, chat, `«${name}»: такие презентации NT Show не импортирует. Сохраните её как .pptx или PDF и пришлите ещё раз.`)

    if (ext === "txt" || file.mime_type === "text/plain") {
        const data = await download(env, file.file_id)
        const text = new TextDecoder().decode(data).trim()
        return onText(env, chat, user, member, (message.caption ? message.caption.trim() + "\n\n" : "") + text, message.caption ? "" : name.replace(/\.txt$/i, ""))
    }

    if (!mediaType(name)) return send(env, chat, `«${name}» — не похоже на картинку, видео, аудио или текст песни. Я такое пока не умею.`)

    const media: MediaFile = { fileId: file.file_id, name, size, ...(file.compressed ? { compressed: true } : {}) }
    if (message.media_group_id) return collectAlbum(env, chat, user, member, media, message.message_id, ctx)
    return askMedia(env, chat, user, media, await recentPlaylists(env, member, 3))
}

async function askMedia(env: Env, chat: number, user: TgUser, file: MediaFile, playlists: { id: string; name: string }[]) {
    const { name, size } = file
    const pending: Pending = { kind: "media", fileId: file.fileId, name, playlists }
    const id = await savePending(env, user.id, pending)

    const kind = { image: "Картинка", video: "Видео", audio: "Аудио" }[mediaType(name)!]
    const lines = [`${kind} «${name}»${size ? ` (${mb(size)} МБ)` : ""}. Куда добавить?`]
    if (file.compressed) lines.push("", "Telegram сжал этот файл. Для экрана лучше отправить его как файл (скрепка → Файл).")

    const buttons: Button[][] = playlists.map((p, i) => [{ text: `В плейлист «${short(p.name)}»`, callback_data: `${id}:p${i}` }])
    buttons.push([{ text: "Только в медиатеку облака", callback_data: `${id}:lib` }])
    buttons.push([{ text: "Отмена", callback_data: `${id}:no` }])
    return send(env, chat, lines.join("\n"), buttons)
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
            const playlists = await recentPlaylists(env, member, 3)
            if (files.length === 1) return askMedia(env, chat, user, files[0], playlists)
            await askAlbum(env, chat, user, files, playlists)
        })().catch(async (err) => {
            console.error("telegram album", err)
            await send(env, chat, "Что-то пошло не так. Попробуйте ещё раз чуть позже.").catch(() => null)
        })
    )
}

async function askAlbum(env: Env, chat: number, user: TgUser, files: MediaFile[], playlists: { id: string; name: string }[]) {
    const id = await savePending(env, user.id, { kind: "album", files, playlists, chat })

    const size = files.reduce((sum, f) => sum + f.size, 0)
    const lines = [`${count(files.length, "файл", "файла", "файлов")}: ${albumKinds(files)}${size ? ` (${mb(size)} МБ)` : ""}.`, "", "Куда их добавить?"]
    if (files.some((f) => f.compressed)) lines.push("", "Telegram сжал фото и видео. Для экрана лучше отправлять их как файлы (скрепка → Файл).")

    const buttons: Button[][] = playlists.map((p, i) => [{ text: `Все в плейлист «${short(p.name)}»`, callback_data: `${id}:p${i}` }])
    buttons.push([{ text: "Все только в медиатеку облака", callback_data: `${id}:lib` }])
    buttons.push([{ text: "Выбрать для каждого отдельно", callback_data: `${id}:each` }])
    buttons.push([{ text: "Отмена", callback_data: `${id}:no` }])
    return send(env, chat, lines.join("\n"), buttons)
}

function albumKinds(files: MediaFile[]) {
    const by = { image: 0, video: 0, audio: 0 }
    files.forEach((f) => by[mediaType(f.name) || "image"]++)
    return [by.image && count(by.image, "картинка", "картинки", "картинок"), by.video && `видео: ${by.video}`, by.audio && `аудио: ${by.audio}`].filter(Boolean).join(", ")
}

async function onPresentation(env: Env, chat: number, user: TgUser, member: MemberInfo, file: TgFile, name: string, format: InboxFormat) {
    const size = file.file_size || 0
    // a .proPlaylist becomes a playlist of its own
    const playlists = format === "proplaylist" ? [] : await recentPlaylists(env, member, 3)
    const pending: Pending = { kind: "import", fileId: file.file_id, name, format, size, playlists, chat }
    const id = await savePending(env, user.id, pending)

    const lines = [`${FORMAT_NAMES[format]} «${name}»${size ? ` (${mb(size)} МБ)` : ""}.`, format === "proplaylist" ? "Импортировать как новый плейлист?" : "Куда добавить?"]
    if (format === "pdf") lines.push("", "Каждая страница станет слайдом-картинкой.")

    const buttons: Button[][] = playlists.map((p, i) => [{ text: `В плейлист «${short(p.name)}»`, callback_data: `${id}:p${i}` }])
    buttons.push([{ text: format === "proplaylist" ? "Импортировать" : "Только в библиотеку", callback_data: `${id}:lib` }])
    buttons.push([{ text: "Отмена", callback_data: `${id}:no` }])
    return send(env, chat, lines.join("\n"), buttons)
}

async function onText(env: Env, chat: number, user: TgUser, member: MemberInfo, text: string, fileName = "") {
    const lines = text.replace(/\r\n?/g, "\n").split("\n")
    if (lines.filter((l) => l.trim()).length < 2) return send(env, chat, HELP)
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

    const [playlists, existing] = await Promise.all([recentPlaylists(env, member, 2), sameNameSongs(env, member, name)])
    const pending: Pending = { kind: "song", name, lyrics, playlists }
    const id = await savePending(env, user.id, pending)

    const preview = lyrics
        .split("\n")
        .filter((l) => l.trim())
        .slice(0, 4)
        .join("\n")
    const message = [`Песня «${name}»:`, preview + (lyrics.split("\n").filter((l) => l.trim()).length > 4 ? "\n…" : "")]
    if (existing) message.push("", `В библиотеке уже есть песня «${existing}». Новая будет отдельной песней.`)
    message.push("", "Создать?")

    const buttons: Button[][] = [[{ text: "Создать песню", callback_data: `${id}:lib` }]]
    playlists.forEach((p, i) => buttons.push([{ text: `Создать и добавить в «${short(p.name)}»`, callback_data: `${id}:p${i}` }]))
    buttons.push([{ text: "Отмена", callback_data: `${id}:no` }])
    return send(env, chat, message.join("\n"), buttons)
}

function isHeader(line = "") {
    const text = line.trim()
    return /^\[.+\]$/.test(text) || /^(куплет|припев|бридж|мост|запев|предприпев|кода|окончание|verse|chorus|bridge|pre-?chorus|intro|outro|tag|ending)\b.{0,12}:?$/i.test(text)
}

// BUTTONS

async function onCallback(env: Env, callback: TgCallback) {
    const answer = (text?: string) => tg(env, "answerCallbackQuery", { callback_query_id: callback.id, text })
    const [id, choice] = String(callback.data || "").split(":")
    const chat = callback.message?.chat.id
    const messageId = callback.message?.message_id
    if (!id || !choice || !chat || !messageId) return answer()

    const row = await env.DB.prepare("DELETE FROM telegram_pending WHERE id = ? AND user_id = ? RETURNING data, created_at").bind(id, String(callback.from.id)).first<{ data: string; created_at: number }>()
    if (!row || row.created_at < Date.now() - PENDING_TTL) {
        await answer("Это уже неактуально")
        return edit(env, chat, messageId, "Этот запрос устарел. Пришлите файл ещё раз.")
    }
    if (choice === "no") {
        await answer()
        return edit(env, chat, messageId, "Отменено.")
    }

    const member = await linkedMember(env, callback.from.id)
    if (!member || member.role === "viewer") {
        await answer()
        return edit(env, chat, messageId, member ? "У бота права только на просмотр." : NOT_LINKED)
    }

    const pending = JSON.parse(row.data) as Pending
    const playlist = choice.startsWith("p") ? pending.playlists[Number(choice.slice(1))] : undefined

    if (pending.kind === "album" && choice === "each") {
        await answer()
        await edit(env, chat, messageId, "Спрашиваю про каждый файл отдельно.")
        for (const file of pending.files) await askMedia(env, chat, callback.from, file, pending.playlists)
        return
    }

    await answer("Добавляю…")
    await edit(env, chat, messageId, "Добавляю…")

    try {
        if (pending.kind === "album") return edit(env, chat, messageId, await importAlbum(env, member, pending, chat, messageId, playlist))
        const result = pending.kind === "media" ? await importMedia(env, member, pending, playlist) : pending.kind === "song" ? await importSong(env, member, pending, playlist) : await queueImport(env, member, pending, messageId, playlist)
        return edit(env, chat, messageId, result)
    } catch (err) {
        return edit(env, chat, messageId, "Не получилось: " + (err instanceof Error ? err.message : String(err)))
    }
}

async function importMedia(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "media" }>, playlist?: { id: string; name: string }) {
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

async function importAlbum(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "album" }>, chat: number, messageId: number, playlist?: { id: string; name: string }) {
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

async function queueImport(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "import" }>, messageId: number, playlist?: { id: string; name: string }) {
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

async function importSong(env: Env, member: MemberInfo, pending: Extract<Pending, { kind: "song" }>, playlist?: { id: string; name: string }) {
    const song = JSON.parse(await tool(env, member, "create_song", { name: pending.name, lyrics: pending.lyrics })) as { id: string; groups?: string[] }
    const lines = [`Песня «${pending.name}» создана${song.groups?.length ? ": " + song.groups.join(", ") : ""}.`]
    if (playlist) {
        await tool(env, member, "add_to_playlist", { playlist: playlist.id, items: [{ type: "song", song: song.id }] })
        lines.push(`Добавлена в конец плейлиста «${playlist.name}».`)
    }
    return lines.join("\n")
}

// LINKING

async function link(env: Env, chat: number, user: TgUser, rawCode: string) {
    if (!(await codeTryAllowed(env, "tg:" + user.id))) return send(env, chat, "Слишком много неверных кодов. Попробуйте через 15 минут.")
    const code = normalizeCode(rawCode)
    const invite = code ? await env.DB.prepare("SELECT i.church_id, i.role, i.expires_at, i.uses_left, c.name AS church_name FROM invites i JOIN churches c ON c.id = i.church_id WHERE i.code = ?").bind(code).first<{ church_id: string; role: MemberInfo["role"]; expires_at: number | null; uses_left: number | null; church_name: string }>() : null
    const invalid = !invite || (invite.expires_at && invite.expires_at < Date.now()) || (invite.uses_left !== null && invite.uses_left <= 0)
    if (invalid) await codeFailed(env, "tg:" + user.id)
    if (invalid) return send(env, chat, "Код не подошёл или уже истёк. Создайте новый в NT Show: Настройки → NT Cloud → «Пригласить редактора».")

    if (invite.uses_left !== null) {
        const res = await env.DB.prepare("UPDATE invites SET uses_left = uses_left - 1 WHERE code = ? AND uses_left > 0").bind(code).run()
        if (!res.meta.changes) return send(env, chat, "Код не подошёл или уже истёк.")
    }

    // like AI agents, the bot never gets owner rights
    const role = invite.role === "viewer" ? "viewer" : "editor"
    const name = ("Telegram: " + [user.first_name, user.last_name].filter(Boolean).join(" ")).slice(0, 80)
    const memberId = crypto.randomUUID()
    const now = Date.now()

    // a member needs a token hash; nobody gets this token, the bot acts by the Telegram user id
    const old = await env.DB.prepare("SELECT member_id FROM telegram_users WHERE user_id = ?").bind(String(user.id)).first<{ member_id: string }>()
    await env.DB.batch([
        env.DB.prepare("INSERT INTO members (id, church_id, token_hash, name, role, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(memberId, invite.church_id, await sha256(randomToken()), name, role, now, now),
        ...(old ? [env.DB.prepare("UPDATE members SET revoked = 1 WHERE id = ?").bind(old.member_id)] : []),
        env.DB.prepare("INSERT INTO telegram_users (user_id, member_id, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET member_id = excluded.member_id, created_at = excluded.created_at").bind(String(user.id), memberId, now)
    ])

    const rights = role === "viewer" ? "\n\nПрава только на просмотр: добавлять файлы нельзя." : ""
    return send(env, chat, `Готово! Бот подключён к церкви «${invite.church_name}». Он есть в списке устройств NT Cloud как «${name}», там же его можно отключить.${rights}\n\n${HELP}`)
}

async function unlink(env: Env, chat: number, user: TgUser, member: MemberInfo) {
    await env.DB.batch([env.DB.prepare("UPDATE members SET revoked = 1 WHERE id = ?").bind(member.memberId), env.DB.prepare("DELETE FROM telegram_users WHERE user_id = ?").bind(String(user.id)), env.DB.prepare("DELETE FROM telegram_pending WHERE user_id = ?").bind(String(user.id))])
    return send(env, chat, `Бот отключён от церкви «${member.churchName}». Чтобы подключить снова, пришлите новый код.`)
}

async function linkedMember(env: Env, userId: number): Promise<MemberInfo | null> {
    const row = await env.DB.prepare("SELECT m.id, m.name, m.role, m.church_id, m.last_seen, c.name AS church_name FROM telegram_users t JOIN members m ON m.id = t.member_id JOIN churches c ON c.id = m.church_id WHERE t.user_id = ? AND m.revoked = 0").bind(String(userId)).first<{ id: string; name: string; role: MemberInfo["role"]; church_id: string; last_seen: number | null; church_name: string }>()
    if (!row) return null
    if (!row.last_seen || Date.now() - row.last_seen > 10 * 60 * 1000) await env.DB.prepare("UPDATE members SET last_seen = ? WHERE id = ?").bind(Date.now(), row.id).run()
    return { churchId: row.church_id, churchName: row.church_name, memberId: row.id, memberName: row.name, role: row.role }
}

// CHURCH DATA (through the same tools AI agents use)

async function tool(env: Env, member: MemberInfo, name: string, args: Record<string, unknown>) {
    const stub = env.ROOM.get(env.ROOM.idFromName(member.churchId))
    const result = await stub.agentTool(member, name, args)
    if (result.isError) throw new Error(result.text)
    return result.text
}

async function recentPlaylists(env: Env, member: MemberInfo, count: number) {
    const list = JSON.parse(await tool(env, member, "list_playlists", { limit: count + 10 })) as { id: string; name: string; archived?: boolean }[]
    return list
        .filter((p) => !p.archived)
        .slice(0, count)
        .map((p) => ({ id: p.id, name: p.name }))
}

async function sameNameSongs(env: Env, member: MemberInfo, name: string) {
    const found = JSON.parse(await tool(env, member, "search_songs", { query: name, limit: 5 })) as { name: string }[]
    const wanted = name.toLowerCase().replace(/ё/g, "е").trim()
    return found.find((s) => String(s.name).toLowerCase().replace(/ё/g, "е").trim() === wanted)?.name || ""
}

// PENDING ANSWERS

async function savePending(env: Env, userId: number, pending: Pending) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("")
    const now = Date.now()
    await env.DB.batch([env.DB.prepare("DELETE FROM telegram_pending WHERE created_at < ?").bind(now - PENDING_TTL), env.DB.prepare("INSERT INTO telegram_pending (id, user_id, data, created_at) VALUES (?, ?, ?, ?)").bind(id, String(userId), JSON.stringify(pending), now)])
    return id
}

// TELEGRAM API

function apiBase(env: Env) {
    return (env.TELEGRAM_API || "https://api.telegram.org").replace(/\/+$/, "")
}

async function tg(env: Env, method: string, body: Record<string, unknown>) {
    const res = await fetch(`${apiBase(env)}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => null)) as { ok: boolean; result?: any; description?: string } | null
    if (!data?.ok) console.error("telegram", method, res.status, data?.description)
    return data
}

function send(env: Env, chat: number, text: string, buttons?: Button[][]) {
    return tg(env, "sendMessage", { chat_id: chat, text, ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) })
}

function edit(env: Env, chat: number, messageId: number, text: string) {
    return tg(env, "editMessageText", { chat_id: chat, message_id: messageId, text })
}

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

function mb(size: number) {
    return (Math.round(size / 1e5) / 10).toLocaleString("ru-RU")
}

/** "3 файла", "10 файлов" */
function count(n: number, one: string, few: string, many: string) {
    const mod10 = n % 10
    const mod100 = n % 100
    const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
    return `${n} ${word}`
}

function short(name: string) {
    return name.length > 28 ? name.slice(0, 27) + "…" : name
}

const TYPES: Record<string, string> = { pdf: "application/pdf", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg" }

function contentType(name: string) {
    return TYPES[name.split(".").pop()?.toLowerCase() || ""] || "application/octet-stream"
}
