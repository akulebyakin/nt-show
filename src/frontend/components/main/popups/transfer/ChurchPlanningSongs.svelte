<script lang="ts">
    // Choose songs from the Church Planning library. Signs in first if needed.
    import { onDestroy, onMount } from "svelte"
    import { activePopup } from "../../../../stores"
    import { importChurchPlanningSongs, searchChurchPlanning } from "../../../../utils/churchPlanning"
    import T from "../../../helpers/T.svelte"
    import MaterialButton from "../../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../../inputs/MaterialTextInput.svelte"
    import Loader from "../../Loader.svelte"

    /** the playlist that gets the songs, null for the library only */
    export let projectId: string | null

    let songs: { id: number; title: string; artist: string }[] = []
    let selected: number[] = []
    let loading = true
    let importing = false

    onMount(() => search(""))

    let latest = 0
    async function search(query: string) {
        const current = ++latest
        loading = true
        const found = await searchChurchPlanning(query)
        // an older search can answer later
        if (current !== latest) return
        songs = found || []
        loading = false
    }

    let typing: NodeJS.Timeout | null = null
    function type(query: string) {
        if (typing) clearTimeout(typing)
        typing = setTimeout(() => search(query), 300)
    }
    onDestroy(() => {
        if (typing) clearTimeout(typing)
        latest++
    })

    function toggle(id: number) {
        selected = selected.includes(id) ? selected.filter((a) => a !== id) : [...selected, id]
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
    {:else if !songs.length}
        <div class="message"><T id="nt.music_not_found_search" /></div>
    {:else}
        {#each songs as song (song.id)}
            <button class:active={selected.includes(song.id)} aria-pressed={selected.includes(song.id)} on:click={() => toggle(song.id)}>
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
        height: 380px;
        margin: 10px 0;
        overflow-y: auto;
    }
    .message {
        margin: auto;
        opacity: 0.6;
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
        border-radius: 8px;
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
