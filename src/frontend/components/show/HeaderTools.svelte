<!-- NT Show: buttons for the whole presentation, in the same bar as its name. "⋯" has the same functions with their names -->

<script lang="ts">
    import { fade } from "svelte/transition"
    import { activePopup, autoOpenedTimeline, outputs, popupData, showNotesActive, showsCache, special, stageShows } from "../../stores"
    import { translateText } from "../../utils/language"
    import { simpleMode } from "../../utils/simpleMode"
    import { hasOwnTransitions } from "../../utils/showTransitions"
    import { keysToID, sortByName } from "../helpers/array"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import { isOutputBound } from "../helpers/output"
    import { getLayoutRef } from "../helpers/show"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { setItemStageMode } from "../outputs/itemStageMode"
    import { getModeName, getModes } from "../outputs/screenModes"
    import { arrangementOpen, getDestination, getSlideshow, toggleScreen } from "./headerTools"

    export let showId: string
    export let isLocked = false
    export let canArrange = false
    export let toggleLock: () => void

    $: show = $showsCache[showId]
    $: ref = show ? getLayoutRef(showId, show) : []
    $: slideshow = getSlideshow(ref)

    // DESTINATION

    $: screens = sortByName(keysToID($outputs).filter((a) => !a.stageOutput && a.enabled !== false))
    $: screenIds = screens.map((a) => a.id)
    $: destination = getDestination(ref, screenIds, (bindings, id) => isOutputBound(bindings, id, $outputs))
    $: stageMode = show?.settings?.stageMode || ""

    function setScreens(bindings: string[] | undefined) {
        history({ id: "SHOW_LAYOUT", newData: { key: "bindings", data: bindings && [bindings], dataIsArray: false }, location: { page: "show" } })
    }

    function setStageMode(modeId: string) {
        setItemStageMode({ id: "show", data: [{ id: showId }] }, modeId)
    }

    $: destinationTip = [
        destination.isAll
            ? ""
            : destination.mixed
              ? translateText("nt.show_on_mixed")
              : screens
                    .filter((a) => destination.screens.includes(a.id))
                    .map((a) => a.name)
                    .join(", "),
        stageMode ? `${translateText("nt.stage")}: ${getModeName(stageMode, $stageShows)}` : ""
    ]
        .filter(Boolean)
        .join(" · ")

    // TOOLS

    type Tool = { id: string; icon: string; label: string; isOn: boolean; info?: string; tip?: string; disabled?: boolean; run: () => void }

    // known from PowerPoint
    const SIMPLE_TOOLS = ["transition", "notes"]

    let allTools: Tool[] = []
    $: tools = $simpleMode ? allTools.filter((a) => SIMPLE_TOOLS.includes(a.id)) : allTools
    $: allTools = [
        ...(canArrange ? [{ id: "arrangement", icon: "groups", label: "nt.arrangement_edit", isOn: $arrangementOpen, run: () => arrangementOpen.set(!$arrangementOpen) }] : []),
        {
            id: "transition",
            icon: "transition",
            label: "popup.transition",
            isOn: hasOwnTransitions(ref),
            disabled: isLocked,
            run: () => {
                popupData.set({ wholeShow: true, scope: "show" })
                activePopup.set("transition")
            }
        },
        { id: "slideshow", icon: "clock", label: "nt.slideshow", isOn: slideshow.isOn, info: slideshow.seconds ? `${slideshow.seconds} ${translateText("nt.seconds_short")}` : "", disabled: isLocked, run: openSlideshow },
        { id: "destination", icon: "screen", label: "nt.show_on", isOn: !destination.isAll || !!stageMode, tip: destinationTip, disabled: isLocked, run: () => setTimeout(() => (openMenu = "destination")) },
        { id: "notes", icon: "notes", label: "tools.notes", isOn: $showNotesActive, run: () => showNotesActive.set(!$showNotesActive) },
        { id: "timeline", icon: "timeline", label: "nt.timeline", isOn: !!$special.timelineActive, run: toggleTimeline }
    ]

    function openSlideshow() {
        popupData.set({})
        activePopup.set("next_timer")
    }

    function toggleTimeline() {
        special.update((a) => ({ ...a, timelineActive: !a.timelineActive }))
        autoOpenedTimeline.set(false)
    }

    // MENUS

    let openMenu: "" | "more" | "destination" = ""
    $: if (showId) openMenu = ""

    function mousedown(e: MouseEvent) {
        if (!(e.target as HTMLElement)?.closest(".headerMenu, .menuButton")) openMenu = ""
    }
    function toggleMenu(id: "more" | "destination") {
        openMenu = openMenu === id ? "" : id
    }
</script>

<svelte:window on:mousedown={mousedown} />

<div class="tools">
    {#each tools as tool (tool.id)}
        <MaterialButton class={tool.id === "destination" ? "menuButton" : ""} style="height: 100%;min-width: 32px;padding: 0.3em 0.5em;gap: 4px;" title="{translateText(tool.label)}{tool.tip ? `: ${tool.tip}` : ''}" disabled={tool.disabled} on:click={() => (tool.id === "destination" ? toggleMenu("destination") : tool.run())}>
            <Icon id={tool.icon} size={0.9} white={!tool.isOn} />
            {#if tool.info}<span class="info">{tool.info}</span>{/if}
        </MaterialButton>
    {/each}
</div>

<MaterialButton class="menuButton" style="width: 32px;height: 100%;padding: 0.3em 0.5em;{openMenu === 'more' ? '' : 'opacity: 0.8;'}" title="create_show.more_options" icon="more" on:click={() => toggleMenu("more")} white={openMenu !== "more"}>
    <!-- prevent force "white" -->
    <span style="display: none;"></span>
</MaterialButton>

{#if openMenu === "more"}
    <div class="headerMenu" transition:fade={{ duration: 100 }} role="none" on:click={() => (openMenu = "")}>
        {#each tools as tool (tool.id)}
            <MaterialButton disabled={tool.disabled} on:click={tool.run}>
                <Icon id={tool.icon} white={!tool.isOn} />
                <p><T id={tool.label} /></p>
                {#if tool.isOn}<Icon id="check" size={0.7} white />{/if}
            </MaterialButton>
        {/each}

        <div class="DIVIDER"></div>

        <MaterialButton title="context.lockForChanges" on:click={toggleLock}>
            <Icon id="lock" white={!show?.locked} />
            <p><T id="context.lockForChanges" /></p>
            {#if show?.locked}<Icon id="check" size={0.7} white />{/if}
        </MaterialButton>
    </div>
{:else if openMenu === "destination"}
    <div class="headerMenu" transition:fade={{ duration: 100 }}>
        {#if screens.length > 1}
            <p class="group"><T id="nt.show_on_screens" /></p>
            <MaterialButton on:click={() => setScreens(undefined)}>
                <Icon id="screen" white={!destination.isAll} />
                <p><T id="nt.show_on_all" /></p>
                {#if destination.isAll}<Icon id="check" size={0.7} white />{/if}
            </MaterialButton>
            {#each screens as screen (screen.id)}
                {@const isOn = !destination.isAll && destination.screens.includes(screen.id)}
                <MaterialButton on:click={() => setScreens(toggleScreen(destination, screen.id, screenIds))}>
                    <Icon id="screen" white={!isOn} />
                    <p>{screen.name}</p>
                    {#if isOn}<Icon id="check" size={0.7} white />{/if}
                </MaterialButton>
            {/each}
            {#if destination.mixed}<p class="hint"><T id="nt.show_on_mixed" /></p>{/if}

            <div class="DIVIDER"></div>
        {/if}

        <p class="group"><T id="nt.stage_mode_item" /></p>
        {#each [{ id: "", name: translateText("nt.stage_mode_keep") }, ...getModes($stageShows)] as mode (mode.id)}
            <MaterialButton on:click={() => setStageMode(mode.id)}>
                <Icon id="stage" white={mode.id !== stageMode} />
                <p>{mode.name}</p>
                {#if mode.id === stageMode}<Icon id="check" size={0.7} white />{/if}
            </MaterialButton>
        {/each}
    </div>
{/if}

<style>
    .tools {
        display: flex;
        align-items: center;
        height: 100%;
    }
    /* the same functions are in the "more" menu */
    @container (max-width: 600px) {
        .tools {
            display: none;
        }
    }

    .info {
        font-size: 12px;
        font-weight: normal;
        color: var(--text-muted);
    }

    .headerMenu {
        position: absolute;
        top: 45px;
        right: 5px;
        max-height: 60vh;
        overflow: hidden auto;

        display: flex;
        flex-direction: column;
        align-items: flex-start;
        flex-shrink: 0;

        background-color: var(--primary-darkest);
        border-radius: var(--radius);
        border: 1px solid var(--primary-lighter);

        z-index: 1;
        box-shadow: 0 2px 5px rgb(0 0 0 / 0.3);
    }
    .headerMenu :global(button) {
        width: 100%;
        flex-shrink: 0;
        justify-content: start;
        padding: 8px 12px;
        border-radius: 0;

        font-weight: normal;
        font-size: 0.9em;
    }

    .group,
    .hint {
        padding: 8px 12px 4px;
        font-size: 12px;
        font-weight: normal;
        color: var(--text-muted);
    }

    .DIVIDER {
        width: 100%;
        height: 1px;
        flex-shrink: 0;
        background-color: var(--primary-lighter);
    }
</style>
