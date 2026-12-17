/** a folder of the media library that is watched for new files (Google Drive) */
export interface WatchedFolderStatus {
    path: string
    /** false: not found, for example because Google Drive was not started yet */
    found: boolean
    /** pictures, videos and audio */
    files: number
    /** files that are only in Google Drive until they are loaded to this computer */
    waiting: number
    error?: "disk"
}
