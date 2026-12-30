<script lang="ts">
    import { activePage, activeProfile, focusMode, profiles, settingsTab } from "../../stores"
    import { simpleMode } from "../../utils/simpleMode"
    import { isHiddenSetting } from "../../utils/simpleModeParts"
    import { settingsTabIcons, settingsTabs } from "../../values/tabs"
    import { clone } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"

    $: profile = $profiles[$activeProfile || ""]
    $: allowedTabs = profile ? clone(settingsTabs).filter((tabId) => profile.access.settings?.[tabId] !== "none") : clone(settingsTabs)
    $: activeTabs = $simpleMode ? allowedTabs.filter((tabId) => !isHiddenSetting(tabId)) : allowedTabs

    function keydown(e: KeyboardEvent) {
        if (e.target?.closest?.(".edit") || e.ctrlKey || e.metaKey) return

        let nextTab = -1
        let currentTabIndex = activeTabs.findIndex((tab) => tab === $settingsTab)

        if (e.key === "ArrowDown") {
            e.preventDefault()

            nextTab = Math.min(activeTabs.length - 1, currentTabIndex + 1)

            if ((currentTabIndex + 1 >= activeTabs.length || $settingsTab === "profiles") && !activeTabs.includes("profiles") && !$simpleMode) {
                settingsTab.set("profiles")
                return
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault()

            nextTab = Math.max(0, currentTabIndex - 1)
        }

        if (nextTab < 0) return
        settingsTab.set(activeTabs[nextTab] || "profiles")
    }
</script>

<svelte:window on:keydown={keydown} />

{#if $focusMode}
    <Button on:click={() => activePage.set("show")} center dark>
        <Icon id="back" right />
        <T id="actions.back" />
    </Button>
{/if}

<div class="main">
    {#each activeTabs as tab}
        <Button id="button" on:click={() => settingsTab.set(tab)} active={$settingsTab === tab} bold={false}>
            <Icon id={settingsTabIcons[tab] || tab} right white={$settingsTab === tab} />
            <p style="margin: 5px;"><T id="settings.{tab}" /></p>
        </Button>
    {/each}
</div>

<style>
    .main {
        --icon-color: var(--text-muted);

        display: flex;
        flex-direction: column;
        height: 100%;
        overflow: auto;
    }

    .main :global(#button) {
        padding: 0.3em 0.8em;
        width: 100%;
    }

    .main :global(button.active) {
        font-weight: 600;
        background-color: var(--row-selected);
        box-shadow: inset 0 0 0 1px var(--row-outline);
        border-radius: var(--radius);
    }
</style>
