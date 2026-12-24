// Telegram bot: who may do what.
//
// - administrators (role editor: everyone who joined with an editor invite code) put files into any playlist,
//   decide about the suggestion box and let other people in
// - everybody else (role viewer) has the suggestion box and the playlists or folders an administrator allowed
// - a person without a code asks for access: with the church's link (/invite), or with a button when only one
//   church uses the bot; nothing works for them, not even the church's name, until an administrator agrees

import type { Env } from "./index"
import type { MemberInfo } from "./room"
import { adminChats, cardList, closeCards, edit, FOLDER_SEPARATOR, isAdmin, PAGE, pageButtons, personName, playlistsOf, saveCard, send, sendCard, short, shortId, tg, type Button, type Press, type TgUser } from "./telegramShared"
import { codeFailed, codeTryAllowed, DAY, normalizeCode, randomToken, sha256 } from "./util"

const ADMIN_HELP = `Пришлите мне картинку, видео, аудио, текст песни или презентацию (.pro, PowerPoint, PDF) — я спрошу, куда их положить, и добавлю в NT Cloud. Компьютеры с NT Show получат их при синхронизации.

• Картинки и видео лучше отправлять как файл (скрепка → Файл): так Telegram их не сжимает.
• Файлы до 20 МБ. Большие видео добавляйте в NT Show на компьютере.
• Несколько картинок или видео сразу: я спрошу один раз — все в один плейлист или каждый отдельно.
• Текст песни: первая строка — название, дальше куплеты. Части можно подписать: [Куплет 1], [Припев].
• .pro, .proPlaylist, PowerPoint (.pptx) и PDF импортирует NT Show на компьютере, подключённом к облаку. Я напишу, когда будет готово.
• Не знаете, в какой плейлист? Нажмите «В предложку» и решите позже.

Вы администратор бота:
/box — предложка: файлы, которые ждут решения
/invite — ссылка, чтобы позвать нового человека
/people — кто подключён и что кому можно
/stop — отключить бота от церкви`

const MEMBER_HELP = `Пришлите мне картинку, видео, аудио, текст песни или презентацию (.pro, PowerPoint, PDF). Всё попадёт в предложку: администратор решит, куда это добавить, и я вам напишу.

• Можно подписать файл: «для проповеди в воскресенье». Администратор увидит подпись.
• Картинки и видео лучше отправлять как файл (скрепка → Файл): так Telegram их не сжимает.
• Файлы до 20 МБ.
• Если вам открыли какой-то плейлист, я предложу добавить файл сразу в него.

/stop — отключить бота от церкви.`

export const helpText = (member: MemberInfo) => (isAdmin(member) ? ADMIN_HELP : MEMBER_HELP)

const NOT_LINKED = `Это бот NT Show. Чтобы присылать файлы, нужен доступ:

• Попросите у администратора церкви ссылку-приглашение (команда /invite в этом боте).
• Или пришлите сюда код, например ABCD-EFGH. Он создаётся в NT Show: Настройки → NT Cloud → «Пригласить редактора».`

// LINKING

export async function linkedMember(env: Env, userId: number): Promise<MemberInfo | null> {
    const row = await env.DB.prepare("SELECT m.id, m.name, m.role, m.church_id, m.last_seen, c.name AS church_name FROM telegram_users t JOIN members m ON m.id = t.member_id JOIN churches c ON c.id = m.church_id WHERE t.user_id = ? AND m.revoked = 0").bind(String(userId)).first<{ id: string; name: string; role: MemberInfo["role"]; church_id: string; last_seen: number | null; church_name: string }>()
    if (!row) return null
    if (!row.last_seen || Date.now() - row.last_seen > 10 * 60 * 1000) await env.DB.prepare("UPDATE members SET last_seen = ? WHERE id = ?").bind(Date.now(), row.id).run()
    return { churchId: row.church_id, churchName: row.church_name, memberId: row.id, memberName: row.name, role: row.role }
}

/** /start <code>, or the code as a message */
export async function link(env: Env, chat: number, user: TgUser, rawCode: string) {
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
    const member = await connect(env, user.id, fullName(user), invite.church_id, invite.church_name, role)
    await setCommands(env, chat, member)
    return send(env, chat, `Готово! Бот подключён к церкви «${invite.church_name}». Он есть в списке устройств NT Cloud как «${member.memberName}», там же его можно отключить.\n\n${helpText(member)}`)
}

async function connect(env: Env, userId: number, personLabel: string, churchId: string, churchName: string, role: "editor" | "viewer"): Promise<MemberInfo> {
    const name = ("Telegram: " + personLabel).slice(0, 80)
    const memberId = crypto.randomUUID()
    const now = Date.now()

    // a member needs a token hash; nobody gets this token, the bot acts by the Telegram user id
    const old = await env.DB.prepare("SELECT member_id FROM telegram_users WHERE user_id = ?").bind(String(userId)).first<{ member_id: string }>()
    await env.DB.batch([
        env.DB.prepare("INSERT INTO members (id, church_id, token_hash, name, role, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(memberId, churchId, await sha256(randomToken()), name, role, now, now),
        ...(old ? [env.DB.prepare("UPDATE members SET revoked = 1 WHERE id = ?").bind(old.member_id), env.DB.prepare("DELETE FROM telegram_grants WHERE member_id = ?").bind(old.member_id)] : []),
        env.DB.prepare("INSERT INTO telegram_users (user_id, member_id, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET member_id = excluded.member_id, created_at = excluded.created_at").bind(String(userId), memberId, now)
    ])
    return { churchId, churchName, memberId, memberName: name, role }
}

export async function unlink(env: Env, chat: number, userId: number, member: MemberInfo) {
    await disconnect(env, userId, member.memberId)
    return send(env, chat, `Бот отключён от церкви «${member.churchName}». Чтобы подключить снова, пришлите новый код или попросите ссылку-приглашение.`)
}

async function disconnect(env: Env, userId: number, memberId: string) {
    await env.DB.batch([env.DB.prepare("UPDATE members SET revoked = 1 WHERE id = ?").bind(memberId), env.DB.prepare("DELETE FROM telegram_users WHERE user_id = ? AND member_id = ?").bind(String(userId), memberId), env.DB.prepare("DELETE FROM telegram_grants WHERE member_id = ?").bind(memberId), env.DB.prepare("DELETE FROM telegram_pending WHERE user_id = ?").bind(String(userId))])
    await tg(env, "deleteMyCommands", { scope: { type: "chat", chat_id: userId } })
}

/** the command menu of one chat: administrators see more commands */
export function setCommands(env: Env, chat: number, member: MemberInfo) {
    const admin = [
        { command: "box", description: "Предложка: что ждёт решения" },
        { command: "invite", description: "Позвать нового человека" },
        { command: "people", description: "Кто подключён и что кому можно" }
    ]
    return tg(env, "setMyCommands", { scope: { type: "chat", chat_id: chat }, commands: [...(isAdmin(member) ? admin : []), { command: "help", description: "Что умеет бот" }, { command: "stop", description: "Отключить бота от церкви" }] })
}

// ASKING FOR ACCESS

/** /invite: the link an administrator passes on */
export async function sendInviteLink(env: Env, chat: number, member: MemberInfo) {
    const me = await tg(env, "getMe", {})
    if (!me?.result?.username) return send(env, chat, "Telegram сейчас не отвечает. Попробуйте чуть позже.")
    await env.DB.prepare("INSERT INTO telegram_links (church_id, token) VALUES (?, ?) ON CONFLICT(church_id) DO NOTHING").bind(member.churchId, shortId()).run()
    const row = await env.DB.prepare("SELECT token FROM telegram_links WHERE church_id = ?").bind(member.churchId).first<{ token: string }>()
    return send(env, chat, `Перешлите эту ссылку человеку, который будет присылать файлы:\n\nhttps://t.me/${me.result.username}?start=r_${row!.token}\n\nОн попросит доступ, а вы здесь его одобрите. Без одобрения ссылка ничего не открывает.`)
}

/** someone without access wrote to the bot */
export async function greetStranger(env: Env, chat: number) {
    const church = await onlyChurch(env)
    return send(env, chat, NOT_LINKED + (church ? "\n\nИли попросите доступ кнопкой ниже." : ""), church ? [[{ text: "Попросить доступ", callback_data: "r:ask" }]] : undefined)
}

/** the church whose administrators use the bot, when there is just one */
async function onlyChurch(env: Env) {
    const { results } = await env.DB.prepare("SELECT DISTINCT m.church_id FROM telegram_users t JOIN members m ON m.id = t.member_id WHERE m.revoked = 0 AND m.role != 'viewer' LIMIT 2").all<{ church_id: string }>()
    return results.length === 1 ? results[0].church_id : ""
}

/** /start r_<token> */
export async function requestByLink(env: Env, chat: number, user: TgUser, token: string) {
    if (!(await codeTryAllowed(env, "tg:" + user.id))) return send(env, chat, "Слишком много попыток. Попробуйте через 15 минут.")
    const row = await env.DB.prepare("SELECT church_id FROM telegram_links WHERE token = ?").bind(token).first<{ church_id: string }>()
    if (row) return requestAccess(env, chat, user, row.church_id)
    await codeFailed(env, "tg:" + user.id)
    return send(env, chat, "Эта ссылка не работает. Попросите у администратора новую.")
}

async function requestAccess(env: Env, chat: number, user: TgUser, churchId: string) {
    const now = Date.now()
    const old = await env.DB.prepare("SELECT status, created_at FROM telegram_requests WHERE church_id = ? AND user_id = ?").bind(churchId, String(user.id)).first<{ status: string; created_at: number }>()
    // once a day at most, whatever the answer was: administrators get a message each time
    if (old && old.status !== "approved" && old.created_at > now - DAY) return send(env, chat, old.status === "waiting" ? "Заявка уже отправлена. Я напишу, когда администратор ответит." : "Администратор отклонил заявку. Если это ошибка, напишите ему: снова попросить доступ можно через день.")

    const id = shortId()
    const label = fullName(user) + (user.username ? ` (@${user.username})` : "")
    await env.DB.prepare("INSERT INTO telegram_requests (id, church_id, user_id, first_name, label, status, created_at) VALUES (?, ?, ?, ?, ?, 'waiting', ?) ON CONFLICT(church_id, user_id) DO UPDATE SET id = excluded.id, first_name = excluded.first_name, label = excluded.label, status = 'waiting', created_at = excluded.created_at").bind(id, churchId, String(user.id), fullName(user), label, now).run()

    const buttons: Button[][] = [[{ text: "Разрешить: только предложка", callback_data: `r:${id}:ok` }], [{ text: "Сделать администратором", callback_data: `r:${id}:admin` }], [{ text: "Отклонить", callback_data: `r:${id}:no` }]]
    const admins = await adminChats(env, churchId)
    await Promise.all(admins.map((admin) => sendCard(env, admin, "r:" + id, `${label} просит доступ к боту.`, buttons)))
    return send(env, chat, "Заявка отправлена администратору. Я напишу, когда он ответит.")
}

/** `r:ask`: the button of a person without access */
export async function onAskPress(env: Env, press: Press, user: TgUser) {
    await press.answer()
    const church = await onlyChurch(env)
    if (!church) return send(env, press.chat, "Попросите у администратора ссылку-приглашение.")
    return requestAccess(env, press.chat, user, church)
}

/** `r:<id>:ok|admin|no`: an administrator answers a request */
export async function onRequestPress(env: Env, press: Press, member: MemberInfo, id: string, choice: string) {
    const { chat, messageId, answer } = press
    if (!["ok", "admin", "no"].includes(choice)) return answer()
    const row = await env.DB.prepare("UPDATE telegram_requests SET status = ? WHERE id = ? AND church_id = ? AND status = 'waiting' RETURNING user_id, first_name, label")
        .bind(choice === "no" ? "declined" : "approved", id, member.churchId)
        .first<{ user_id: string; first_name: string; label: string }>()
    if (!row) {
        await answer("На заявку уже ответили")
        return edit(env, chat, messageId, "На эту заявку уже ответили.")
    }
    await answer()
    const userId = Number(row.user_id)
    const by = personName(member.memberName)

    if (choice === "no") {
        await edit(env, chat, messageId, `${row.label}: заявка отклонена.`)
        await closeCards(env, "r:" + id, `${row.label}: заявку отклонили (${by}).`, chat, messageId)
        return send(env, userId, "Администратор отклонил заявку на доступ.")
    }
    // meanwhile the person may have used a code, here or in another church
    if (await linkedMember(env, userId)) {
        await closeCards(env, "r:" + id, `${row.label} уже в боте.`, chat, messageId)
        return edit(env, chat, messageId, `${row.label} уже в боте.`)
    }

    const added = await connect(env, userId, row.first_name, member.churchId, member.churchName, choice === "admin" ? "editor" : "viewer")
    const rights = choice === "admin" ? "администратор" : "только предложка"
    await edit(env, chat, messageId, `${row.label}: доступ открыт, ${rights}.`, choice === "admin" ? undefined : [[{ text: "Разрешить ещё и плейлисты", callback_data: `u:${added.memberId}:g0` }]])
    await closeCards(env, "r:" + id, `${row.label}: доступ открыт (${by}), ${rights}.`, chat, messageId)
    await setCommands(env, userId, added)
    return send(env, userId, `Доступ открыт! Вы подключены к церкви «${member.churchName}».\n\n${helpText(added)}`)
}

// PEOPLE

interface Person {
    id: string
    name: string
    role: MemberInfo["role"]
    user_id: string
    grants: number
}

const PEOPLE = "SELECT m.id, m.name, m.role, t.user_id, (SELECT COUNT(*) FROM telegram_grants g WHERE g.member_id = m.id) AS grants FROM telegram_users t JOIN members m ON m.id = t.member_id WHERE m.church_id = ? AND m.revoked = 0"

/** /people */
export async function showPeople(env: Env, chat: number, member: MemberInfo, messageId?: number) {
    const { results } = await env.DB.prepare(PEOPLE + " ORDER BY m.role = 'viewer', m.name LIMIT 90")
        .bind(member.churchId)
        .all<Person>()
    const buttons = results.map((p) => [{ text: `${short(personName(p.name))} · ${p.role !== "viewer" ? "администратор" : p.grants ? "предложка и плейлисты" : "предложка"}`, callback_data: `u:${p.id}:open` }])
    const text = "Кто подключён к боту. Нажмите на человека, чтобы изменить его права.\n\nПозвать нового: /invite"
    return messageId ? edit(env, chat, messageId, text, buttons) : send(env, chat, text, buttons)
}

/** a playlist, or a folder with everything in it now and later */
interface Target {
    kind: "playlist" | "folder"
    target: string
    name: string
}

/** `u:<member>:<choice>`: rights of one person */
export async function onPeoplePress(env: Env, press: Press, member: MemberInfo, id: string, choice: string) {
    const { chat, messageId, answer } = press
    if (id === "list") {
        await answer()
        return showPeople(env, chat, member, messageId)
    }
    const find = () =>
        env.DB.prepare(PEOPLE + " AND m.id = ?")
            .bind(member.churchId, id)
            .first<Person>()
    const person = await find()
    if (!person) {
        await answer("Этот человек уже отключён")
        return showPeople(env, chat, member, messageId)
    }
    const name = personName(person.name)
    const open = async () => {
        const now = (await find())!
        return edit(env, chat, messageId, await personText(env, now, member), personButtons(now, member))
    }

    // the owner's rights are changed in NT Show, and nobody can lock themselves out here
    const fixed = person.id === member.memberId || person.role === "owner"
    if (["admin", "viewer", "off", "remove"].includes(choice) && fixed) return answer("Эти права здесь изменить нельзя")

    if (choice === "admin" || choice === "viewer") {
        const role = choice === "admin" ? "editor" : "viewer"
        await env.DB.prepare("UPDATE members SET role = ? WHERE id = ? AND church_id = ?").bind(role, id, member.churchId).run()
        await answer("Готово")
        await open()
        const changed: MemberInfo = { ...member, memberId: id, memberName: person.name, role }
        await setCommands(env, Number(person.user_id), changed)
        if (person.role !== role) await send(env, Number(person.user_id), role === "editor" ? `Теперь вы администратор бота.\n\n${helpText(changed)}` : "Ваши права изменились: теперь файлы идут в предложку, а администратор решает, куда их добавить.")
        return
    }
    if (choice === "off") {
        await answer()
        return edit(env, chat, messageId, `Отключить от бота: ${name}?`, [[{ text: "Да, отключить", callback_data: `u:${id}:remove` }], [{ text: "Нет, вернуться", callback_data: `u:${id}:open` }]])
    }
    if (choice === "remove") {
        await disconnect(env, Number(person.user_id), id)
        await answer("Отключено")
        await showPeople(env, chat, member, messageId)
        return send(env, Number(person.user_id), "Администратор отключил вас от бота.")
    }

    const ref = "u:" + id
    const showTargets = async (targets: Target[], page: number) => {
        const { results } = await env.DB.prepare("SELECT kind, target FROM telegram_grants WHERE member_id = ?").bind(id).all<{ kind: string; target: string }>()
        const has = new Set(results.map((g) => g.kind + ":" + g.target))
        const rows: Button[][] = targets.slice(page * PAGE, (page + 1) * PAGE).map((t, i) => [{ text: `${has.has(t.kind + ":" + t.target) ? "✅ " : ""}${t.kind === "folder" ? "Папка " : ""}«${short(t.name)}»`, callback_data: `u:${id}:t${page * PAGE + i}` }])
        rows.push(...pageButtons(targets.length, page, `u:${id}:g`), [{ text: "Готово", callback_data: `u:${id}:open` }])
        return edit(env, chat, messageId, `Куда может добавлять сам, без предложки: ${name}\n\nНажмите, чтобы разрешить или запретить. Папка открывает все плейлисты в ней, в том числе будущие.${targets.length ? "" : "\n\nПлейлистов в облаке пока нет."}`, rows)
    }
    if (/^g\d+$/.test(choice)) {
        await answer()
        const targets = await grantTargets(env, member)
        await saveCard(env, chat, messageId, ref, targets)
        return showTargets(targets, Number(choice.slice(1)))
    }
    if (/^t\d+$/.test(choice)) {
        const index = Number(choice.slice(1))
        let targets = await cardList<Target>(env, chat, messageId, ref)
        const target = targets[index]
        if (target) {
            const removed = await env.DB.prepare("DELETE FROM telegram_grants WHERE member_id = ? AND kind = ? AND target = ?").bind(id, target.kind, target.target).run()
            if (!removed.meta.changes) await env.DB.prepare("INSERT OR IGNORE INTO telegram_grants (member_id, kind, target) VALUES (?, ?, ?)").bind(id, target.kind, target.target).run()
            await answer(removed.meta.changes ? "Запрещено" : "Разрешено")
        } else {
            await answer("Список обновился, выберите ещё раз")
            targets = await grantTargets(env, member)
            await saveCard(env, chat, messageId, ref, targets)
        }
        return showTargets(targets, target ? Math.floor(index / PAGE) : 0)
    }

    await answer()
    return open()
}

async function grantTargets(env: Env, member: MemberInfo): Promise<Target[]> {
    const playlists = await playlistsOf(env, member)
    const folders = new Set<string>()
    for (const p of playlists) {
        const parts = p.folder ? p.folder.split(FOLDER_SEPARATOR) : []
        parts.forEach((_, i) => folders.add(parts.slice(0, i + 1).join(FOLDER_SEPARATOR)))
    }
    return [...[...folders].sort().map((f): Target => ({ kind: "folder", target: f, name: f })), ...playlists.map((p): Target => ({ kind: "playlist", target: p.id, name: p.name }))]
}

async function personText(env: Env, person: Person, member: MemberInfo) {
    const name = personName(person.name)
    if (person.role !== "viewer") return `${name}\n\nАдминистратор: добавляет файлы в любой плейлист, разбирает предложку, открывает доступ другим.${person.id === member.memberId ? "\n\nЭто вы. Свои права может изменить только другой администратор." : ""}`
    const { results } = await env.DB.prepare("SELECT kind, target FROM telegram_grants WHERE member_id = ?").bind(person.id).all<{ kind: string; target: string }>()
    if (!results.length) return `${name}\n\nТолько предложка.`
    const names = new Map((await playlistsOf(env, member, 200)).map((p) => [p.id, p.name]))
    const lines = results.map((g) => (g.kind === "folder" ? `• папка «${g.target}»` : names.has(g.target) ? `• «${names.get(g.target)}»` : "")).filter(Boolean)
    return `${name}\n\nПредложка${lines.length ? " и сам добавляет в:\n" + lines.slice(0, 30).join("\n") : "."}`
}

function personButtons(person: Person, member: MemberInfo): Button[][] {
    const rows: Button[][] = []
    if (person.id !== member.memberId && person.role !== "owner") {
        if (person.role === "viewer") rows.push([{ text: "Разрешить плейлисты…", callback_data: `u:${person.id}:g0` }], [{ text: "Сделать администратором", callback_data: `u:${person.id}:admin` }])
        else rows.push([{ text: "Оставить только предложку", callback_data: `u:${person.id}:viewer` }])
        rows.push([{ text: "Отключить от бота", callback_data: `u:${person.id}:off` }])
    }
    rows.push([{ text: "← Все люди", callback_data: "u:list:0" }])
    return rows
}

function fullName(user: TgUser) {
    return ([user.first_name, user.last_name].filter(Boolean).join(" ") || "Без имени").slice(0, 70)
}
