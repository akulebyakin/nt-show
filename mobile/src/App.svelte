<script lang="ts">
    import { onMount } from "svelte"
    import AddSheet from "./components/AddSheet.svelte"
    import Connect from "./components/Connect.svelte"
    import Edit from "./components/Edit.svelte"
    import FilesPage from "./components/FilesPage.svelte"
    import MacrosSheet from "./components/MacrosSheet.svelte"
    import Opening from "./components/Opening.svelte"
    import Remote from "./components/Remote.svelte"
    import Service from "./components/Service.svelte"
    import Settings from "./components/Settings.svelte"
    import TabBar from "./components/TabBar.svelte"
    import ThreeSlides from "./components/ThreeSlides.svelte"
    import { setupBackButton, setupKeyboard, setupStatusBar } from "./lib/native"
    import { connect, openShow, outShow, presentationStarted, status } from "./lib/remote"
    import { threeSlides } from "./lib/settings"

    let tab: "remote" | "service" | "files" = "remote"
    let adding = false
    let addingMedia = false
    let settings = false
    let macros = false
    let menu = false
    let editing: string | null = null
    let everConnected = false
    $: if ($status === "connected") everConnected = true

    onMount(() => {
        setupStatusBar()
        setupKeyboard()
        setupBackButton(back)
        // previews and tests: ?host=192.168.0.27[:5510]
        const param = new URLSearchParams(location.search).get("host")
        if (param) {
            const [address, port] = param.split(":")
            connect(address, Number(port) || 5510, address)
        }
    })

    /** Android "Back": closes the editor or the sheet, then returns from the other tabs to the remote. */
    function back() {
        if (editing) editing = null
        else if (adding) adding = false
        else if (settings) settings = false
        else if (macros) macros = false
        else if (showApp && $threeSlides && menu) menu = false
        else if (showApp && $threeSlides) $threeSlides = false
        else if (showApp && tab !== "remote") tab = "remote"
        else return false
        return true
    }

    function add(media = false) {
        addingMedia = media
        adding = true
    }
    function openTab(name: typeof tab) {
        $threeSlides = false
        tab = name
    }

    // slides of a presentation went on the screen: show them
    $: if ($presentationStarted) showSlides()
    function showSlides() {
        adding = false
        tab = "remote"
    }

    // the slide being edited belongs to the song on screen or to the one open here
    $: editShow = editing && $outShow?.slides?.[editing] ? $outShow : $openShow

    // keep the remote on screen while the connection comes back by itself
    $: showApp = $status === "connected" || ($status === "lost" && everConnected)
</script>

{#if showApp}
    <div class="app">
        {#if $threeSlides}
            <ThreeSlides bind:menu on:service={() => openTab("service")} on:remote={() => openTab("remote")} on:edit={(e) => (editing = e.detail.slideId)} on:media={() => add(true)} on:settings={() => (settings = true)} on:macros={() => (macros = true)} />
        {:else}
            {#if tab === "remote"}
                <Remote on:service={() => (tab = "service")} on:edit={(e) => (editing = e.detail.slideId)} on:settings={() => (settings = true)} on:macros={() => (macros = true)} />
            {:else if tab === "files"}
                <FilesPage />
            {:else}
                <Service on:started={() => (tab = "remote")} />
            {/if}
            <TabBar bind:tab on:add={() => add()} />
        {/if}
        <Opening />
        {#if $status === "lost"}<div class="lost">Нет связи с Mac. Переподключаюсь…</div>{/if}
        {#if settings}<Settings on:close={() => (settings = false)} />{/if}
        {#if macros}<MacrosSheet on:close={() => (macros = false)} />{/if}
        {#if adding}<AddSheet kind={addingMedia ? "media" : "song"} on:close={() => (adding = false)} />{/if}
        {#if editing && editShow}<Edit show={editShow} slideId={editing} on:close={() => (editing = null)} />{/if}
    </div>
{:else}
    <Connect />
{/if}

<style>
    .app {
        position: absolute;
        inset: 0;
        overflow: hidden;
    }
    .lost {
        position: absolute;
        left: 16px;
        right: 16px;
        top: calc(var(--sat) + 6px);
        z-index: 30;
        padding: 10px 14px;
        border-radius: 12px;
        background: var(--live);
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        text-align: center;
    }
</style>
