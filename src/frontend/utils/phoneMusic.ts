// Music for the phone app: what can be played, what is playing, and its controls.

import { get } from "svelte/store"
import type { NtPhoneMusic, NtPhoneMusicControl, NtPhoneMusicState } from "../../types/NtPhone"
import { AudioPlayer } from "../audio/audioPlayer"
import { AudioPlaylist } from "../audio/audioPlaylist"
import { getFavouriteMusic, getMusicKey, getMusicState, getPlaylists, playMusicFile, playMusicPlaylist, readMusicFolders, seekMusic, setMusicSpeed, setMusicVolume, stopMusic, toggleMusicLoop, toTracks } from "../audio/musicPlayer"
import { sortByName } from "../components/helpers/array"
import { audioPlaylists, outLocked, special } from "../stores"
import { translateText } from "./language"

/** the last list sent to a phone: nothing outside of it can be played */
let known = new Set<string>()

export async function getPhoneMusic(): Promise<NtPhoneMusic> {
    const playlists = getPlaylists()
    const recent: string[] = get(special).ntRecentMusic || []
    const paths = new Set([...(await readMusicFolders()), ...getFavouriteMusic(), ...recent, ...playlists.flatMap((a) => a.songs || [])])
    known = paths

    const simple = (list: string[]) => toTracks(list).map(({ path, name }) => ({ path, name }))
    return {
        songs: sortByName(simple([...paths])),
        recent,
        playlists: playlists.map((a) => ({ id: a.id, name: a.name || translateText("main.unnamed"), songs: simple(a.songs || []) }))
    }
}

export function getPhoneMusicState(): NtPhoneMusicState {
    return { locked: !!get(outLocked), playing: getMusicState() }
}

export async function controlPhoneMusic(data: NtPhoneMusicControl) {
    if (!data || get(outLocked)) return

    if (data.action === "play_file") {
        const path = String(data.path || "")
        if (!known.has(path)) await getPhoneMusic()
        if (known.has(path)) playMusicFile(path)
        return
    }
    if (data.action === "play_playlist") {
        const songs = get(audioPlaylists)[data.id]?.songs
        if (!songs?.length) return
        const path = data.index === undefined ? "" : songs[data.index]
        playMusicPlaylist(data.id, path ? { path, index: data.index! } : undefined)
        return
    }

    const key = getMusicKey()
    if (!key) return

    if (data.action === "pause") AudioPlayer.pause(key)
    else if (data.action === "play") AudioPlayer.play(key)
    else if (data.action === "stop") stopMusic(key)
    else if (data.action === "loop") toggleMusicLoop(key)
    else if (data.action === "next") AudioPlaylist.next()
    else if (data.action === "previous") AudioPlaylist.previous()
    else if (typeof data.value === "number" && isFinite(data.value)) {
        if (data.action === "seek") seekMusic(key, data.value)
        else if (data.action === "speed") setMusicSpeed(key, data.value)
        else if (data.action === "volume") setMusicVolume(key, data.value)
    }
}
