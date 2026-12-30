// NT Show: music that is started by a macro

import { get } from "svelte/store"
import { AudioPlayer } from "../../audio/audioPlayer"
import { getMusicKey } from "../../audio/musicPlayer"
import { audioChannelsData, playingAudio } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { getFileName, removeExtension } from "../helpers/media"
import { isMainLocked } from "../output/mainLock"
import { updateVolumeValues } from "./apiHelper"
import { DEFAULT_FADE_SECONDS, startFade } from "./fadeVolume"

export function getMusicName(path: string | undefined) {
    return path ? removeExtension(getFileName(path)) : ""
}

/** unlike "play_audio" this never pauses: a macro on a slide can run again while its music is playing */
export async function startMusic(path: string | undefined) {
    if (!path || isMainLocked()) return

    if (AudioPlayer.getPlaying(path)) {
        if (AudioPlayer.isPaused(path)) AudioPlayer.play(path)
        return
    }

    const started = await AudioPlayer.start(path, { name: getMusicName(path) }, { pauseIfPlaying: false })
    if (!started) newToast(`${translateText("nt.music_not_found")} ${getFileName(path)}`)
}

/** pause the music, or continue from the same place */
export function toggleMusic() {
    const key = getMusicKey()
    if (!key || isMainLocked()) return

    if (get(playingAudio)[key]?.paused) AudioPlayer.play(key)
    else AudioPlayer.pause(key)
}

export type FadeVolume = { volume?: number; seconds?: number; channelId?: string }

/** smoothly make a channel quieter or louder, the music keeps playing */
export function fadeVolume({ volume, seconds, channelId }: FadeVolume) {
    const id = channelId || "main"
    const from = get(audioChannelsData)[id]?.volume ?? 1
    startFade(id, from, Math.max(0, volume ?? 1), seconds ?? DEFAULT_FADE_SECONDS, (value) => updateVolumeValues({ volume: value, channelId: id }))
}
