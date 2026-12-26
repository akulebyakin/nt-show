// Linux with Wayland: a program can't list screens and windows. The system shows its own
// "Share Screen" window instead, so it is opened only when the user presses a button.
import { get, writable } from "svelte/store"
import { Main } from "../../../../types/IPC/Main"
import { requestMain } from "../../../IPC/main"
import { translateText } from "../../../utils/language"

export interface PickedScreen {
    id: string
    name: string
}

// the user can take their time in the system window
const PICK_TIMEOUT = 10 * 60 * 1000

/** Chosen since NT Show started. The system does not keep the ids after a restart. */
export const pickedScreens = writable<PickedScreen[]>([])
export const pickingScreen = writable(false)

export async function pickScreen(): Promise<PickedScreen | null> {
    if (get(pickingScreen)) return null
    pickingScreen.set(true)

    try {
        const source = (await requestMain(Main.PICK_SCREEN, undefined, undefined, PICK_TIMEOUT))?.[0]
        if (!source) return null

        const existing = get(pickedScreens).find((a) => a.id === source.id)
        if (existing) return existing

        // the system often gives no name
        const screen = { id: source.id, name: source.name || `${translateText("items.screen")} ${get(pickedScreens).length + 1}` }
        pickedScreens.update((a) => [...a, screen])
        return screen
    } finally {
        pickingScreen.set(false)
    }
}
