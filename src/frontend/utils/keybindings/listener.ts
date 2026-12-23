/// // RUNS THE KEYS CHOSEN IN SETTINGS > SHORTCUTS /////
// Runs before all other key listeners. As long as nothing is changed, the default handlers do all the work.

import { get } from "svelte/store"
import { activePopup, contextActive, dictionary, guideActive, os, recordingShortcut, special } from "../../stores"
import { isOutputWindow } from "../common"
import { translateText } from "../language"
import { isTypingTarget } from "../shortcutsHelper"
import { formatEvents, getShortcutState } from "./actions"
import { blockShortcut, getBindings, resolveKeys, type ShortcutAction } from "./bindings"
import { eventToCombos, formatCombo, isSafeWhileTyping, loadKeyboardLayout, parseHint, type KeyEvent } from "./combos"

export function initKeybindings() {
    loadKeyboardLayout()
    window.addEventListener("keydown", keydown, true)
}

function keydown(e: KeyboardEvent) {
    if (get(recordingShortcut) || formatEvents.has(e) || isOutputWindow() || get(guideActive) || get(activePopup) === "assign_shortcut") return

    const { owner, combo, blocked } = findKeys(e)

    const textBox = document.activeElement?.closest(".edit, .editItem")
    if (textBox && blocked.includes("format")) {
        // the browser has its own bold, italic and underline
        e.preventDefault()
        e.stopImmediatePropagation()
    } else if (blocked.length) {
        blockShortcut(e, blocked)
    }

    if (!owner || !canRun(owner, combo, e, !!textBox)) return

    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.repeat && !owner.repeat) return

    if (document.activeElement?.nodeName === "BUTTON") (document.activeElement as HTMLElement).blur()
    owner.run()
}

function findKeys(e: KeyEvent) {
    const { actions, custom } = getShortcutState()
    return resolveKeys(eventToCombos(e), actions, custom)
}

function canRun(action: ShortcutAction, combo: string, e: KeyboardEvent, inTextBox: boolean) {
    if (get(contextActive)) return false
    if (action.handlers.includes("format")) return inTextBox && isSafeWhileTyping(combo) && !e.getModifierState("AltGraph")
    if (isSafeWhileTyping(combo)) return !(inTextBox || isTypingTarget(document.activeElement)) || (!!(action.typing || action.id.startsWith("macro:")) && !e.getModifierState("AltGraph"))
    return !get(activePopup) && !inTextBox && !isTypingTarget(document.activeElement)
}

/** Keys pressed while an output window is focused. Returns true if there is nothing more to do */
export function runOutputWindowKeys(e: KeyEvent & { repeat?: boolean }) {
    const { owner, blocked } = findKeys(e)
    if (owner && (!e.repeat || owner.repeat)) owner.run()
    return !!owner || blocked.includes("preview")
}

/// // KEYS SHOWN IN THE INTERFACE /////

const formatKeys = (combo: string) => formatCombo(combo, get(os).platform === "darwin")

/** The keys of an action, for a hint on a button: "Ctrl K" */
export function getActionKeys(actionId: string, _updater: any = null) {
    const { actions, custom } = getShortcutState()
    const action = actions.find((a) => a.id === actionId)
    const combo = action ? getBindings(action, custom)[0] : ""
    return combo ? formatKeys(combo).replace("Cmd + ", "⌘").replaceAll(" + ", " ") : ""
}

/** Hints have the default keys written in them ("Ctrl+Z"). The title tells which action it is, if the keys do two things */
export function updateHint(hint: string, title: string) {
    if (!get(special).keybindings) return hint

    const { actions, custom } = getShortcutState()
    const combo = parseHint(hint)
    const matches = actions.filter((a) => a.defaults.includes(combo))
    const action = matches.length > 1 ? matches.find((a) => title.includes(translateText(a.label, get(dictionary)).trim())) : matches[0]
    if (!action || !custom[action.id]) return hint

    const keys = getBindings(action, custom)
    if (keys.includes(combo)) return hint
    return keys.length ? formatKeys(keys[0]).replaceAll(" + ", "+") : ""
}

/** "Undo [Ctrl+Z]" */
export function updateTooltipKeys(title: string) {
    return title.replace(/\s*\[([^\][]+)\]/g, (match, hint: string) => {
        const updated = updateHint(hint, title)
        if (updated === hint) return match
        return updated ? ` [${updated}]` : ""
    })
}
