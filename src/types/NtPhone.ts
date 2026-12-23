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
