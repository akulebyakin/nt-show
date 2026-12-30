import { get } from "svelte/store"
import { ToMain } from "../../types/IPC/ToMain"
import { Main } from "../../types/IPC/Main"
import type { ChurchPlanningSongChoice } from "../../types/ChurchPlanning"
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

/** The next services with their songs. Never opens the browser */
export async function getUpcomingServices() {
    return (await requestMain(Main.CHURCH_PLANNING_UPCOMING, undefined, undefined, SIGN_IN_TIMEOUT)) ?? []
}

/** `projectId`: the playlist to add the songs to, null for the library only */
export async function importChurchPlanningSongs(chosen: ChurchPlanningSongChoice[], projectId: string | null) {
    const imported = await requestMain(Main.CHURCH_PLANNING_SONGS, { songs: chosen }, undefined, SIGN_IN_TIMEOUT)
    if (!imported?.length) return false

    const shows = imported.map((a) => a.show)
    // the importer changes the shows
    const songs = imported.map(({ show, layout, plan }) => ({ id: show.id, item: { layout, ...(plan ? { providerSongId: show.id } : {}), ...(plan?.length ? { plan } : {}) } }))
    // the same way as a whole service, so that known songs are updated, not copied
    await mainResponses[ToMain.PROVIDER_PROJECTS]({ providerId: "churchplanning", categoryName: "Church Planning", shows, projects: [] })

    const project = projectId ? get(projects)[projectId] : null
    if (projectId && project) {
        const added = songs.map(({ id, item }) => ({ id: getProviderItemLink("churchplanning", id)?.showId || id, ...item }))
        history({ id: "UPDATE", newData: { key: "shows", data: [...(project.shows || []), ...added] }, oldData: { id: projectId }, location: { page: "show", id: "project_ref" } })
        // a song that was here before has its own arrangements
        await chooseLayouts([projectId])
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
