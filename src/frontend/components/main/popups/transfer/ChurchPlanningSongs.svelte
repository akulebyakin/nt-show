<script lang="ts">
    // Choose songs from the next services or the whole Church Planning library. Signs in first if needed.
    import { onDestroy, onMount } from "svelte"
    import type { ChurchPlanningSongChoice, ChurchPlanningUpcomingService } from "../../../../../types/ChurchPlanning"
    import { activePopup } from "../../../../stores"
    import { getUpcomingServices, importChurchPlanningSongs, searchChurchPlanning } from "../../../../utils/churchPlanning"
    import { translateText } from "../../../../utils/language"
    import T from "../../../helpers/T.svelte"
    import { getAppLocale } from "../../../helpers/time"
    import MaterialButton from "../../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../../inputs/MaterialTextInput.svelte"
    import Loader from "../../Loader.svelte"

    /** the playlist that gets the songs, null for the library only */
    export let projectId: string | null

    let songs: { id: number; title: string; artist: string }[] = []
    let services: ChurchPlanningUpcomingService[] = []
    let query = ""
    // in the order they were chosen
    let selected: ChurchPlanningSongChoice[] = []
    let loading = true
    let importing = false

    onMount(async () => {
        // everything appears at once, so that the list does not jump under the mouse
        await search("", async () => (services = await getUpcomingServices()))
    })

    let latest = 0
    async function search(newQuery: string, andThen?: () => Promise<unknown>) {
        const current = ++latest
        loading = true
        const found = await searchChurchPlanning(newQuery)
        if (found && andThen) await andThen()
        // an older search can answer later
        if (current !== latest) return
        songs = found || []
        query = newQuery.trim()
        loading = false
    }

    let typing: NodeJS.Timeout | null = null
    function type(newQuery: string) {
        if (typing) clearTimeout(typing)
        typing = setTimeout(() => search(newQuery), 300)
    }
    onDestroy(() => {
        if (typing) clearTimeout(typing)
        latest++
    })

    $: selectedIds = new Set(selected.map((a) => a.id))

    /** A song of a service comes with the arrangement of that service */
    function toggle({ id, arrangementId }: ChurchPlanningSongChoice) {
        selected = selectedIds.has(id) ? selected.filter((a) => a.id !== id) : [...selected, { id, arrangementId }]
    }

    function toggleService(service: ChurchPlanningUpcomingService) {
        const others = selected.filter((a) => !service.songs.some(({ id }) => id === a.id))
        const isChosen = service.songs.every(({ id }) => selectedIds.has(id))
        selected = isChosen ? others : [...others, ...service.songs.map(({ id, arrangementId }) => ({ id, arrangementId }))]
    }

    function getDate({ date, startTime }: ChurchPlanningUpcomingService) {
        const day = new Date(`${date}T00:00`).toLocaleDateString(getAppLocale(), { weekday: "long", day: "numeric", month: "long" })
        return [day.charAt(0).toUpperCase() + day.slice(1), startTime.slice(0, 5)].filter(Boolean).join(", ")
    }

    async function add() {
        importing = true
        const done = await importChurchPlanningSongs(selected, projectId)
        importing = false
        if (done && $activePopup === "import") activePopup.set(null)
    }
</script>

<MaterialTextInput label="main.search" value="" on:input={(e) => type(e.detail)} autofocus />

<div class="songs">
    {#if loading}
        <div class="message"><Loader /></div>
    {:else if !songs.length && (query || !services.length)}
        <div class="message"><T id="nt.music_not_found_search" /></div>
    {:else}
        {#if services.length && !query}
            <p class="title"><T id="nt.church_planning_upcoming" /></p>
            <div class="services">
                {#each services as service (service.id)}
                    <div class="service">
                        <button class="header" title={translateText("nt.church_planning_choose_all")} aria-pressed={service.songs.every((a) => selectedIds.has(a.id))} on:click={() => toggleService(service)}>
                            <b>{getDate(service)}</b>
                            <span class="artist">{service.title}</span>
                        </button>
                        {#each service.songs as song (song.id)}
                            <button class:active={selectedIds.has(song.id)} aria-pressed={selectedIds.has(song.id)} on:click={() => toggle(song)}>{song.title}</button>
                        {/each}
                    </div>
                {/each}
            </div>
            <p class="title"><T id="nt.church_planning_library" /></p>
        {/if}
        {#each songs as song (song.id)}
            <button class:active={selectedIds.has(song.id)} aria-pressed={selectedIds.has(song.id)} on:click={() => toggle({ id: song.id })}>
                <span>{song.title}</span>
                <span class="artist">{song.artist}</span>
            </button>
        {/each}
    {/if}
</div>

<MaterialButton variant="contained" icon="import" disabled={!selected.length || importing} on:click={add}>
    <T id="nt.church_planning_add" />
    {selected.length || ""}
</MaterialButton>

<style>
    .songs {
        display: flex;
        flex-direction: column;
        gap: 4px;
        height: min(560px, 55vh);
        margin: 10px 0;
        overflow-y: auto;
    }
    .message {
        margin: auto;
        opacity: 0.6;
    }

    .title {
        flex-shrink: 0;
        margin: 8px 0 2px;
        font-size: 0.85em;
        color: var(--text-muted);
    }
    .title:first-child {
        margin-top: 0;
    }

    .services {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
        gap: 8px;
    }
    .service {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        padding: 6px;
        background-color: var(--primary-darkest);
        border-radius: var(--radius);
    }
    .service button {
        padding: 7px 10px;
    }
    .service .header {
        flex-direction: column;
        gap: 2px;
        background-color: transparent;
        border-color: transparent;
    }
    .service .header:hover {
        background-color: var(--hover);
    }

    button {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;

        font-family: inherit;
        font-size: 0.9em;
        text-align: start;

        color: var(--text);
        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: var(--radius);
        cursor: pointer;
    }
    button:hover {
        background-color: var(--primary-lighter);
    }
    button.active {
        border-color: var(--secondary);
        box-shadow: inset 0 0 0 1px var(--secondary);
    }
    .artist {
        opacity: 0.6;
    }
</style>
