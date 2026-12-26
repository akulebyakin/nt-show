// NT Show releases on GitHub: which one is newer than this app and which of its files fits this computer.

export interface ReleaseAsset {
    name: string
    size: number
    /** "sha256:<hex>", counted by GitHub when the file is uploaded */
    digest?: string | null
    browser_download_url: string
}

export interface Release {
    tag_name: string
    body?: string | null
    draft: boolean
    prerelease: boolean
    assets: ReleaseAsset[]
}

// only NT Show for computers (tags v1.2.3): the phone app (mobile-v…) and test builds have their own tags
const VERSION_TAG = /^v\d+\.\d+\.\d+(-[\w.]+)?$/

function parseVersion(version: string) {
    const [numbers, ...rest] = version.replace(/^v/, "").split("-")
    return { numbers: numbers.split(".").map((a) => Number(a) || 0), beta: rest.join("-") }
}

/** positive when a is newer than b; 0.2.0-beta.1 is older than 0.2.0 */
export function compareVersions(a: string, b: string) {
    const first = parseVersion(a)
    const second = parseVersion(b)

    for (let i = 0; i < 3; i++) {
        const difference = (first.numbers[i] || 0) - (second.numbers[i] || 0)
        if (difference) return difference
    }

    if (first.beta === second.beta) return 0
    if (!first.beta) return 1
    if (!second.beta) return -1
    return first.beta.localeCompare(second.beta, "en", { numeric: true })
}

/** the file an installed app updates itself from; package: how the app was installed on Linux */
export function getAssetPattern(platform: string, arch: string, linuxPackage: string) {
    if (platform === "darwin") return arch === "arm64" ? /arm64\.zip$/ : null
    if (platform === "win32") return arch === "x64" ? /x64\.exe$/ : null
    if (platform === "linux" && arch === "x64") return linuxPackage === "deb" ? /amd64\.deb$/ : /x86_64\.AppImage$/
    return null
}

/** the newest release after the current version that has a file for this computer */
export function findUpdate(releases: Release[], currentVersion: string, includeBeta: boolean, pattern: RegExp | null) {
    if (!pattern) return null

    const newer = releases.filter((a) => VERSION_TAG.test(a.tag_name) && !a.draft && (includeBeta || !a.prerelease) && compareVersions(a.tag_name, currentVersion) > 0).sort((a, b) => compareVersions(b.tag_name, a.tag_name))

    for (const release of newer) {
        const asset = release.assets.find((a) => pattern.test(a.name))
        if (asset) return { release, asset, version: release.tag_name.slice(1) }
    }

    return null
}
