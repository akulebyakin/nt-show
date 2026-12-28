import { get } from "svelte/store"
import { ToMain } from "../../types/IPC/ToMain"
import { Main } from "../../types/IPC/Main"
import type { ProjectShowRef } from "../../types/Projects"
import { history } from "../components/helpers/history"
import { requestMain } from "../IPC/main"
import { mainResponses } from "../IPC/responsesMain"
import { loadShows } from "../components/helpers/setShow"
import { outputs, projects, showsCache } from "../stores"
import { findLayout } from "./churchPlanningSongs"
import { getProviderItemLink } from "./providerItemLinks"

// signing in happens in the browser and can take a while
const SIGN_IN_TIMEOUT = 11 * 60 * 1000

export function isShowOnScreen(showId: string) {
    return Object.values(get(outputs)).some((output) => output.out?.slide?.id === showId)
}

/** null: could not search */
export async function searchChurchPlanning(query: string) {
    return (await requestMain(Main.CHURCH_PLANNING_SEARCH, { query }, undefined, SIGN_IN_TIMEOUT)) ?? null
}

/** `projectId`: the playlist to add the songs to, null for the library only */
export async function importChurchPlanningSongs(ids: number[], projectId: string | null) {
    const shows = await requestMain(Main.CHURCH_PLANNING_SONGS, { ids }, undefined, SIGN_IN_TIMEOUT)
    if (!shows?.length) return false

    // the importer changes the shows
    const songs = shows.map(({ id, settings }) => ({ id, layout: settings.activeLayout }))
    // the same way as a whole service, so that known songs are updated, not copied
    await mainResponses[ToMain.PROVIDER_PROJECTS]({ providerId: "churchplanning", categoryName: "Church Planning", shows, projects: [] })

    const project = projectId ? get(projects)[projectId] : null
    if (project) {
        const added = songs.map(({ id, layout }) => ({ id: getProviderItemLink("churchplanning", id)?.showId || id, layout }))
        history({ id: "UPDATE", newData: { key: "shows", data: [...(project.shows || []), ...added] }, oldData: { id: projectId }, location: { page: "show", id: "project_ref" } })
    }
    return true
}

/** An older song has its own arrangements: take the one that is the closest to the plan */
export async function chooseLayouts(projectIds: string[]) {
    for (const projectId of projectIds) {
        const items = get(projects)[projectId]?.shows || []
        const planned = items.filter((a) => a.providerSongId && a.id !== a.providerSongId)
        await loadShows(planned.map((a) => a.id))

        const layouts = new Map<ProjectShowRef, string>()
        planned.forEach((item) => {
            const show = get(showsCache)[item.id]
            if (!show || (item.layout && show.layouts?.[item.layout])) return
            layouts.set(item, findLayout(show, item.plan) || show.settings?.activeLayout || "")
        })
        if (!layouts.size) continue

        projects.update((a) => {
            a[projectId].shows = a[projectId].shows.map((item) => (layouts.has(item) ? { ...item, layout: layouts.get(item) } : item))
            return a
        })
    }
}
