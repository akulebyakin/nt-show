// Plain text from the RTF that ProPresenter keeps in a text element (Cocoa RTF on macOS, .NET RTF on Windows).
// A small RTF reader, so the text comes out the way macOS shows it: it honors \ucN (fallback characters after
// \uN), font charsets for \'xx bytes, skips the header tables, keeps empty lines and the exact spaces.
// It has no dependencies, so both the app (frontend import) and scripts/propresenter/check.js use it.

// \fcharset -> text encoding for \'xx bytes
const CHARSET_ENCODING: Record<number, string> = {
    0: "windows-1252",
    77: "macintosh",
    128: "shift_jis",
    129: "windows-949",
    134: "gbk",
    136: "big5",
    161: "windows-1253",
    162: "windows-1254",
    163: "windows-1258",
    177: "windows-1255",
    178: "windows-1256",
    186: "windows-1257",
    204: "windows-1251",
    222: "windows-874",
    238: "windows-1250"
}

// groups whose content is not text
const SKIP_DESTINATIONS = new Set(["fonttbl", "colortbl", "expandedcolortbl", "stylesheet", "info", "listtable", "listoverridetable", "pict", "header", "footer", "footnote", "object", "themedata", "colorschememapping", "latentstyles", "datastore", "xmlnstbl", "rsidtbl", "generator", "filetbl", "revtbl", "fldinst", "nonshppict"])

const SYMBOLS: Record<string, string> = {
    par: "\n",
    line: "\n",
    tab: "\t",
    emdash: "—",
    endash: "–",
    bullet: "•",
    lquote: "‘",
    rquote: "’",
    ldblquote: "“",
    rdblquote: "”",
    emspace: " ",
    enspace: " ",
    qmspace: " "
}

function getDecoder(encoding: string) {
    try {
        return new TextDecoder(encoding)
    } catch {
        return new TextDecoder("windows-1252")
    }
}

function getFontEncodings(rtf: string): Record<string, string> {
    const fonts: Record<string, string> = {}
    const start = rtf.indexOf("{\\fonttbl")
    if (start < 0) return fonts
    let depth = 0
    let end = start
    for (; end < rtf.length; end++) {
        if (rtf[end] === "\\") end++
        else if (rtf[end] === "{") depth++
        else if (rtf[end] === "}" && --depth === 0) break
    }
    // one font per ";": "\f1\fswiss\fcharset204 Arial;"
    for (const font of rtf.slice(start + 9, end).split(";")) {
        const id = font.match(/\\f(\d+)/)
        const charset = font.match(/\\fcharset(\d+)/)
        const encoding = charset ? CHARSET_ENCODING[Number(charset[1])] : ""
        if (id && encoding) fonts[id[1]] = encoding
    }
    return fonts
}

function getDefaultEncoding(rtf: string): string {
    const cpg = Number((rtf.match(/\\ansicpg(\d+)/) || [])[1] || 1252)
    if (cpg === 65001) return "utf-8"
    if (cpg === 10000) return "macintosh"
    if (cpg === 932) return "shift_jis"
    if (cpg === 936) return "gbk"
    if (cpg === 949) return "windows-949"
    if (cpg === 950) return "big5"
    if (cpg >= 1250 && cpg <= 1258) return `windows-${cpg}`
    if (rtf.startsWith("{\\rtf1\\mac")) return "macintosh"
    return "windows-1252"
}

interface GroupState {
    skip: boolean
    uc: number
    encoding: string
}

export function rtfToText(rtf: string): string {
    if (!rtf || !rtf.includes("\\rtf")) return rtf || ""

    const fonts = getFontEncodings(rtf)
    const defaultEncoding = getDefaultEncoding(rtf)
    const decoders: Record<string, TextDecoder> = {}
    const decoder = (encoding: string) => (decoders[encoding] ||= getDecoder(encoding))

    let state: GroupState = { skip: false, uc: 1, encoding: defaultEncoding }
    const stack: GroupState[] = []
    let out = ""
    let bytes: number[] = []
    let skipChars = 0 // fallback characters still to skip after a \uN

    const flushBytes = () => {
        if (!bytes.length) return
        if (!state.skip) out += decoder(state.encoding).decode(new Uint8Array(bytes))
        bytes = []
    }
    const emit = (text: string) => {
        flushBytes()
        if (!state.skip) out += text
    }

    let i = 0
    const n = rtf.length
    while (i < n) {
        const char = rtf[i]

        if (char === "{") {
            flushBytes()
            stack.push(state)
            state = { ...state }
            skipChars = 0
            i++
            // a destination group: {\*\name ...} (unknown, skipped) or {\name ...} from the list above
            const destination = rtf.slice(i).match(/^\\(\*\\)?([a-zA-Z]+)/)
            if (destination && (destination[1] || SKIP_DESTINATIONS.has(destination[2]))) state.skip = true
            continue
        }
        if (char === "}") {
            flushBytes()
            state = stack.pop() || state
            skipChars = 0
            i++
            continue
        }
        if (char === "\r" || char === "\n") {
            // line breaks in RTF source are not text
            i++
            continue
        }

        if (char !== "\\") {
            if (skipChars > 0) {
                skipChars--
                i++
                continue
            }
            emit(char)
            i++
            continue
        }

        // control symbol or word
        const next = rtf[i + 1]
        if (next === undefined) break

        if (next === "'") {
            const hex = rtf.slice(i + 2, i + 4)
            i += 4
            if (skipChars > 0) {
                skipChars--
                continue
            }
            const byte = parseInt(hex, 16)
            if (!Number.isNaN(byte)) bytes.push(byte)
            continue
        }

        if (!/[a-zA-Z]/.test(next)) {
            i += 2
            if (skipChars > 0 && next !== "\n" && next !== "\r") {
                skipChars--
                continue
            }
            if (next === "\\" || next === "{" || next === "}") emit(next)
            else if (next === "\n" || next === "\r")
                emit("\n") // Cocoa writes a new paragraph as "\" + newline
            else if (next === "~") emit(" ")
            else if (next === "_") emit("‑")
            else if (next === "*") state.skip = true
            // "\-" (optional hyphen) and others: nothing
            continue
        }

        const word = rtf.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)? ?/)!
        i += 1 + word[0].length
        const name = word[1]
        const param = word[2] === undefined ? null : Number(word[2])

        if (name === "u" && param !== null) {
            flushBytes()
            const code = param < 0 ? param + 0x10000 : param
            if (!state.skip) out += code === 0x2028 ? "\n" : String.fromCharCode(code)
            skipChars = state.uc
            continue
        }
        // any other control word ends the fallback characters
        skipChars = 0

        if (name === "uc") state.uc = param ?? 1
        else if (name === "f" && param !== null) {
            flushBytes()
            state.encoding = fonts[String(param)] || defaultEncoding
        } else if (name === "pard" || name === "plain") {
            // formatting reset, no text
        } else if (SYMBOLS[name]) emit(SYMBOLS[name])
        else if (name === "bin" && param) i += param
        else if (SKIP_DESTINATIONS.has(name)) state.skip = true
    }
    flushBytes()

    // the trailing paragraph mark is not an empty line
    return out.replace(/\n+$/, "")
}
