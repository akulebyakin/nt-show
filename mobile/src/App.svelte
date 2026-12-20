<script lang="ts">
    import { onMount } from "svelte"
    import AddSheet from "./components/AddSheet.svelte"
    import Connect from "./components/Connect.svelte"
    import Edit from "./components/Edit.svelte"
    import Remote from "./components/Remote.svelte"
    import Service from "./components/Service.svelte"
    import TabBar from "./components/TabBar.svelte"
    import { setupBackButton, setupKeyboard, setupStatusBar } from "./lib/native"
    import { connect, openShow, status } from "./lib/remote"

    let tab: "remote" | "service" = "remote"
    let adding = false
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

    /** Android "Back": closes the editor or the sheet, then returns from the service to the remote. */
    function back() {
        if (editing) editing = null
        else if (adding) adding = false
        else if (showApp && tab === "service") tab = "remote"
        else return false
        return true
    }

    // keep the remote on screen while the connection comes back by itself
    $: showApp = $status === "connected" || ($status === "lost" && everConnected)
</script>

{#if showApp}
    <div class="app">
        {#if tab === "remote"}
            <Remote on:service={() => (tab = "service")} on:edit={(e) => (editing = e.detail.slideId)} />
        {:else}
            <Service on:started={() => (tab = "remote")} />
        {/if}
        <TabBar bind:tab on:add={() => (adding = true)} />
        {#if $status === "lost"}<div class="lost">Нет связи с Mac. Переподключаюсь…</div>{/if}
        {#if adding}<AddSheet on:close={() => (adding = false)} />{/if}
        {#if editing && $openShow}<Edit show={$openShow} slideId={editing} on:close={() => (editing = null)} />{/if}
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
