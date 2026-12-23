// NT Show: show a message on the stage screens (and on the main screens only when asked to)

import { get } from "svelte/store"
import { uid } from "uid"
import { actions, outLocked, special, stageMessage } from "../../../stores"
import { newToast } from "../../../utils/common"
import { translateText } from "../../../utils/language"
import { clone } from "../../helpers/array"
import { createMessage, getDuration, getMessageName, type MessageOptions } from "./screenMessage"

const SHOW_ACTION = "show_stage_message"

let hideTimeout: NodeJS.Timeout | null = null

export function showStageMessage(data: MessageOptions) {
    const message = createMessage(data, uid(), Date.now())
    if (!message) return
    // locked outputs should not change
    if (get(outLocked)) message.main = false

    if (hideTimeout) clearTimeout(hideTimeout)
    const duration = getDuration(message)
    hideTimeout = duration === Infinity ? null : setTimeout(hideStageMessage, duration)
    stageMessage.set(message)
}

export function hideStageMessage() {
    if (hideTimeout) clearTimeout(hideTimeout)
    hideTimeout = null
    if (get(stageMessage)) stageMessage.set(null)
}

/** "clear all" clears the main screens, the stage keeps the message */
export function clearMainMessage() {
    const message = get(stageMessage)
    if (message?.main) stageMessage.set({ ...message, main: false })
}

// READY MESSAGES

const DEFAULTS: MessageOptions[] = [
    { text: "nt.message_default_finish", countdown: 0, seconds: 20 },
    { text: "nt.message_default_time_left", countdown: 300, seconds: 20 },
    { text: "nt.message_default_mic", countdown: 0, seconds: 10 }
]

export function getReadyMessages(saved: any = get(special).stageMessages): MessageOptions[] {
    if (Array.isArray(saved)) return saved
    return DEFAULTS.map((a) => ({ ...a, text: translateText(a.text) }))
}

export function addReadyMessage(message: MessageOptions) {
    const list = getReadyMessages().filter((a) => getMessageName(a) !== getMessageName(message))
    saveReadyMessages([...list, clone(message)])
}
export function removeReadyMessage(index: number) {
    saveReadyMessages(getReadyMessages().filter((_, i) => i !== index))
}
function saveReadyMessages(list: MessageOptions[]) {
    special.update((a) => ({ ...a, stageMessages: list }))
}

/** a macro can be dragged onto a slide and started from the phone */
export function createMessageMacro(message: MessageOptions) {
    const name = getMessageName(message)
    const exists = Object.values(get(actions)).some((a) => a.triggers?.length === 1 && a.triggers[0].startsWith(SHOW_ACTION) && a.name === name)
    if (exists) {
        newToast("nt.mode_macro_exists")
        return
    }

    const trigger = `${SHOW_ACTION}:${uid(5)}`
    actions.update((a) => ({ ...a, [uid()]: { name, triggers: [trigger], actionValues: { [trigger]: clone(message) } } }))
    newToast("nt.mode_macro_created")
}
