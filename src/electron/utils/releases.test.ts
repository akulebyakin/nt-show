import { describe, expect, it } from "vitest"
import { compareVersions, findUpdate, getAssetPattern, type Release } from "./releases"

const MAC = "NTShow-arm64.zip"
const WINDOWS = "NTShow-x64.exe"

function release(tag: string, files: string[], extra: Partial<Release> = {}): Release {
    return { tag_name: tag, draft: false, prerelease: false, assets: files.map((name) => ({ name, size: 1, digest: "sha256:00", browser_download_url: `https://example.com/${tag}/${name}` })), ...extra }
}

const mac = getAssetPattern("darwin", "arm64", "")
const windows = getAssetPattern("win32", "x64", "")

describe("compareVersions", () => {
    it("compares numbers, not text", () => {
        expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0)
        expect(compareVersions("v0.2.0", "0.1.9")).toBeGreaterThan(0)
        expect(compareVersions("0.1.3", "0.1.3")).toBe(0)
    })

    it("puts a beta before its release", () => {
        expect(compareVersions("0.2.0-beta.1", "0.2.0")).toBeLessThan(0)
        expect(compareVersions("0.2.0-beta.10", "0.2.0-beta.2")).toBeGreaterThan(0)
    })
})

describe("findUpdate", () => {
    it("finds the newest release, whatever the order", () => {
        const found = findUpdate([release("v0.1.4", [MAC]), release("v0.1.5", ["NTShow-arm64.dmg", MAC]), release("v0.1.3", [MAC])], "0.1.3", false, mac)
        expect(found?.version).toBe("0.1.5")
        expect(found?.asset.name).toBe(MAC)
    })

    it("does not offer the same or an older version", () => {
        expect(findUpdate([release("v0.1.3", [MAC])], "0.1.3", false, mac)).toBeNull()
        expect(findUpdate([release("v0.1.3", [MAC])], "0.1.4", false, mac)).toBeNull()
    })

    it("skips the phone app, test builds and drafts", () => {
        expect(findUpdate([release("mobile-v0.3.1", [MAC]), release("preview", [MAC]), release("v0.1.5", [MAC], { draft: true })], "0.1.3", true, mac)).toBeNull()
    })

    it("offers a beta only when asked", () => {
        const beta = [release("v0.2.0-beta.1", [MAC], { prerelease: true })]
        expect(findUpdate(beta, "0.1.3", false, mac)).toBeNull()
        expect(findUpdate(beta, "0.1.3", true, mac)?.version).toBe("0.2.0-beta.1")
    })

    it("skips a release without a file for this computer", () => {
        const releases = [release("v0.1.5", [MAC]), release("v0.1.4", [MAC, WINDOWS])]
        expect(findUpdate(releases, "0.1.3", false, windows)?.version).toBe("0.1.4")
        expect(findUpdate(releases, "0.1.4", false, windows)).toBeNull()
    })

    it("picks the Linux file by the way the app was installed", () => {
        const releases = [release("v0.1.5", ["NTShow-amd64.deb", "NTShow-x86_64.AppImage"])]
        expect(findUpdate(releases, "0.1.4", false, getAssetPattern("linux", "x64", "deb"))?.asset.name).toBe("NTShow-amd64.deb")
        expect(findUpdate(releases, "0.1.4", false, getAssetPattern("linux", "x64", ""))?.asset.name).toBe("NTShow-x86_64.AppImage")
        expect(getAssetPattern("darwin", "x64", "")).toBeNull()
    })
})
