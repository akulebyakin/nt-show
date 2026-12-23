// What the remote shows. Chosen once per phone and remembered.
import { writable, type Writable } from "svelte/store"

export type BlockId = "live" | "neighbours" | "list"
export type ButtonId = "previous" | "next" | "clear" | "clear_background" | "clear_overlays" | "clear_all" | "item_previous" | "item_next"

export const BLOCKS: { id: BlockId; name: string }[] = [
    { id: "live", name: "Что на экране" },
    { id: "neighbours", name: "Предыдущий и следующий слайд" },
    { id: "list", name: "Список всех слайдов" }
]
/** in the order they stand on the remote */
export const BUTTONS: { id: ButtonId; name: string }[] = [
    { id: "previous", name: "Назад" },
    { id: "next", name: "Далее" },
    { id: "clear", name: "Убрать с экрана (текст, затем фон)" },
    { id: "item_previous", name: "Предыдущая песня" },
    { id: "item_next", name: "Следующая песня" },
    { id: "clear_background", name: "Убрать фон" },
    { id: "clear_overlays", name: "Убрать оверлеи" },
    { id: "clear_all", name: "Убрать всё" }
]

export interface RemoteSettings {
    blocks: { [id in BlockId]: boolean }
    buttons: { [id in ButtonId]: boolean }
}
export const DEFAULTS: RemoteSettings = {
    blocks: { live: true, neighbours: false, list: true },
    buttons: { previous: true, next: true, clear: true, item_previous: false, item_next: false, clear_background: false, clear_overlays: false, clear_all: false }
}

function read(key: string): any {
    try {
        return JSON.parse(localStorage.getItem(key) || "null")
    } catch {
        return null
    }
}
function remember<T>(key: string, store: Writable<T>) {
    store.subscribe((value) => localStorage.setItem(key, JSON.stringify(value)))
    return store
}

const saved = read("remoteSettings")
export const remoteSettings = remember("remoteSettings", writable<RemoteSettings>({ blocks: { ...DEFAULTS.blocks, ...saved?.blocks }, buttons: { ...DEFAULTS.buttons, ...saved?.buttons } }))

/** the remote is only three big slides over the whole window */
export const threeSlides = remember("threeSlides", writable<boolean>(read("threeSlides") === true))

/** how the three slides stand in a wide window and in a tall one */
export type Arrangement = "row" | "column"
export const threeSlidesLayout = remember("threeSlidesLayout", writable<{ wide: Arrangement; tall: Arrangement }>({ wide: "row", tall: "column", ...read("threeSlidesLayout") }))

/** tapping a picture or a video in the "+" window: put it on the screen now, or add it to the service */
export const mediaAction = remember("mediaAction", writable<"screen" | "service">(read("mediaAction") === "service" ? "service" : "screen"))

/** what the list of files shows */
export type FileKind = "all" | "image" | "video" | "presentation" | "folders"
const kinds: FileKind[] = ["all", "image", "video", "presentation", "folders"]
export const fileKind = remember("fileKind", writable<FileKind>(kinds.includes(read("fileKind")) ? read("fileKind") : "all"))

/** the "Файлы" tab opens where it was left: files or music */
export const filesView = remember("filesView", writable<"files" | "music">(read("filesView") === "music" ? "music" : "files"))
