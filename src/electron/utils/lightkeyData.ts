// NT Show: the parts of lightkey.ts that don't need the network

export type LightkeyMessage = { address: string; args?: (number | string)[] }

function encodeString(value: string) {
    const text = Buffer.from(value, "utf8")
    // always ends with a zero, the length is a multiple of 4
    return Buffer.concat([text, Buffer.alloc(4 - (text.length % 4))])
}

/** Numbers are always sent as floats: for Lightkey "1.0" is 100%, but a whole "1" could be 1 of 255 */
export function encodeMessage({ address, args = [] }: LightkeyMessage) {
    const values = args.map((arg) => {
        if (typeof arg === "string") return encodeString(arg)
        const buffer = Buffer.alloc(4)
        buffer.writeFloatBE(arg)
        return buffer
    })
    const types = args.map((arg) => (typeof arg === "string" ? "s" : "f")).join("")
    return Buffer.concat([encodeString(address), encodeString(`,${types}`), ...values])
}

// 12:00:00.100  Add        2   4 local.               _osc._udp.           Lightkey on MacBook
export function parseBrowseLine(line: string) {
    return line.match(/\sAdd\s.*?\s_osc\._udp\.\s+(.+?)\s*$/)?.[1] || null
}

// 12:00:00.200  Lightkey._osc._udp.local. can be reached at MacBook.local.:21600 (interface 4)
export function parseResolveLine(line: string) {
    const match = line.match(/can be reached at (\S+?)\.?:(\d+)/)
    return match ? { host: match[1], port: Number(match[2]) } : null
}
