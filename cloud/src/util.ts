// Small helpers shared by the Worker modules.

import type { Env } from "./index"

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

// INVITE CODES: limit wrong tries, so a code can't be guessed by trying them one after another
const MAX_CODE_FAILS = 10
const CODE_FAIL_WINDOW = 15 * 60 * 1000

/** false when this address (or Telegram user) gave too many wrong codes in the last 15 minutes */
export async function codeTryAllowed(env: Env, key: string) {
    const row = await env.DB.prepare("SELECT count FROM code_fails WHERE key = ? AND window_start > ?").bind(key, Date.now() - CODE_FAIL_WINDOW).first<{ count: number }>()
    return !row || row.count < MAX_CODE_FAILS
}

export async function codeFailed(env: Env, key: string) {
    const now = Date.now()
    const old = now - CODE_FAIL_WINDOW
    await env.DB.batch([
        env.DB.prepare("DELETE FROM code_fails WHERE window_start <= ? AND key != ?").bind(old, key),
        env.DB.prepare("INSERT INTO code_fails (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END, window_start = CASE WHEN window_start <= ? THEN ? ELSE window_start END").bind(key, now, old, old, now)
    ])
}

export function clientAddress(request: Request) {
    return "ip:" + (request.headers.get("cf-connecting-ip") || "unknown")
}
