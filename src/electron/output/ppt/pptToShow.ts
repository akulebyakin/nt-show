import { createHash } from "crypto"
import { XMLParser } from "fast-xml-parser"
import { createReadStream, renameSync } from "fs"
import path from "path"
import { toApp } from "../.."
import { MAIN } from "../../../types/Channels"
import { decompressZipStream } from "../../data/zip"
import { createFolder, doesPathExist, getDataFolderPath, sanitizeFileName } from "../../utils/files"
import { getFixedPictureName } from "../../utils/pictureExtension"

// Extract .pptx contents (zip) and convert XML files to JSON
// Media and fonts are streamed directly to disk to avoid OOM with large embedded videos.
export async function pptToShow(filePath: string) {
    try {
        console.info("Starting PPT importing...")
        const rawName = path.basename(filePath, path.extname(filePath))
        const fileName = sanitizeFileName(rawName)
        const importsFolder = getDataFolderPath("imports", "PowerPoint")
        let contentPath = path.join(importsFolder, fileName)
        // another presentation with the same name would replace the pictures of the first one
        if (doesPathExist(contentPath)) contentPath += ` ${await getFileHash(filePath)}`
        const contentFolder = createFolder(contentPath)

        // Decompress with streaming: media/fonts go directly to disk, XML/other files buffered in memory
        const entries = await decompressZipStream(filePath, true, {
            getOutputPath: (fileName: string) => {
                if (fileName.startsWith("ppt/media/") || fileName.startsWith("ppt/fonts/")) {
                    const mediaName = path.basename(fileName)
                    return path.join(contentFolder, mediaName)
                }
                return undefined
            }
        })

        const json: any = {}
        const contentPaths: { [key: string]: string } = {}

        // Process entries sequentially to avoid flooding the event loop / CPU with many
        // concurrent xml2js parses for large presentations.
        for (const entry of entries) {
            const entryName = entry.name

            // media and fonts: already written to disk, just store the path reference
            if (entryName.startsWith("ppt/media/") || entryName.startsWith("ppt/fonts/")) {
                // content is the file path when written to disk
                contentPaths[entryName] = entryName.startsWith("ppt/media/") ? fixPictureName(entry.content as string) : (entry.content as string)
                continue
            }

            // XML files (and rels) -> parse to JSON using xml2js
            if (entryName.endsWith(".xml") || entryName.endsWith(".rels")) {
                const xmlText = typeof entry.content === "string" ? entry.content : entry.content.toString("utf8")
                try {
                    const options = {
                        ignoreAttributes: false,
                        attributeNamePrefix: "",
                        preserveOrder: true,
                        allowBooleanAttributes: true,
                        ignoreDeclaration: true,
                        trimValues: false,
                        // keep text as is (e.g. "007" should not become 7)
                        parseTagValue: false
                    }
                    const parser = new XMLParser(options)
                    const output = parser.parse(xmlText)

                    json[entryName] = output
                } catch (err: any) {
                    console.error("Failed to parse XML for", entryName, err)
                    // fallback to raw xml text so caller still has the data
                    json[entryName] = xmlText
                }
                continue
            }

            // other files (binary or text) - store raw buffer
            json[entryName] = entry.content
        }

        json.contentPaths = contentPaths

        return json
    } catch (err) {
        console.error("PPT convertion failed for", filePath, err)

        if (err.message.includes("Invalid or unsupported zip format")) {
            toApp(MAIN, { channel: "ALERT", data: "Invalid format" })
        }

        return null
    }
}

function fixPictureName(filePath: string) {
    const name = getFixedPictureName(filePath)
    if (!name) return filePath

    const newPath = path.join(path.dirname(filePath), name)
    try {
        renameSync(filePath, newPath)
        return newPath
    } catch (err) {
        console.error("Could not rename picture:", err)
        return filePath
    }
}

async function getFileHash(filePath: string) {
    const hash = createHash("sha1")
    for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer)
    return hash.digest("hex").slice(0, 8)
}
