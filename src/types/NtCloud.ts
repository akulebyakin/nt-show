export interface NtMediaFile {
    path: string
    size: number
    /** time of the last change, in ms */
    modified: number
}

export interface NtMediaTransfer {
    url: string
    token: string
    sha: string
    path: string
}

/** a file for the "NT Cloud" folder of the media library */
export interface NtLibraryTransfer {
    url: string
    token: string
    sha: string
    name: string
    churchId: string
    type: "media" | "audio"
    /** a folder inside, "" for none */
    subfolder: string
    /** the same file elsewhere on this computer: it does not have to be loaded */
    source?: string
}

export interface NtLibraryResult extends NtMediaResult {
    /** the "NT Cloud" folder for this type of files */
    folder?: string
    file?: NtMediaFile
}

export interface NtMediaResult {
    ok: boolean
    size?: number
    error?: string
    /** HTTP status; 507: the disk is full */
    status?: number
}

/** downloaded files on this computer */
export interface NtMediaStatus {
    folder: string
    size: number
    count: number
}

export interface NtMediaProgress {
    sha: string
    direction: "up" | "down"
    done: number
    total: number
}
