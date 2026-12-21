import { get } from "svelte/store"
import { beforeEach, describe, expect, it } from "vitest"
import { countChange, countFile, countKinds, filesSettled, loadSyncStats, ntCloudSyncStats, startSync, stopSyncStats, syncReconciled, totalCounts } from "./syncStats"

// the tests run without a browser
const storage = new Map<string, string>()
;(globalThis as any).localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value)
}

describe("NT Cloud sync stats", () => {
    beforeEach(() => {
        storage.clear()
        loadSyncStats("church")
    })

    it("counts the catching up and the live changes apart", () => {
        startSync(1000)
        countChange("in", "show", "a")
        countChange("in", "show", "a")
        countChange("out", "project", "p")
        countFile("in")
        syncReconciled(true, 2000)
        // files are still loading: still catching up
        countFile("in")
        filesSettled(3500)
        countChange("in", "folder", "f")
        countFile("out")

        const stats = get(ntCloudSyncStats)!
        expect(stats.doneAt).toBe(3500)
        expect(stats.first).toEqual({
            changesIn: 2,
            changesOut: 1,
            recordsIn: ["show:a"],
            recordsOut: ["project:p"],
            filesIn: 2,
            filesOut: 0
        })
        expect(stats.live).toEqual({
            changesIn: 1,
            changesOut: 0,
            recordsIn: ["folder:f"],
            recordsOut: [],
            filesIn: 0,
            filesOut: 1
        })

        const total = totalCounts(stats)
        expect(total.changesIn).toBe(3)
        expect(countKinds([...total.recordsIn, ...total.recordsOut])).toEqual({
            show: 1,
            project: 1,
            folder: 1
        })
    })

    it("files settled before the documents does not end catching up", () => {
        startSync(1000)
        filesSettled(1500)
        expect(get(ntCloudSyncStats)!.doneAt).toBeUndefined()
        syncReconciled(false, 1800)
        expect(get(ntCloudSyncStats)!.doneAt).toBe(1800)
    })

    it("keeps the last sync after a restart", () => {
        startSync(1000)
        countChange("out", "show", "s")
        stopSyncStats()
        loadSyncStats("church")
        expect(get(ntCloudSyncStats)!.first.changesOut).toBe(1)
        loadSyncStats("other")
        expect(get(ntCloudSyncStats)).toBeNull()
    })
})
