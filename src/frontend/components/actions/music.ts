// NT Show: music that is started by a macro

import { AudioPlayer } from "../../audio/audioPlayer"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { getFileName, removeExtension } from "../helpers/media"
import { isMainLocked } from "../output/mainLock"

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
