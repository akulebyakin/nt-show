// Telegram bot: the suggestion box. Anyone let into the bot can leave files and lyrics there without choosing
// a playlist; administrators get a message with buttons and decide where they go, and the person is told.
// (Not the same as inbox.ts: that is the technical queue of files NT Show on a computer has to import.)
//
// Nothing of a suggestion is in NT Cloud until it is accepted: the file stays with Telegram, the bot keeps its id.

import type { Env } from "./index"
import type { MemberInfo } from "./room"
import { adminChats, albumKinds, cardList, closeCards, count, edit, FORMAT_NAMES, isAdmin, mb, mediaKind, personName, saveCard, send, sendCard, shortId, targetButtons, tg, playlistsOf, type Button, type Pending, type Place, type Playlist, type Press, type TgUser } from "./telegramShared"
import { DAY } from "./util"

const KEEP = 90 * DAY
/** one person can't bury the administrators */
const MAX_WAITING = 30
/** a decision that was cut off (the server restarted) can be made again after this time */
const STUCK = 10 * 60 * 1000
const SHOWN = 5

interface Row {
    id: string
    church_id: string
    user_id: string
    by_name: string
    chat_id: string
    data: string
    status: string
    created_at: number
}

const ref = (id: string) => "s:" + id

/** puts it into the box and tells the administrators; returns the text for the person */
export async function suggest(env: Env, chat: number, user: TgUser, member: MemberInfo, pending: Pending) {
    const now = Date.now()
    const waiting = await env.DB.prepare("SELECT COUNT(*) AS n FROM telegram_box WHERE church_id = ? AND user_id = ? AND status != 'done' AND status != 'declined' AND created_at > ?")
        .bind(member.churchId, String(user.id), now - KEEP)
        .first<{ n: number }>()
    if ((waiting?.n || 0) >= MAX_WAITING) return `В предложке уже ${MAX_WAITING} ваших файлов ждут ответа. Дождитесь, пока администратор их разберёт.`

    const row: Row = { id: shortId(), church_id: member.churchId, user_id: String(user.id), by_name: personName(member.memberName), chat_id: String(chat), data: JSON.stringify({ ...pending, playlists: [] }), status: "waiting", created_at: now }
    await env.DB.batch([env.DB.prepare("DELETE FROM telegram_box WHERE created_at < ?").bind(now - KEEP), env.DB.prepare("DELETE FROM telegram_cards WHERE created_at < ?").bind(now - KEEP), env.DB.prepare("INSERT INTO telegram_box (id, church_id, user_id, by_name, chat_id, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(row.id, row.church_id, row.user_id, row.by_name, row.chat_id, row.data, now)])

    const admins = await adminChats(env, member.churchId, user.id)
    if (admins.length) {
        const playlists = await playlistsOf(env, member, 3)
        await Promise.all(admins.map((admin) => sendCard(env, admin, ref(row.id), describe(row), buttons(row, playlists), playlists)))
    }
    const text = `${title(pending)}: теперь в предложке.`
    if (isAdmin(member)) return `${text} Открыть её: /box`
    return `${text} Администратор решит, куда это добавить, и я напишу вам.`
}

/** /box */
export async function showBox(env: Env, chat: number, member: MemberInfo) {
    const { results } = await env.DB.prepare("SELECT * FROM telegram_box WHERE church_id = ? AND created_at > ? AND (status = 'waiting' OR (status = 'working' AND handled_at < ?)) ORDER BY created_at LIMIT 100")
        .bind(member.churchId, Date.now() - KEEP, Date.now() - STUCK)
        .all<Row>()
    if (!results.length) return send(env, chat, "Предложка пуста: всё разобрано.")

    await send(env, chat, `В предложке: ${results.length}.${results.length > SHOWN ? ` Вот первые ${SHOWN}. Когда разберёте их, снова отправьте /box.` : ""}`)
    const playlists = await playlistsOf(env, member, 3)
    for (const row of results.slice(0, SHOWN)) await sendCard(env, chat, ref(row.id), describe(row), buttons(row, playlists), playlists)
}

/** a button under a suggestion: `s:<id>:<choice>` */
export async function onBoxPress(env: Env, press: Press, user: TgUser, member: MemberInfo, id: string, choice: string, place: Place) {
    const { chat, messageId, answer } = press
    const row = await env.DB.prepare("SELECT * FROM telegram_box WHERE id = ? AND church_id = ?").bind(id, member.churchId).first<Row>()
    if (!row) {
        await answer("Это уже неактуально")
        return edit(env, chat, messageId, "Этого в предложке уже нет.")
    }
    const pending = JSON.parse(row.data) as Pending

    if (choice === "view") {
        await answer()
        const shown = pending.messages?.length ? await tg(env, "copyMessages", { chat_id: chat, from_chat_id: Number(row.chat_id), message_ids: [...pending.messages].sort((a, b) => a - b) }) : null
        // Telegram leaves out messages the person deleted
        if (!shown?.ok || !shown.result?.length) await send(env, chat, "Не получилось показать: возможно, человек удалил сообщение.")
        return
    }

    const show = async (playlists: Playlist[], page?: number, note = "") => {
        await saveCard(env, chat, messageId, ref(id), playlists)
        return edit(env, chat, messageId, describe(row) + note, buttons(row, playlists, page))
    }
    if (choice === "back" || /^m\d+$/.test(choice)) {
        await answer()
        return choice === "back" ? show(await playlistsOf(env, member, 3)) : show(await playlistsOf(env, member), Number(choice.slice(1)))
    }
    if (choice === "no") {
        await answer()
        return edit(env, chat, messageId, `${describe(row)}\n\nОтклонить? Человек получит сообщение об этом.`, [[{ text: "Да, отклонить", callback_data: `s:${id}:decline` }], [{ text: "Нет, вернуться", callback_data: `s:${id}:back` }]])
    }

    let playlist: Playlist | undefined
    if (/^p\d+$/.test(choice)) {
        playlist = (await cardList<Playlist>(env, chat, messageId, ref(id)))[Number(choice.slice(1))]
        if (!playlist) {
            await answer("Список обновился, выберите ещё раз")
            return show(await playlistsOf(env, member, 3))
        }
    } else if (choice !== "lib" && choice !== "decline") return answer()

    // only one administrator decides
    const now = Date.now()
    const taken = await env.DB.prepare("UPDATE telegram_box SET status = 'working', handled_by = ?, handled_at = ? WHERE id = ? AND (status = 'waiting' OR (status = 'working' AND handled_at < ?)) RETURNING id")
        .bind(member.memberId, now, id, now - STUCK)
        .first()
    if (!taken) {
        await answer("Это уже разобрали")
        return edit(env, chat, messageId, `${describe(row)}\n\nЭто уже разобрали.`)
    }

    const finish = async (status: "done" | "declined", mine: string, others: string, person: string) => {
        await env.DB.prepare("UPDATE telegram_box SET status = ? WHERE id = ?").bind(status, id).run()
        await edit(env, chat, messageId, `${mine}\n\nИз предложки, от: ${row.by_name}`)
        await closeCards(env, ref(id), `${describe(row)}\n\n${others}`, chat, messageId)
        if (row.user_id !== String(user.id)) await send(env, Number(row.chat_id), person)
    }

    const by = personName(member.memberName)
    if (choice === "decline") {
        await answer()
        return finish("declined", `${title(pending)}: отклонено.`, `Уже разобрано (${by}): отклонено.`, `${title(pending)}: администратор решил не добавлять. Если есть вопросы, спросите у него.`)
    }

    await answer("Добавляю…")
    await edit(env, chat, messageId, "Добавляю…")
    let result: string
    try {
        result = await place(env, member, pending, chat, messageId, playlist)
    } catch (err) {
        await env.DB.prepare("UPDATE telegram_box SET status = 'waiting' WHERE id = ?").bind(id).run()
        return show(await playlistsOf(env, member, 3), undefined, `\n\nНе получилось: ${err instanceof Error ? err.message : String(err)}`)
    }
    const where = playlist ? `плейлист «${playlist.name}»` : pending.kind === "media" || pending.kind === "album" ? "медиатека" : pending.kind === "import" && pending.format === "proplaylist" ? "новый плейлист" : "библиотека"
    return finish("done", result, `Уже разобрано (${by}): ${where}.`, `${title(pending)}: принято, спасибо! Куда: ${where}.`)
}

function buttons(row: Row, playlists: Playlist[], page?: number): Button[][] {
    const pending = JSON.parse(row.data) as Pending
    return [[{ text: "Посмотреть", callback_data: `s:${row.id}:view` }], ...targetButtons("s:" + row.id, pending, playlists, { admin: true, page }), [{ text: "Отклонить", callback_data: `s:${row.id}:no` }]]
}

function describe(row: Row) {
    const pending = JSON.parse(row.data) as Pending
    const size = pending.kind === "album" ? pending.files.reduce((sum, f) => sum + f.size, 0) : pending.kind === "import" ? pending.size : 0
    const lines = [`Предложка, от: ${row.by_name}`, title(pending) + (size ? ` (${mb(size)} МБ)` : "")]
    if (pending.note) lines.push(`Комментарий: ${pending.note}`)
    if (pending.kind === "song") {
        const text = pending.lyrics.split("\n").filter((l) => l.trim())
        lines.push("", ...text.slice(0, 4).map((l) => l.slice(0, 200)), ...(text.length > 4 ? ["…"] : []))
    }
    return lines.join("\n")
}

function title(pending: Pending) {
    if (pending.kind === "album") return `${count(pending.files.length, "файл", "файла", "файлов")} (${albumKinds(pending.files)})`
    if (pending.kind === "song") return `Песня «${pending.name}»`
    if (pending.kind === "import") return `${FORMAT_NAMES[pending.format]} «${pending.name}»`
    return `${mediaKind(pending.name)} «${pending.name}»`
}
