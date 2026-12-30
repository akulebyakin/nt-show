// NT Show: media inspector for sounds: markers, exact end, and a smooth end while a file is playing

import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { sortByName } from "../components/helpers/array"
import { getExtension, getMediaType } from "../components/helpers/media"
import { checkMarkers, resetMarkers } from "../components/media/inspector/mediaCues"
import { requestMain } from "../IPC/main"
import { media, playingAudio } from "../stores"
import { AudioAnalyser } from "./audioAnalyser"
import { AudioPlayer } from "./audioPlayer"

const INTERVAL = 100

let timer: NodeJS.Timeout | null = null
const fadingOut = new Set<string>()

export function startAudioCues() {
    if (!timer) timer = setInterval(check, INTERVAL)
}

/** a new start: the sound is loud again, and markers at the start work again */
export function resetAudioCues(id: string) {
    fadingOut.delete(id)
    resetMarkers(AudioPlayer.getPath(id))
}

function check() {
    const playing = Object.entries(get(playingAudio)).filter(([_, a]) => !a.isMic && !a.paused && a.audio)
    if (!playing.length) {
        if (timer) clearInterval(timer)
        timer = null
        return
    }

    playing.forEach(([id, { audio }]) => {
        const path = AudioPlayer.getPath(id)
        const options = get(media)[path] || {}
        checkMarkers(path, audio.currentTime, AudioPlayer.getStartTime(path))

        if (!Number.isFinite(audio.duration)) return
        const end = AudioPlayer.getEndTime(path, audio.duration)

        if (options.fadeOut && !options.loop) {
            const remaining = (end - audio.currentTime) / (audio.playbackRate || 1)
            const isFading = fadingOut.has(id)
            if (remaining <= options.fadeOut && !isFading) {
                fadingOut.add(id)
                AudioAnalyser.fadeCue(id, 0, Math.max(0, remaining))
            } else if (remaining > options.fadeOut && isFading) {
                // moved back with the slider
                fadingOut.delete(id)
                AudioAnalyser.fadeCue(id, 1, 0.1)
            }
        } else if (fadingOut.delete(id)) AudioAnalyser.fadeCue(id, 1, 0.1)

        if (options.toTime && audio.currentTime >= end) AudioPlayer.checkIfEnding(id)
    })
}

/** the file after this one in the same folder, like in the list */
export async function playNextInFolder(path: string) {
    const separator = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"))
    if (path.startsWith("http") || separator < 1) return

    const content = (await requestMain(Main.READ_FOLDER, { path: path.slice(0, separator) })) || {}
    const files = sortByName(Object.values(content).filter((a) => !a.isFolder && getMediaType(getExtension(a.name)) === "audio"))
    const next = files[files.findIndex((a) => a.path === path) + 1]
    // somebody might have started something else in the meantime
    if (!next || next.path === path || AudioPlayer.getAllPlaying().length) return

    AudioPlayer.start(next.path, { name: next.name })
}
