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
