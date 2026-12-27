import { get } from "svelte/store"
import { ToMain } from "../../types/IPC/ToMain"
import { Main } from "../../types/IPC/Main"
import { history } from "../components/helpers/history"
import { requestMain } from "../IPC/main"
import { mainResponses } from "../IPC/responsesMain"
import { outputs, projects } from "../stores"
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
