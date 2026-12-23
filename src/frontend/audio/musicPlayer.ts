// NT Show: choosing and controlling music, the same for the "Music" section of this computer and for the phone app

import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import { getMusicName, startMusic } from "../components/actions/music"
import { keysToID, sortByName } from "../components/helpers/array"
import { getExtension, getMediaType } from "../components/helpers/media"
import { updateStore } from "../components/helpers/update"
import { requestMain } from "../IPC/main"
import { activePlaylist, audioFolders, audioPlaylists, media, outLocked, playingAudio, special } from "../stores"
import { clearAudio } from "./audioFading"
import { AudioPlayer } from "./audioPlayer"
import { AudioPlaylist } from "./audioPlaylist"
import { addRecent, clampSpeed, clampTime, pickMusicKey } from "./musicControl"

export type Track = { path: string; name: string; index: number }

// folders inside the added folders are read too, but not without end
const FOLDER_DEPTH = 3

// WHAT IS PLAYING

/** key in playingAudio, empty when no music is on */
export function getMusicKey(): string {
    return pickMusicKey(get(playingAudio), get(activePlaylist)?.activeKey || "", (path) => AudioPlayer.getAudioType(path, AudioPlayer.getDurationSync(path)) === "effect")
}

function getPlaylistId(key: string): string {
    const active = get(activePlaylist)
    return key && active?.activeKey === key && get(audioPlaylists)[active.id] ? active.id : ""
}

export function getDuration(key: string) {
    const duration = AudioPlayer.getAudio(key)?.duration || 0
    // streams have no end
    return isFinite(duration) ? duration : 0
}

export function getMusicState() {
    const key = getMusicKey()
    const playing = get(playingAudio)[key]
    if (!key || !playing) return null

    const path = AudioPlayer.getPath(key)
    const options = get(media)[path] || {}
    const playlistId = getPlaylistId(key)
    const playlist = get(audioPlaylists)[playlistId]
    return {
        path,
        name: playing.name || getMusicName(path),
        playlistId,
        playlist: playlist?.name || "",
        index: playlist ? (playing.index ?? -1) : -1,
        paused: playing.paused !== false,
        time: AudioPlayer.getTime(key),
        duration: getDuration(key),
        speed: options.tempo ?? 1,
        volume: (playlist ? playlist.volume : options.volume) ?? 1,
        loop: !!options.loop
    }
}

// CONTROLS

export function seekMusic(key: string, time: number) {
    const path = AudioPlayer.getPath(key)
    AudioPlayer.setTime(key, clampTime(time, AudioPlayer.getStartTime(path), AudioPlayer.getEndTime(path, getDuration(key))))
}

export function setMusicSpeed(key: string, value: number) {
    value = clampSpeed(value)
    updateStore("media", { keys: [AudioPlayer.getPath(key), "tempo"], value })
    AudioPlayer.setTempo(key, value)
}

/** the volume of a playlist stays the same for all of its songs */
export function setMusicVolume(key: string, value: number) {
    value = Math.min(1, Math.max(0, Number(value.toFixed(2))))
    const playlistId = getPlaylistId(key)
    if (playlistId) {
        AudioPlaylist.update(playlistId, "volume", value)
        return
    }
    updateStore("media", { keys: [AudioPlayer.getPath(key), "volume"], value })
    AudioPlayer.updateVolume(key)
}

export function toggleMusicLoop(key: string) {
    const path = AudioPlayer.getPath(key)
    updateStore("media", { keys: [path, "loop"], value: !get(media)[path]?.loop })
}

export function stopMusic(key: string) {
    clearAudio(key, { clearPlaylist: true, commonClear: true })
}

// CHOOSE

export function playMusicFile(path: string) {
    if (get(outLocked)) return
    special.update((a) => ({ ...a, ntRecentMusic: addRecent(a.ntRecentMusic, path) }))
    startMusic(path)
}

/** the whole playlist, or one song of it (and the ones after it) */
export function playMusicPlaylist(playlistId: string, track?: { path: string; index: number }) {
    if (get(outLocked)) return

    const playingKey = AudioPlaylist.getPlayingKey()
    const isOn = get(activePlaylist)?.id === playlistId && get(playingAudio)[playingKey]
    // already on: only continue if it was paused
    if (isOn && (!track || playingKey === AudioPlayer.getKey(track.path, track.index))) AudioPlayer.play(playingKey)
    else AudioPlaylist.start(playlistId, track?.path, track?.index, { pauseIfPlaying: true })
}

// LISTS

export const toTracks = (paths: string[]): Track[] => paths.map((path, index) => ({ path, name: getMusicName(path), index }))

export function getPlaylists() {
    return sortByName(keysToID(get(audioPlaylists)))
}

export function getFavouriteMusic(): string[] {
    const files = get(media)
    return Object.keys(files).filter((path) => files[path]?.favourite && files[path]?.audio)
}

/** the audio files in the folders of the "Audio" tab */
export async function readMusicFolders(): Promise<string[]> {
    const paths = Object.values(get(audioFolders))
        .map((a) => a.path || "")
        .filter(Boolean)
    if (!paths.length) return []

    const content = (await requestMain(Main.READ_FOLDER, { path: paths, depth: FOLDER_DEPTH })) || {}
    return Object.values(content)
        .filter((a) => !a.isFolder && getMediaType(getExtension(a.name)) === "audio")
        .map((a) => a.path)
}
