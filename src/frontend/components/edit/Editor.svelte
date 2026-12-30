<script lang="ts">
    import { onMount } from "svelte"
    import { activeEdit, activePopup, activeShow, ai, cloudUsers, dictionary, drawer, drawerOpenedInEdit, editMode, focusMode, refreshEditSlide, showsCache, slideNotesActive, special } from "../../stores"
    import { isActiveShowInUseByOldCloudUser } from "../../utils/cloudSync"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import { simpleMode } from "../../utils/simpleMode"
    import Icon from "../helpers/Icon.svelte"
    import { getLayoutRef } from "../helpers/show"
    import FloatingInputs from "../input/FloatingInputs.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import AiGenerate from "../../ai/components/floating/AiGenerate.svelte"
    import Splash from "../main/Splash.svelte"
    import TextEditor from "../show/TextEditor.svelte"
    import AudioEditor from "./editors/AudioEditor.svelte"
    import CameraEditor from "./editors/CameraEditor.svelte"
    import EffectEditor from "./editors/EffectEditor.svelte"
    import MediaEditor from "./editors/MediaEditor.svelte"
    import OverlayEditor from "./editors/OverlayEditor.svelte"
    import SceneEditor from "./editors/SceneEditor.svelte"
    import SlideEditor from "./editors/SlideEditor.svelte"
    import TemplateEditor from "./editors/TemplateEditor.svelte"
    import ThemeHeader from "./ThemeHeader.svelte"
    import AddItemBar from "./AddItemBar.svelte"
    import LyricsPanel from "./LyricsPanel.svelte"
    import { getSlideChords } from "./scripts/chords"
    import { getSlideText } from "./scripts/textStyle"

    $: currentShowId = $activeShow?.id || $activeEdit.showId || ""
    $: currentShow = $showsCache[currentShowId]
    $: ref = getLayoutRef(currentShowId, currentShow)
    $: Slide = currentShow?.slides && $activeEdit.slide != null ? currentShow.slides[ref[$activeEdit.slide]?.id] : null

    $: profile = getAccess("shows")
    $: isLocked = currentShow?.locked || Slide?.locked || profile.global === "read" || profile[currentShow?.category || ""] === "read"

    $: chordCount = Slide ? getSlideChords(Slide).length : 0

    // no need to add chords on scripture/events
    $: chordsHidden = !!currentShow?.reference?.type
    $: chordsDisabled = !Slide || isLocked || (chordCount < 1 && !getSlideText(Slide))

    $: if ($editMode === "chords" && (chordsHidden || chordsDisabled)) editMode.set("default")

    $: if ($refreshEditSlide) {
        setTimeout(() => refreshEditSlide.set(false), 100)
    }

    onMount(() => {
        // close drawer
        if (!$drawerOpenedInEdit) {
            const minHeight = 40
            if ($drawer.height > minHeight) drawer.set({ height: minHeight, stored: $drawer.height, autoclosed: true })
        }

        // mainly for overlay preview
        const isOverlay = $activeShow?.type === "overlay" || $activeEdit?.type === "overlay"
        if ($activeShow?.id && ($activeShow.type || "show") !== "show" && (!isOverlay ? !$activeEdit.id || $activeEdit.type === $activeShow.type : !$activeEdit.id)) {
            activeEdit.set({ id: $activeShow.id, type: $activeShow.type, items: [] } as any)
        }
    })

    let hideCloudConflict = false
</script>

<div class="editor">
    {#key $refreshEditSlide}
        {#if $activeEdit.type === "overlay"}
            <AddItemBar />
            <div class="content"><OverlayEditor /></div>
            {#if $ai?.enabled}<AiGenerate />{/if}
        {:else if $activeEdit.type === "template"}
            <ThemeHeader />
            <AddItemBar />
            <div class="content"><TemplateEditor /></div>
            {#if $ai?.enabled}<AiGenerate />{/if}
        {:else if $activeEdit.type === "scene"}
            <SceneEditor />
        {:else if $activeEdit.type === "effect"}
            <EffectEditor />

            <FloatingInputs gradient style="width: 50px;height: 50px;border: none;">
                <MaterialButton
                    class="addButton"
                    title="edit.add_items"
                    style="width: 50px;height: 50px;"
                    on:click={() => {
                        activePopup.set("effect_items")
                        // const currentEffect = $effects[$activeEdit.id || ""] || {}
                        // const nextIndex = currentEffect?.items?.length || 0
                        // if (!openedMenus[nextIndex]) openedMenus[nextIndex] = true
                    }}
                >
                    <Icon id="add" size={1.5} white />
                </MaterialButton>
            </FloatingInputs>
        {:else if $activeEdit.type === "media"}
            <MediaEditor />
        {:else if $activeEdit.type === "camera"}
            {#key $activeEdit.id}
                <CameraEditor />
            {/key}
        {:else if $activeEdit.type === "audio"}
            <AudioEditor />
        {:else if $activeEdit.slide !== undefined}
            {#if !hideCloudConflict && isActiveShowInUseByOldCloudUser({ $activeShow, $cloudUsers })}
                <div class="darken">
                    <p style="text-align: center;font-size: 1.5em;display: block;background-color: black;padding: 10px;border-radius: 4px;">
                        Currently in use on another computer!<br />
                        <MaterialButton variant="outlined" icon="check" on:click={() => (hideCloudConflict = true)} />
                    </p>
                </div>
            {/if}

            {#if !$focusMode && $editMode !== "text_edit"}
                <AddItemBar isLocked={isLocked || $editMode !== "default"}>
                    <div class="side">
                        {#if !chordsHidden && !$simpleMode}
                            <button class="chords" class:active={$editMode === "chords"} disabled={chordsDisabled} aria-pressed={$editMode === "chords"} on:click={() => editMode.set($editMode === "chords" ? "default" : "chords")}>
                                {translateText("edit.chords", $dictionary)}{chordCount ? ` · ${chordCount}` : ""}
                            </button>
                        {/if}
                    </div>
                </AddItemBar>
            {/if}

            <div class="content">
                {#if $editMode === "text_edit" && !$focusMode}
                    <TextEditor currentShow={$showsCache[$activeShow?.id || ""]} />
                {:else}
                    <div class="canvas"><SlideEditor /></div>

                    {#if !$slideNotesActive && !$special.slideTimelineActive && !$focusMode}
                        {#if currentShow && !$simpleMode}
                            <LyricsPanel showId={currentShowId} {isLocked} />
                        {/if}
                        {#if $ai?.enabled && $editMode === "default" && !isLocked}
                            <AiGenerate />
                        {/if}
                    {/if}
                {/if}
            </div>
        {:else}
            <Splash />
        {/if}
    {/key}
</div>

<style>
    .editor {
        position: relative;
        height: 100%;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }

    .content {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }

    .canvas {
        flex: 1;
        min-height: 0;
        position: relative;
    }

    .side {
        max-width: 50%;
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .chords {
        flex-shrink: 0;
        padding: 6px 10px;

        font-family: inherit;
        font-size: 12px;
        color: var(--text);
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
    }
    .chords:hover:not(:disabled) {
        background-color: var(--control-hover);
    }
    .chords.active {
        background-color: var(--selected);
        border-color: var(--secondary);
    }
    .chords:disabled {
        opacity: 0.4;
        cursor: default;
    }

    .darken {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;

        background-color: rgba(0, 0, 0, 0.5);

        display: flex;
        align-items: center;
        justify-content: center;

        z-index: 200;
    }
</style>
