// NT Show: control the lights in Lightkey from the main screen, slides and macros

import { get, writable } from "svelte/store"
import { uid } from "uid"
import { Main } from "../../../types/IPC/Main"
import { requestMain } from "../../IPC/main"
import { actions, special } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { getLightSettings, getSceneMessages, toLevel, type LightMessage, type LightScene, type LightSettings } from "./lightData"

const SCENE_ACTION = "light_scene"

// Lightkey never tells what is on, so this is only what NT Show has sent since it was opened
export const activeScenes = writable<string[]>([])
export const brightness = writable(1)
export const isBlackout = writable(false)

export function updateLightSettings(data: Partial<LightSettings>) {
    special.update((a) => ({
        ...a,
        lightkey: { ...(a.lightkey || {}), ...data }
    }))
}

async function send(messages: LightMessage[]) {
    const { host, port } = getLightSettings(get(special).lightkey)
    if (!host) {
        newToast("nt.light_not_connected")
        return false
    }

    const error = await requestMain(Main.LIGHTKEY_SEND, { host, port, messages })
    if (error) newToast(`${translateText("nt.light_error")} ${error}`)
    return !error
}

// SCENES

/** never toggles: a slide can be shown many times */
export async function runScene(id: string | undefined, isOn = true) {
    const settings = getLightSettings(get(special).lightkey)
    const scene = settings.scenes.find((a) => a.id === id)
    if (!scene) {
        newToast("nt.light_no_scene")
        return
    }

    const previous = get(activeScenes)
    const result = getSceneMessages(scene, isOn, settings, previous)
    // set right away, the next slide might come before the answer
    activeScenes.set(result.active)
    if (result.messages.length && !(await send(result.messages)) && get(activeScenes) === result.active) activeScenes.set(previous)
}

export function removeScene(id: string) {
    updateLightSettings({
        scenes: getLightSettings(get(special).lightkey).scenes.filter((a) => a.id !== id)
    })
    activeScenes.update((a) => a.filter((sceneId) => sceneId !== id))
}

export const getSceneName = (id: string | undefined, saved: any = get(special).lightkey) => getLightSettings(saved).scenes.find((a) => a.id === id)?.name || ""

// BRIGHTNESS

// a slider changes many times a second, only the latest value matters
const SEND_INTERVAL = 40
let sendTimeout: NodeJS.Timeout | null = null
let isWaiting = false

function sendLevel() {
    if (sendTimeout) {
        isWaiting = true
        return
    }

    send([
        {
            address: "/output/master",
            args: [get(isBlackout) ? 0 : get(brightness)]
        }
    ])
    sendTimeout = setTimeout(() => {
        sendTimeout = null
        if (!isWaiting) return
        isWaiting = false
        sendLevel()
    }, SEND_INTERVAL)
}

/** also ends the blackout */
export function setBrightness(value: any) {
    brightness.set(toLevel(value))
    isBlackout.set(false)
    sendLevel()
}

export function setBlackout(isOn = true) {
    isBlackout.set(isOn)
    sendLevel()
}

// MACROS

/** a macro can be dragged onto a slide and started from the phone */
export function createSceneMacro(scene: LightScene) {
    const exists = Object.values(get(actions)).some((a) => a.triggers?.length === 1 && a.triggers[0].startsWith(SCENE_ACTION) && a.actionValues?.[a.triggers[0]]?.id === scene.id && a.actionValues[a.triggers[0]].value !== false)
    if (exists) {
        newToast("nt.mode_macro_exists")
        return
    }

    const trigger = `${SCENE_ACTION}:${uid(5)}`
    actions.update((a) => ({
        ...a,
        [uid()]: {
            name: `${translateText("nt.light")}: ${scene.name}`,
            triggers: [trigger],
            actionValues: { [trigger]: { id: scene.id } }
        }
    }))
    newToast("nt.mode_macro_created")
}
