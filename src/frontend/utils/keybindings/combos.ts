/// // KEY COMBINATIONS AS TEXT: "Mod+Shift+S", "F5", "Space" /////
// "Mod" is Ctrl or Cmd: the app does not tell them apart

const MODIFIER_KEYS = ["Control", "Meta", "Shift", "Alt", "AltGraph", "CapsLock", "NumLock", "ScrollLock", "Fn", "Dead", "Process", "Unidentified", "OS"]

// these always confirm, close or delete something, or belong to the system
const RESERVED = ["Escape", "Enter", "Tab", "Shift+Tab", "Alt+Tab", "Delete", "Backspace", "Alt+F4", "Mod+Q"]

// physical keys on a US keyboard, used where the layout is not known
const CODE_CHARS: { [code: string]: string } = { Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Backquote: "`", Comma: ",", Period: ".", Slash: "/" }

export type KeyEvent = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey"> & Partial<Pick<KeyboardEvent, "code" | "shiftKey">>
type LayoutMap = { get(code: string): string | undefined }

let layoutMap: LayoutMap | null = null
export function loadKeyboardLayout() {
    const keyboard = (navigator as any).keyboard
    keyboard
        ?.getLayoutMap?.()
        .then((map: LayoutMap) => (layoutMap = map))
        .catch(() => null)
}

/** The key without modifiers, the same in every keyboard language (Ctrl+Я is Ctrl+Z) */
function getPhysicalKey(e: KeyEvent, layout: LayoutMap | null): string {
    const code = e.code || ""

    if (/^Key[A-Z]$/.test(code)) {
        const layoutKey = layout?.get(code) || ""
        if (/^[a-z]$/i.test(layoutKey)) return layoutKey.toUpperCase()
        if (/^[a-z]$/i.test(e.key)) return e.key.toUpperCase()
        return code.slice(3)
    }
    if (/^Digit\d$/.test(code)) return code.slice(5)

    if (CODE_CHARS[code]) {
        const layoutKey = layout?.get(code) || ""
        return layoutKey.length === 1 ? layoutKey.toUpperCase() : CODE_CHARS[code]
    }

    return getNamedKey(e.key)
}

function getNamedKey(key: string) {
    if (key === " ") return "Space"
    return key.length === 1 ? key.toUpperCase() : key
}

function join(e: KeyEvent, key: string, shift: boolean) {
    return [e.ctrlKey || e.metaKey ? "Mod" : "", e.altKey ? "Alt" : "", shift ? "Shift" : "", key].filter(Boolean).join("+")
}

/** The combination to save when it is recorded, empty while only modifiers are held */
export function eventToCombo(e: KeyEvent, layout = layoutMap): string {
    if (!e.key || MODIFIER_KEYS.includes(e.key)) return ""
    return join(e, getPhysicalKey(e, layout), !!e.shiftKey)
}

/** All the ways the pressed keys can be written, most exact first: Shift+/ is also "?" */
export function eventToCombos(e: KeyEvent, layout = layoutMap): string[] {
    const combo = eventToCombo(e, layout)
    if (!combo) return []

    const combos = [combo]
    // the typed character already includes Shift
    const isSymbol = e.key.length === 1 && e.key !== " " && e.key.toLowerCase() === e.key.toUpperCase()
    if (isSymbol) combos.push(join(e, e.key, false))

    return [...new Set(combos)]
}

/** The app often ignores Shift and Alt, so Ctrl+Shift+S also saves */
export function withoutExtraModifiers(combo: string) {
    return combo.replace("Alt+", "").replace("Shift+", "")
}

export function isReserved(combo: string) {
    return RESERVED.includes(combo)
}

/** Can be used while typing without getting in the way of the text */
export function isSafeWhileTyping(combo: string) {
    return combo.startsWith("Mod+") || /^(Alt\+)?(Shift\+)?F\d+$/.test(combo)
}

const KEY_NAMES = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", PageUp: "PgUp", PageDown: "PgDn", Escape: "Esc" }

export function formatCombo(combo: string, isMac = false) {
    // the last key can be a plus itself: "Mod++"
    const key = combo.endsWith("+") ? "+" : combo.slice(combo.lastIndexOf("+") + 1)
    const modifiers = combo
        .slice(0, combo.length - key.length)
        .split("+")
        .filter(Boolean)

    const names = { Mod: isMac ? "Cmd" : "Ctrl", Alt: isMac ? "Option" : "Alt" }
    return [...modifiers.map((a) => names[a] || a), KEY_NAMES[key] || key].join(" + ")
}

/** Reads the combinations written in tooltips: "Ctrl+Arrow Left" */
export function parseHint(hint: string) {
    return hint
        .trim()
        .replace(/^Ctrl\+/i, "Mod+")
        .replace(/^esc$/i, "Escape")
        .replace(/Arrow (Left|Right|Up|Down)/, "Arrow$1")
}
