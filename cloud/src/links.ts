// Links that people copy from a file storage open a page about the file, not the file itself.

/** the address of the file itself for a Google Drive link; other links are returned as they are */
export function directLink(url: URL): URL {
    if (url.hostname !== "drive.google.com") return url
    const id = url.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)/)?.[1] || (/^\/(?:open|uc)$/.test(url.pathname) ? url.searchParams.get("id") : null)
    if (!id) return url

    const direct = new URL("https://drive.usercontent.google.com/download")
    direct.searchParams.set("id", id)
    direct.searchParams.set("export", "download")
    // without it a file over 100 MB answers with a page: "too large to be scanned for viruses"
    direct.searchParams.set("confirm", "t")
    const key = url.searchParams.get("resourcekey")
    if (key) direct.searchParams.set("resourcekey", key)
    return direct
}
