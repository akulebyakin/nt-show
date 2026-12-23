/// // WHICH KEYS BELONG TO WHICH ACTION /////

import { withoutExtraModifiers } from "./combos"

/** The code that listens to the default keys. One key can do different things in two of them (F2: rename / clear slide) */
export type ShortcutHandler = "global" | "preview" | "drawer" | "project" | "quicksearch" | "format"

export interface ShortcutAction {
    id: string
    label: string
    /** already translated name, used for macros */
    name?: string
    category: string
    defaults: string[]
    handlers: ShortcutHandler[]
    /** also works while the cursor is in a text field */
    typing?: boolean
    /** holding the keys down repeats the action */
    repeat?: boolean
    /** only one combination can be set */
    single?: boolean
    run: () => void
}

/** Only the changed actions. An empty list means that the action has no keys */
export type CustomBindings = { [actionId: string]: string[] }

type Action = Pick<ShortcutAction, "id" | "defaults" | "handlers" | "single">

export function getBindings(action: Pick<Action, "id" | "defaults">, custom: CustomBindings): string[] {
    return custom[action.id] ?? action.defaults
}

/**
 * Finds what a key press should do instead of the default.
 * "owner" is set when the keys were given to an action by the user. "blocked" are the handlers that
 * should ignore the key press, because the user took the keys away from their action.
 */
export function resolveKeys<T extends Action>(combos: string[], actions: T[], custom: CustomBindings): { owner: T | null; combo: string; blocked: ShortcutHandler[] } {
    let owner: T | null = null
    let ownerCombo = combos[0] || ""
    for (const combo of combos) {
        owner = actions.find((a) => custom[a.id]?.includes(combo) && !a.defaults.includes(combo)) || null
        if (!owner) continue
        ownerCombo = combo
        break
    }

    const isDefault = combos.some((combo) => actions.some((a) => a.defaults.includes(combo)))
    const pressed = isDefault ? combos : combos.map(withoutExtraModifiers)

    const blocked = new Set<ShortcutHandler>()
    actions.forEach((action) => {
        if (!custom[action.id]) return
        const isRemoved = pressed.some((combo) => action.defaults.includes(combo) && !custom[action.id].includes(combo))
        if (isRemoved) action.handlers.forEach((a) => blocked.add(a))
    })

    return { owner, combo: ownerCombo, blocked: [...blocked] }
}

/** Other actions that use the keys. Some defaults are shared on purpose, that is not a conflict */
export function getConflicts<T extends Action>(actionId: string, combo: string, actions: T[], custom: CustomBindings): T[] {
    const isOwnDefault = actions.find((a) => a.id === actionId)?.defaults.includes(combo)
    return actions.filter((a) => a.id !== actionId && getBindings(a, custom).includes(combo) && !(isOwnDefault && a.defaults.includes(combo)))
}

function set(custom: CustomBindings, action: Action, combos: string[]) {
    const isSame = combos.length === action.defaults.length && action.defaults.every((a) => combos.includes(a))
    if (isSame) delete custom[action.id]
    else custom[action.id] = combos
}

function takeFromOthers(custom: CustomBindings, actionId: string, combo: string, actions: Action[]) {
    getConflicts(actionId, combo, actions, custom).forEach((action) => {
        set(
            custom,
            action,
            getBindings(action, custom).filter((a) => a !== combo)
        )
    })
}

/** Adds the keys to an action (or puts them in place of "replace"), and takes them from the actions that had them */
export function assignKeys(actionId: string, combo: string, actions: Action[], custom: CustomBindings, replace = ""): CustomBindings {
    const action = actions.find((a) => a.id === actionId)
    if (!action) return custom

    const updated = { ...custom }
    takeFromOthers(updated, actionId, combo, actions)

    const current = action.single ? [] : getBindings(action, updated)
    const index = current.indexOf(replace)
    const combos = index < 0 ? [...current, combo] : current.map((a, i) => (i === index ? combo : a))
    set(updated, action, [...new Set(combos)])

    return updated
}

export function removeKeys(actionId: string, combo: string, actions: Action[], custom: CustomBindings): CustomBindings {
    const action = actions.find((a) => a.id === actionId)
    if (!action) return custom

    const updated = { ...custom }
    set(
        updated,
        action,
        getBindings(action, custom).filter((a) => a !== combo)
    )
    return updated
}

/** Back to the default keys, also when another action uses them now */
export function resetKeys(actionId: string, actions: Action[], custom: CustomBindings): CustomBindings {
    const action = actions.find((a) => a.id === actionId)
    if (!action) return custom

    const updated = { ...custom }
    delete updated[actionId]
    action.defaults.forEach((combo) => takeFromOthers(updated, actionId, combo, actions))
    return updated
}

/// // KEY PRESSES THAT A HANDLER SHOULD IGNORE /////

const blockedEvents = new WeakMap<object, ShortcutHandler[]>()

export function blockShortcut(e: object, handlers: ShortcutHandler[]) {
    blockedEvents.set(e, handlers)
}

export function isShortcutBlocked(e: object | undefined, handler: ShortcutHandler) {
    return !!e && !!blockedEvents.get(e)?.includes(handler)
}
