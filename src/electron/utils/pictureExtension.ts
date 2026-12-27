import fs from "fs"
import path from "path"
import { audioExtensions, imageExtensions, videoExtensions } from "../data/media"

// Pictures pasted from a web page can get the end of its address instead of an extension ("image5.fna&_nc_gid=8v0f").
// Without a known extension they have no thumbnail and are not sent to the cloud, so the type is read from the file itself.

function readPictureType(filePath: string): string {
    const head = Buffer.alloc(12)
    try {
        const file = fs.openSync(filePath, "r")
        fs.readSync(file, head, 0, head.length, 0)
        fs.closeSync(file)
    } catch {
        return ""
    }

    const text = head.toString("latin1")
    if (text.startsWith("\xff\xd8\xff")) return "jpg"
    if (text.startsWith("\x89PNG")) return "png"
    if (text.startsWith("GIF8")) return "gif"
    if (text.startsWith("RIFF") && text.slice(8, 12) === "WEBP") return "webp"
    return ""
}

const isKnown = (filePath: string) => [...imageExtensions, ...videoExtensions, ...audioExtensions].includes(path.extname(filePath).slice(1).toLowerCase())

/** a file name with the right extension, or "" when the name is fine or it's not a picture */
export function getFixedPictureName(filePath: string): string {
    if (isKnown(filePath)) return ""
    const type = readPictureType(filePath)
    if (!type) return ""

    // "Song 27.12.2026_image5.fna&_nc_gid=8v0f" -> "Song 27.12.2026_image5.jpg"
    const name = path.basename(filePath)
    const stem = name.replace(/\.[^.]*$/, "").replace(/[<>:"/\\|?*&=%#]+/g, "_")
    return `${stem || "image"}.${type}`
}
