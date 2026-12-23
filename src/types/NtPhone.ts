/** a file the phone app can put on the screen (see src/electron/utils/phoneFiles.ts) */
export interface NtPhoneFile {
    path: string
    name: string
    /** name of the folder it is in */
    folder: string
    type: "image" | "video" | "presentation"
    modified: number
    /** a presentation that already has its slides in NT Show */
    showId?: string
}

/** music the phone app can play (see src/frontend/utils/phoneMusic.ts) */
export interface NtPhoneMusic {
    /** everything there is, by name */
    songs: { path: string; name: string }[]
    /** paths, the newest first */
    recent: string[]
    playlists: { id: string; name: string; songs: { path: string; name: string }[] }[]
}

export interface NtPhoneMusicState {
    /** the output is locked on the computer: nothing can be changed */
    locked: boolean
    playing: {
        path: string
        name: string
        /** empty when the song was not started from a playlist */
        playlistId: string
        playlist: string
        index: number
        paused: boolean
        time: number
        duration: number
        speed: number
        volume: number
        loop: boolean
    } | null
}

export type NtPhoneMusicControl = { action: "play_file"; path: string } | { action: "play_playlist"; id: string; index?: number } | { action: "play" | "pause" | "stop" | "loop" | "next" | "previous" } | { action: "seek" | "speed" | "volume"; value: number }
