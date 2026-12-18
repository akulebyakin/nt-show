// Small helpers shared by the Worker modules.

export const DAY = 24 * 60 * 60 * 1000
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

export function inviteCode() {
    const bytes = crypto.getRandomValues(new Uint8Array(8))
    const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("")
    return chars.slice(0, 4) + "-" + chars.slice(4)
}

export function normalizeCode(code: unknown) {
    const clean = String(code || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
    if (clean.length !== 8) return ""
    return clean.slice(0, 4) + "-" + clean.slice(4)
}

export function randomToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    return (
        "ntc_" +
        btoa(String.fromCharCode(...bytes))
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "")
    )
}

export async function sha256(text: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}
