// Stores a media file in R2 under its SHA-256 without holding the whole file in memory.
//
// A Worker or Durable Object isolate has 128 MB of memory, shared by every church room it runs, so a big
// video must not be read into memory (reading it in chunks and joining them needed twice the file size).
// The file is hashed while it streams: small files (one part) are written at once; bigger ones go to a
// temporary key as a multipart upload (8 MiB in memory at a time) and are then moved to their real key,
// which is only known once the whole file has been hashed. Hashing is CPU work (about 1 ms per MB), so it
// runs in the Durable Object (30 s of CPU per request), never in the Worker (10 ms on the free plan).

export const PART_SIZE = 8 * 1024 * 1024

// the messages also cross Durable Object RPC, where the error classes do not
export class MediaTooBig extends Error {
    constructor() {
        super("MediaTooBig: the file is too big")
    }
}
export class MediaEmpty extends Error {
    constructor() {
        super("MediaEmpty: the file is empty")
    }
}

export interface StoredMedia {
    sha: string
    size: number
    existed: boolean
}

interface StoreOptions {
    churchId: string
    name: string
    contentType: string
    by: string
    /** bytes; a bigger file is rejected with MediaTooBig while it streams */
    max: number
}

export function mediaKey(churchId: string, sha: string) {
    return `churches/${churchId}/media/${sha}`
}

export async function storeMedia(bucket: R2Bucket, source: ReadableStream<Uint8Array> | ArrayBuffer, options: StoreOptions): Promise<StoredMedia> {
    const meta = {
        httpMetadata: { contentType: options.contentType },
        customMetadata: {
            name: options.name.slice(0, 300),
            by: options.by.slice(0, 80)
        }
    }

    if (source instanceof ArrayBuffer) {
        if (source.byteLength > options.max) throw new MediaTooBig()
        if (!source.byteLength) throw new MediaEmpty()
        const sha = hex(await crypto.subtle.digest("SHA-256", source))
        return putOnce(bucket, mediaKey(options.churchId, sha), sha, source, meta)
    }

    const reader = source.getReader()
    const digest = new crypto.DigestStream("SHA-256")
    const hasher = digest.getWriter()
    let part = new Uint8Array(PART_SIZE)
    let filled = 0
    let size = 0
    let upload: R2MultipartUpload | null = null
    const parts: R2UploadedPart[] = []
    const tempKey = `churches/${options.churchId}/uploading/${crypto.randomUUID()}`

    try {
        for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            size += value.byteLength
            if (size > options.max) throw new MediaTooBig()
            await hasher.write(value)

            let at = 0
            while (at < value.byteLength) {
                const take = Math.min(PART_SIZE - filled, value.byteLength - at)
                part.set(value.subarray(at, at + take), filled)
                filled += take
                at += take
                if (filled < PART_SIZE) continue
                // R2 wants every part but the last to be the same size
                upload ??= await bucket.createMultipartUpload(tempKey, meta)
                parts.push(await upload.uploadPart(parts.length + 1, part))
                part = new Uint8Array(PART_SIZE)
                filled = 0
            }
        }
        if (!size) throw new MediaEmpty()
        await hasher.close()
        const sha = hex(await digest.digest)
        const key = mediaKey(options.churchId, sha)

        // the whole file fitted in one part: write it directly
        if (!upload) return await putOnce(bucket, key, sha, part.slice(0, filled), meta)

        if (filled) parts.push(await upload.uploadPart(parts.length + 1, part.subarray(0, filled)))
        await upload.complete(parts)
        upload = null
        try {
            return { sha, size, existed: await moveMedia(bucket, tempKey, key, sha, meta) }
        } finally {
            await bucket.delete(tempKey)
        }
    } catch (err) {
        await reader.cancel().catch(() => {})
        await hasher.abort().catch(() => {})
        if (upload) await upload.abort().catch(() => {})
        throw err
    }
}

/** SHA-256 of a stream, without holding it in memory */
export async function hashStream(stream: ReadableStream<Uint8Array>): Promise<string> {
    const digest = new crypto.DigestStream("SHA-256")
    await stream.pipeTo(digest)
    return hex(await digest.digest)
}

/** copies a temporary file to its real key; true when the file was there already. The caller deletes the temporary one. */
export async function moveMedia(bucket: R2Bucket, tempKey: string, key: string, sha: string, meta: R2PutOptions): Promise<boolean> {
    if (await bucket.head(key)) return true
    const temp = await bucket.get(tempKey)
    if (!temp) throw new Error("The uploaded file is gone")
    // R2 checks the content against sha256 again while it copies
    await bucket.put(key, temp.body.pipeThrough(new FixedLengthStream(temp.size)), { sha256: sha, ...meta })
    return false
}

async function putOnce(bucket: R2Bucket, key: string, sha: string, data: ArrayBuffer | Uint8Array, meta: R2PutOptions): Promise<StoredMedia> {
    const size = data.byteLength
    if (await bucket.head(key)) return { sha, size, existed: true }
    await bucket.put(key, data, { sha256: sha, ...meta })
    return { sha, size, existed: false }
}

function hex(digest: ArrayBuffer) {
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("")
}
