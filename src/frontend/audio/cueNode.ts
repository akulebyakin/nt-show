// NT Show: the sound of one file before its volume: the volume and output of each channel, and a smooth start and end.
// It is separate from the volume, so changing the volume never breaks a fade.

import type { MediaChannel } from "../../types/Main"
import { getChannelMap, MAX_CHANNELS } from "../components/media/inspector/playback"

export class CueNode {
    readonly input: GainNode
    readonly output: GainNode
    private channelNodes: AudioNode[] = []

    constructor(private context: AudioContext) {
        this.input = context.createGain()
        this.output = context.createGain()
        this.input.connect(this.output)
    }

    setChannels(channels: MediaChannel[] | undefined, count: number) {
        this.input.disconnect()
        this.channelNodes.forEach((node) => node.disconnect())
        this.channelNodes = []

        const map = getChannelMap(channels, Math.max(2, Math.min(MAX_CHANNELS, count)))
        // a mono file has to be heard on both sides
        this.input.channelCount = map?.length || 2
        this.input.channelCountMode = map ? "explicit" : "max"
        if (!map) {
            this.input.connect(this.output)
            return
        }

        const splitter = this.context.createChannelSplitter(map.length)
        const merger = this.context.createChannelMerger(Math.max(2, ...map.map((a) => a.to + 1)))
        this.channelNodes = [splitter, merger]
        map.forEach(({ gain, to }, i) => {
            const node = this.context.createGain()
            node.gain.value = gain
            splitter.connect(node, i)
            node.connect(merger, 0, to)
            this.channelNodes.push(node)
        })
        this.input.connect(splitter)
        merger.connect(this.output)
    }

    /** @param from starts at the current level when not set */
    fade(to: number, seconds: number, from?: number) {
        const gain = this.output.gain
        const now = this.context.currentTime
        const start = from ?? gain.value
        gain.cancelScheduledValues(now)
        gain.setValueAtTime(seconds > 0 ? start : to, now)
        if (seconds > 0) gain.linearRampToValueAtTime(to, now + seconds)
    }

    dispose() {
        this.input.disconnect()
        this.output.disconnect()
        this.channelNodes.forEach((node) => node.disconnect())
    }
}
