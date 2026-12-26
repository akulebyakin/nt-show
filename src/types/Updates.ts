export interface AppUpdateState {
    /** "none": this is the newest version, "ready": downloaded, installs with a restart */
    status: "none" | "available" | "downloading" | "ready" | "error"
    version: string
    changelog: string
    /** percent, 100 while the downloaded file is being checked and unpacked */
    progress: number
    /** false: this copy of the app can't replace itself (unsigned test build, .rpm, run from the disk image), open the website instead */
    canInstall: boolean
    /** a downloaded update is also installed when the app is closed */
    installsOnClose: boolean
    error?: string
}
