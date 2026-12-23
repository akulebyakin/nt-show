import { describe, expect, it } from "vitest"
import { encodeMessage, parseBrowseLine, parseResolveLine } from "./lightkeyData"

describe("Lightkey messages", () => {
    it("encodes an address without values", () => {
        expect(encodeMessage({ address: "/abc" }).toString("latin1")).toBe("/abc\0\0\0\0,\0\0\0")
    })

    it("sends whole numbers as floats", () => {
        const data = encodeMessage({ address: "/output/master", args: [1] })
        expect(data.length % 4).toBe(0)
        expect(data.subarray(16, 20).toString("latin1")).toBe(",f\0\0")
        expect(data.readFloatBE(20)).toBe(1)
    })

    it("keeps names that are not in English", () => {
        const data = encodeMessage({ address: "/live/Зал/cue/Хвала/activate" })
        expect(data.length % 4).toBe(0)
        expect(data.toString("utf8").startsWith("/live/Зал/cue/Хвала/activate\0")).toBe(true)
    })
})

describe("search on macOS", () => {
    it("reads the names", () => {
        expect(parseBrowseLine("12:00:00.100  Add        2   4 local.               _osc._udp.           Lightkey on MacBook")).toBe("Lightkey on MacBook")
        expect(parseBrowseLine("Timestamp     A/R    Flags  if Domain               Service Type         Instance Name")).toBe(null)
        expect(parseBrowseLine("12:00:00.100  Rmv        0   4 local.               _osc._udp.           Lightkey")).toBe(null)
    })

    it("reads the computer and the port", () => {
        expect(parseResolveLine("12:00:00.200  Lightkey._osc._udp.local. can be reached at MacBook.local.:21600 (interface 4)")).toEqual({ host: "MacBook.local", port: 21600 })
        expect(parseResolveLine("Lookup Lightkey._osc._udp.local")).toBe(null)
    })
})
