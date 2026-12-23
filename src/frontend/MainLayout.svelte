<script lang="ts">
    import { onMount } from "svelte"
    import AiFloating from "./ai/components/floating/AiFloating.svelte"
    import { customActionActivation } from "./components/actions/actions"
    import DrawTabs from "./components/draw/DrawTabs.svelte"
    import Navigation from "./components/edit/Navigation.svelte"
    import LazyLoad from "./components/helpers/LazyLoad.svelte"
    import ChatWidget from "./components/chat/ChatWidget.svelte"
    import CloudLastChange from "./components/main/CloudLastChange.svelte"
    import PanelSection from "./components/main/PanelSection.svelte"
    import ProfileChangerMenu from "./components/main/ProfileChangerMenu.svelte"
    import Top from "./components/main/Top.svelte"
    import OutputsPage from "./components/outputs/OutputsPage.svelte"
    import Preview from "./components/output/preview/Preview.svelte"
    import SettingsTabs from "./components/settings/SettingsTabs.svelte"
    import Library from "./components/show/Library.svelte"
    import Projects from "./components/show/Projects.svelte"
    import Show from "./components/show/Show.svelte"
    import ShowTools from "./components/show/ShowTools.svelte"
    import StageLayouts from "./components/stage/StageLayouts.svelte"
    import Resizeable from "./components/system/Resizeable.svelte"
    import Timeline from "./components/timeline/Timeline.svelte"
    import { activeEdit, activePage, activeProfile, activeProject, activeShow, activeStage, ai, currentWindow, editMode, focusMode, loaded, os, projectView, resized, showChangeProfileMenu, showsCache, special } from "./stores"
    import { DEFAULT_WIDTH, PANEL_WIDTHS } from "./utils/common"
    import { viewMode } from "./utils/viewModes"

    // denser text in the main window only, outputs keep the browser default (see global.css)
    onMount(() => document.documentElement.classList.add("mainWindow"))

    $: page = $activePage
    $: isWindows = !$currentWindow && $os.platform === "win32"

    let previousId = ""
    $: if ($activeShow?.id !== previousId) showOpened()
    function showOpened() {
        if (!$activeShow?.id || $activeShow?.type !== "show") return

        // allow show to actually open before triggering
        setTimeout(() => customActionActivation("show_opened"), 50)
        previousId = $activeShow?.id
    }

    // a picture or video is open: show its settings
    $: isMediaOpen = ($activeShow?.type === "video" || $activeShow?.type === "image") && !$focusMode
</script>

<div class="column">
    {#if !$focusMode}
        <Top {isWindows} />
    {/if}
    <div class="row">
        {#if page === "outputs"}
            <OutputsPage />
            <!-- no preview here, but it handles the presentation shortcuts -->
            <Preview />
        {:else}
            <Resizeable id="leftPanel" defaultWidth={PANEL_WIDTHS.leftPanel}>
                <div class="left">
                    {#if page === "show"}
                        {#key $activeProfile}
                            {#if !$focusMode}
                                <div class="librarySection"><Library /></div>
                            {/if}
                            <Projects />
                            {#if !$focusMode}
                                <CloudLastChange />
                            {/if}
                        {/key}
                    {:else if page === "edit"}
                        <Navigation />
                    {:else if page === "stage"}
                        <StageLayouts />
                    {:else if page === "draw"}
                        <DrawTabs />
                    {:else if page === "settings"}
                        <SettingsTabs />
                    {/if}
                </div>
            </Resizeable>

            <div class="middle" class:bible={$viewMode === "scripture"}>
                <div class="center">
                    {#if page === "show"}
                        {#if $focusMode}
                            <LazyLoad component={() => import("./components/show/focus/FocusMode.svelte")} show={$focusMode} />
                        {:else}
                            <Show />
                        {/if}
                    {:else if page === "edit"}
                        <LazyLoad component={() => import("./components/edit/Editor.svelte")} show={page === "edit"} />
                    {:else if page === "draw"}
                        <LazyLoad component={() => import("./components/draw/Slide.svelte")} show={page === "draw"} />
                    {:else if page === "settings"}
                        <LazyLoad component={() => import("./components/settings/Settings.svelte")} show={page === "settings"} />
                    {:else if page === "stage"}
                        <LazyLoad component={() => import("./components/stage/StageLayout.svelte")} show={page === "stage"} />
                    {/if}
                </div>

                {#if page === "show" && $special.projectTimelineActive && $activeProject && !$projectView}
                    <Resizeable id="project_timeline" side="bottom" maxWidth={DEFAULT_WIDTH} minWidth={40}>
                        {#key $activeProject}
                            <Timeline type="project" isClosed={$resized.project_timeline <= 40} />
                        {/key}
                    </Resizeable>
                {/if}

                {#if $loaded && (page === "show" || page === "edit")}
                    <LazyLoad component={() => import("./components/drawer/Drawer.svelte")} show={$loaded && (page === "show" || page === "edit")} />
                {/if}
            </div>

            <Resizeable id="rightPanel" defaultWidth={PANEL_WIDTHS.rightPanel} let:width side="right">
                <div class="right" class:row={width > DEFAULT_WIDTH * 1.8} class:scroll={page === "show" && width <= DEFAULT_WIDTH * 1.8} class:hasMediaTools={isMediaOpen}>
                    <Preview />
                    {#if page === "show"}
                        {#if $activeShow && ($activeShow.type === "show" || $activeShow.type === undefined) && !$focusMode}
                            {#if width > DEFAULT_WIDTH * 1.8}
                                <ShowTools />
                            {:else}
                                <PanelSection id="showTools" class="showTools" title="nt.show_tools" collapsible closedByDefault>
                                    <div class="showToolsContent"><ShowTools /></div>
                                </PanelSection>
                            {/if}
                        {:else if isMediaOpen}
                            {#if width > DEFAULT_WIDTH * 1.8}
                                <LazyLoad component={() => import("./components/edit/MediaPreviewTools.svelte")} show />
                            {:else}
                                <PanelSection id="mediaTools" class="mediaTools" title="nt.background_settings" collapsible>
                                    <div class="showToolsContent mediaToolsContent"><LazyLoad component={() => import("./components/edit/MediaPreviewTools.svelte")} show /></div>
                                </PanelSection>
                            {/if}
                        {/if}
                    {:else if page === "edit"}
                        {#if $activeEdit.type === "media" || $activeEdit.type === "camera"}
                            <LazyLoad component={() => import("./components/edit/MediaTools.svelte")} show={$activeEdit.type === "media" || $activeEdit.type === "camera"} />
                        {:else if $activeEdit.type === "audio"}
                            <LazyLoad component={() => import("./components/edit/AudioTools.svelte")} show={$activeEdit.type === "audio"} />
                        {:else if $activeEdit.type === "effect"}
                            <LazyLoad component={() => import("./components/edit/EffectTools.svelte")} show={$activeEdit.type === "effect"} />
                        {:else if $activeEdit.type === "scene"}
                            <LazyLoad component={() => import("./components/edit/SceneTools.svelte")} show={$activeEdit.type === "scene"} />
                        {:else if $activeEdit.type === "overlay" || $activeEdit.type === "template" || $showsCache[$activeShow?.id || ""]}
                            {#if $focusMode || (($activeEdit.type || "show") === "show" && $editMode !== "default")}
                                <!-- show nothing -->
                            {:else}
                                <LazyLoad component={() => import("./components/edit/EditTools.svelte")} show={!$focusMode} />
                            {/if}
                        {/if}
                    {:else if page === "draw"}
                        <LazyLoad component={() => import("./components/draw/DrawSettings.svelte")} show={page === "draw"} />
                    {:else if page === "stage" && $activeStage.id}
                        <LazyLoad component={() => import("./components/stage/StageTools.svelte")} show={page === "stage" && !!$activeStage.id} />
                    {:else if page === "settings"}
                        <LazyLoad component={() => import("./components/settings/SettingsTools.svelte")} show={page === "settings"} />
                    {/if}
                </div>
            </Resizeable>
        {/if}
    </div>

    {#if $showChangeProfileMenu && $activeProfile !== null}
        <ProfileChangerMenu />
    {/if}

    <ChatWidget />
    {#if $ai.enabled}
        <AiFloating />
    {/if}
</div>

<style>
    .column,
    .row {
        display: flex;
        justify-content: space-between;
        /* background: var(--primary-darker); */
    }

    .column {
        flex-direction: column;
        height: 100%;
    }

    .row {
        flex: 1;
        overflow: hidden;
    }

    /* no position here, the bin and the timeline measure from the window */
    .middle {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
    }
    /* the Bible takes the place of the slides */
    .middle.bible .center {
        display: none;
    }

    .center {
        position: relative;
        min-height: 0;

        flex: 1;
        background-color: var(--primary-darker);
        overflow: auto;

        scroll-behavior: smooth;
    }

    .left,
    .right {
        position: relative;

        display: flex;
        flex-direction: column;
        flex: 1;
        justify-content: space-between;
        overflow: hidden;
    }
    .librarySection {
        flex-shrink: 0;
        padding: 14px 10px 10px;
    }
    .librarySection :global(header) {
        padding: 0 8px;
    }

    .right.row {
        flex-direction: row-reverse;
    }

    /* NT Show: all sections of the show page are in one scrolling column */
    .right.scroll {
        justify-content: flex-start;
        gap: 12px;
        padding: 14px;
        overflow-y: auto;
    }
    .right.scroll :global(#previewArea) {
        display: contents;
    }
    /* settings of the open background: right below the preview */
    .right.scroll.hasMediaTools :global(#previewArea > :not(.fixed)) {
        order: 2;
    }
    .right.scroll :global(.mediaTools) {
        order: 1;
    }
    .showToolsContent {
        position: relative;
        height: 340px;
        border: 1px solid var(--border);
        border-radius: 6px;
        overflow: hidden;
    }
    .showToolsContent.mediaToolsContent {
        height: 480px;
    }

    .right :global(.border) {
        border-top: 2px solid var(--primary-lighter);
    }
    .right.row :global(.border) {
        border: none;
        border-inline-end: 2px solid var(--primary-lighter);
        min-width: 50%;
    }

    .right.row :global(.textfield .picker) {
        left: unset !important;
        right: 0;
    }
</style>
