<script lang="ts">
    import { translate } from "../../util/helpers"
    import { activeTab, createShow, dictionary, projectsOpened } from "../../util/stores"
    import EditPage from "./EditPage.svelte"
    import MediaPage from "./MediaPage.svelte"
    import PlaylistPage from "./PlaylistPage.svelte"
    import RemotePage from "./RemotePage.svelte"
    import TimersPage from "./TimersPage.svelte"

    // pages inside the playlist tab, the last one is opened again when returning to the tab
    const PLAYLIST_PAGES = ["project", "shows", "scripture"]
    const OTHER_PAGES = ["edit", "media", "timers"]

    let playlistPage = "project"
    $: if (PLAYLIST_PAGES.includes($activeTab)) playlistPage = $activeTab

    // anything else ("show", "slide", "lyrics") is the remote itself
    $: page = PLAYLIST_PAGES.includes($activeTab) ? "playlist" : OTHER_PAGES.includes($activeTab) ? $activeTab : "remote"

    $: tabs = [
        { id: "remote", name: translate("nt.remote_control", $dictionary) },
        { id: "playlist", name: translate("nt.remote_playlist", $dictionary) },
        { id: "edit", name: translate("nt.remote_edit", $dictionary) },
        { id: "media", name: translate("nt.remote_media", $dictionary) },
        { id: "timers", name: translate("nt.remote_timers", $dictionary) }
    ]

    function openTab(id: string) {
        if (id === "remote") activeTab.set("show")
        else if (id !== "playlist") activeTab.set(id)
        else if (page !== "playlist") activeTab.set(playlistPage)
        // clicked when already open
        else if (playlistPage === "project") projectsOpened.set(!$projectsOpened)
        else if (playlistPage === "shows") document.querySelector<HTMLInputElement>("#showSearch")?.focus()
        else scriptureOpened++
    }

    // opens the list of books again
    let scriptureOpened = 0
</script>

<section class="phone" inert={$createShow ? true : undefined}>
    <div class="page">
        {#if page === "remote"}
            <RemotePage />
        {:else if page === "playlist"}
            {#key scriptureOpened}
                <PlaylistPage page={playlistPage} />
            {/key}
        {:else if page === "edit"}
            <EditPage />
        {:else if page === "media"}
            <MediaPage />
        {:else}
            <TimersPage />
        {/if}
    </div>

    <nav>
        {#each tabs as tab}
            <button id="tab_{tab.id}" class:active={page === tab.id} aria-current={page === tab.id ? "page" : undefined} on:click={() => openTab(tab.id)}>{tab.name}</button>
        {/each}
    </nav>
</section>

<style>
    .phone {
        --phone-bg: #141416;
        --phone-bar: #1a1a1d;
        --phone-line: #2e2e33;
        --phone-control: #24242a;
        --phone-muted: #9a9aa3;
        --phone-live: #ff453a;

        display: flex;
        flex-direction: column;
        height: 100%;
        background-color: var(--phone-bg);
    }

    .page {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }

    nav {
        display: flex;
        background-color: var(--phone-bar);
        border-top: 1px solid var(--phone-line);
        touch-action: manipulation;
    }
    nav button {
        flex: 1;
        min-width: 0;
        min-height: 54px;
        padding: 0 2px;
        border: none;
        background: none;
        color: var(--phone-muted);
        font: inherit;
        font-size: 12px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    nav button.active {
        color: #8fb4ff;
        font-weight: 600;
    }

    @media (max-height: 480px) {
        nav button {
            min-height: 40px;
        }
    }
</style>
