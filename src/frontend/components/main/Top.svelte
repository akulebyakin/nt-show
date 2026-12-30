<script lang="ts">
    import { Main } from "../../../types/IPC/Main"
    import { sendMain } from "../../IPC/main"
    import { activeEdit, activePage, activePopup, activeProfile, activeProject, activeShow, cloudUsers, contextActive, dictionary, draw, drawTool, labelsDisabled, os, paintCache, profiles, quickSearchActive, saved, shows, special } from "../../stores"
    import { getActionKeys } from "../../utils/keybindings/listener"
    import { getCloudUsers } from "../../utils/cloudSync"
    import { translateText } from "../../utils/language"
    import { simpleMode } from "../../utils/simpleMode"
    import { isHiddenMode } from "../../utils/simpleModeParts"
    import { getAccess } from "../../utils/profile"
    import { DEFAULT_DISPLAY_NAME } from "../../utils/SocketHelper"
    import { openViewMode, viewMode, type ViewMode } from "../../utils/viewModes"
    import { settingsTabs } from "../../values/tabs"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import TopButton from "../inputs/TopButton.svelte"
    import CloudStatus from "./CloudStatus.svelte"
    import LiveButton from "./LiveButton.svelte"
    import UpdateButton from "./UpdateButton.svelte"

    export let isWindows = false

    $: show = $shows[$activeShow?.id || ""]
    $: showProfile = profile?.access.shows || {}
    $: isLocked = show?.locked || showProfile.global === "read" || showProfile[show?.category || ""] === "read"

    $: showIsOpen = !!$activeShow?.id && ($activeShow.type || "show") === "show"
    $: editDisabled = $activeEdit.id && ($activeEdit.type || "show") !== "show" ? false : showIsOpen ? isLocked : $activeShow?.type === "pdf" || !$activeShow?.id

    $: modes = [{ id: "show", icon: "show", key: 1 }, { id: "edit", icon: "edit", key: 2, disabled: editDisabled }, { id: "reflow", icon: "text_edit", shortcut: "Ctrl+Shift+T", disabled: !showIsOpen || isLocked }, ...(getAccess("scripture").global === "none" ? [] : [{ id: "scripture", icon: "scripture" }]), { id: "stage", icon: "stage", key: 3 }] as { id: ViewMode; icon: string; key?: number; shortcut?: string; disabled?: boolean }[]

    $: visibleModes = $simpleMode ? modes.filter((a) => !isHiddenMode(a.id)) : modes

    function getShortcut(mode: (typeof modes)[0]) {
        if (mode.shortcut) return ` [${mode.shortcut}]`
        return mode.key && !$special.numberKeys ? ` [${mode.key}]` : ""
    }

    // a drag area takes the clicks of anything that opens on top of it
    $: isCovered = !!$activePopup || $contextActive || $quickSearchActive

    // the File, Edit, View and Help menus on Linux
    function openMenu(e: MouseEvent) {
        const button = (e.currentTarget as HTMLElement).getBoundingClientRect()
        sendMain(Main.NT_APP_MENU, { x: button.left, y: button.bottom + 4 })
    }

    // disabled tabs

    let settingsDisabled = false
    $: profile = $profiles[$activeProfile || ""]
    $: settingsDisabled = Object.keys(profile?.access.settings || {}).length >= settingsTabs.length

    $: users = getCloudUsers($cloudUsers)
    function goToUser(user: { [key: string]: any }) {
        if (user.activePage) activePage.set(user.activePage as any)
        if (user.activeProject) activeProject.set(user.activeProject)
        if (user.activeShow) {
            activeShow.set(user.activeShow)

            if (user.activeShow.type === "image" || user.activeShow.type === "video") activeEdit.set({ id: user.activeShow.id, type: "media", items: [] })
            else activeEdit.set({ type: "show", slide: 0, items: [], showId: user.activeShow.id })
        }
    }

    $: quickSearchKeys = getActionKeys("quick_search", $special)
</script>

<div class="top" class:drag={!isWindows && !isCovered} class:mac={$os.platform === "darwin"} class:linux={$os.platform === "linux"}>
    <div class="side">
        {#if !$saved && $os.platform !== "win32"}
            <div class="unsaved" />
        {/if}

        {#if $os.platform === "linux"}
            <button class="appMenu" aria-label={translateText("nt.app_menu", $dictionary)} data-title={translateText("nt.app_menu", $dictionary)} on:click={openMenu}>
                <Icon id="menu" size={1.4} white />
            </button>
        {/if}

        <h1 class="logo"><span class="nt">NT</span> Show</h1>

        <div class="modes">
            {#each visibleModes as mode}
                <button class="mode" class:active={$viewMode === mode.id} disabled={mode.disabled} data-title={translateText(`nt.${mode.id}`, $dictionary) + getShortcut(mode)} on:click={() => openViewMode(mode.id)}>
                    <span class="modeIcon" class:always={$labelsDisabled}><Icon id={mode.icon} size={1.2} white={$viewMode === mode.id} /></span>
                    {#if !$labelsDisabled}<span class="modeLabel"><T id="nt.{mode.id}" /></span>{/if}
                </button>
            {/each}
        </div>
    </div>

    <button class="search" data-title={translateText("main.quick_search [Ctrl+K]", $dictionary)} on:click={() => quickSearchActive.set(true)}>
        <Icon id="search" size={1.1} white />
        <span class="placeholder"><T id="nt.search" /></span>
        {#if quickSearchKeys}<span class="key">{quickSearchKeys}</span>{/if}
    </button>

    <div class="side right">
        <UpdateButton />
        {#if !$simpleMode || $special.ntCloud?.token}
            <CloudStatus />
        {/if}

        {#if users.length}
            <div class="users">
                {#each users as user}
                    {@const isSameArea = $activeShow && user.activeShow?.id === $activeShow?.id}
                    {@const name = user.displayName || DEFAULT_DISPLAY_NAME}

                    <div class="user" class:isSameArea data-title={name} style="background-color: {user.color};" role="none" on:click={() => goToUser(user)}>
                        {#if name === DEFAULT_DISPLAY_NAME}
                            <Icon id="profiles" size={1.2} white />
                        {:else}
                            {name.charAt(0)}
                        {/if}
                    </div>
                {/each}
            </div>
        {/if}

        <div class="tools">
            <span class="transfer">
                <MaterialButton title="nt.transfer_tip [Ctrl+I]" isActive={$activePopup === "import" || $activePopup === "export"} on:click={() => activePopup.set("import")}>
                    <Icon id="swap" size={1.5} />
                    <span><T id="nt.transfer_files" /></span>
                </MaterialButton>
            </span>
            {#if !settingsDisabled}
                <span class="screens"><TopButton id="outputs" icon="screen" hideLabel={false} /></span>
            {/if}
            {#if !$simpleMode}
                <TopButton id="draw" red={$drawTool === "fill" || ($drawTool === "zoom" && $draw !== null) || !!($drawTool === "paint" && $paintCache?.length)} hideLabel={false} />
            {/if}
            {#if !settingsDisabled}
                <TopButton id="settings" hideLabel={false} />
            {/if}
        </div>

        <LiveButton />
    </div>
</div>

<style>
    .top {
        position: relative;
        display: flex;
        align-items: center;
        gap: 16px;

        z-index: 30;
        min-height: 56px;
        height: 56px;
        padding: 0 14px;

        background-color: var(--primary);
        border-bottom: 1px solid var(--primary-lighter);
    }
    .top.mac {
        /* room for the macOS traffic lights, always on the left */
        padding-left: 84px;
    }

    .top.linux {
        /* room for the system window buttons, on the side where the desktop has them */
        padding-left: calc(14px + env(titlebar-area-x, 0px));
        padding-right: calc(14px + 100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw));
    }

    .appMenu {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        width: 32px;
        height: 32px;
        margin-inline-end: -8px;

        background-color: transparent;
        border: none;
        border-radius: var(--radius);
        cursor: pointer;
    }
    .appMenu :global(svg) {
        fill: var(--text);
    }
    .appMenu:hover {
        background-color: var(--hover);
    }

    /* disabled on Windows because it's causing unexpected behaviour in Windows 11 */
    .top.drag {
        -webkit-app-region: drag;
    }
    .top.drag :global(button),
    .top.drag .user {
        -webkit-app-region: no-drag;
    }

    .side {
        display: flex;
        align-items: center;
        gap: 16px;
        flex: 1 1 0;
    }
    .side.right {
        justify-content: flex-end;
        gap: 12px;
    }

    .logo {
        color: var(--text);
        font-size: 1.15em;
        font-weight: 600;
        letter-spacing: 0.01em;
        white-space: nowrap;
        overflow: visible;
    }
    .logo .nt {
        color: var(--secondary);
        font-weight: 700;
    }

    /* mode switch (segmented control) */

    .modes {
        display: flex;
        gap: 2px;
        height: 34px;
        padding: 3px;

        background-color: var(--primary-darkest);
        border-radius: var(--radius);
    }
    .mode {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 0 12px;

        font-family: inherit;
        font-size: 0.93em;
        white-space: nowrap;

        color: var(--text);
        background-color: transparent;
        border: none;
        border-radius: var(--radius);
        opacity: 0.75;
        cursor: pointer;
        transition: background-color 0.12s;
    }
    .mode:hover:not(:disabled) {
        opacity: 1;
        background-color: var(--hover);
    }
    .mode.active,
    .mode.active:hover:not(:disabled) {
        opacity: 1;
        font-weight: 600;
        background-color: var(--primary-lighter);
    }
    .mode:disabled {
        opacity: 0.3;
        cursor: default;
    }
    .modeIcon {
        display: none;
    }
    .modeIcon.always {
        display: flex;
    }

    /* quick search */

    .search {
        display: flex;
        align-items: center;
        gap: 8px;

        flex: 0 1 320px;
        min-width: 36px;
        height: 32px;
        padding: 0 10px;

        font-family: inherit;
        font-size: 0.93em;

        color: var(--text);
        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: var(--radius);
        overflow: hidden;
        cursor: pointer;
    }
    .search:hover {
        border-color: var(--row-outline);
    }
    .search .placeholder {
        flex: 1;
        text-align: start;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        opacity: 0.55;
    }
    .search .key {
        opacity: 0.45;
        white-space: nowrap;
    }

    .tools {
        /* blue is only for what is on */
        --icon-color: var(--text-muted);

        display: flex;
        height: 32px;
    }
    .tools :global(button) {
        height: 32px;
        padding: 0 8px !important;
        border-radius: var(--radius) !important;
        border-bottom: none !important;
    }
    /* short labels next to the icons, so it is clear what they are */
    .tools :global(button span) {
        margin-inline-start: 6px;
        font-size: 0.88em;
        white-space: nowrap;
    }
    .screens,
    .transfer {
        display: flex;
    }
    .tools :global(button.isActive) {
        background-color: var(--primary-lighter) !important;
    }

    .unsaved {
        position: absolute;
        top: 0;
        left: 0;
        height: 100%;
        width: 3px;
        /* red is only for the screens */
        background-color: #ffb16d;
        opacity: 0.45;
    }

    /* people online */

    .users {
        display: flex;
    }
    .user {
        width: 26px;
        min-width: 26px;
        height: 26px;

        display: flex;
        align-items: center;
        justify-content: center;

        font-size: 0.8em;
        font-weight: 600;

        background-color: var(--secondary);
        color: white;
        border: 2px solid var(--primary);
        border-radius: 50%;
        cursor: pointer;
    }
    .user:not(:first-child) {
        margin-inline-start: -8px;
    }
    .user:hover {
        filter: brightness(0.9);
    }
    .user.isSameArea {
        box-shadow: 0 0 0 2px var(--secondary);
    }

    @media screen and (max-width: 1400px) {
        .tools > :global(button span) {
            display: none;
        }
    }
    @media screen and (max-width: 1240px) {
        .logo {
            color: var(--text);
            display: none;
        }
        .mode {
            padding: 0 9px;
        }
    }
    @media screen and (max-width: 1080px) {
        .modeIcon {
            display: flex;
        }
        .modeLabel {
            display: none;
        }
    }
    @media screen and (max-width: 860px) {
        .search {
            flex: 0 0 36px;
        }
        .search .placeholder,
        .search .key {
            display: none;
        }
    }
</style>
