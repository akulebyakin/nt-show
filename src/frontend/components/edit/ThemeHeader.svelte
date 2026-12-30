<!-- NT Show: which theme is open in the editor, and the way back to the song -->

<script lang="ts">
    import { activeEdit, activeShow, categories, dictionary, showsCache, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import { getAccess } from "../../utils/profile"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import { applyTheme, canSetTheme, closeTheme, duplicateTheme, getShowThemeId, openTheme } from "./scripts/themes"

    $: themeId = $activeEdit.id || ""
    $: theme = $templates[themeId]

    const profile = getAccess("templates")
    $: readOnly = profile.global === "read" || profile[theme?.category || ""] === "read"

    $: showId = $activeShow && ($activeShow.type || "show") === "show" ? $activeShow.id : ""
    $: show = $showsCache[showId]
    $: isInUse = !!show && !!$categories && getShowThemeId(showId) === themeId
    $: canApply = !!show && !isInUse && canSetTheme(showId)

    function rename(e: Event) {
        const input = e.target as HTMLInputElement
        const name = input.value.trim()
        if (!name || !theme) {
            input.value = theme?.name || ""
            return
        }
        if (name === theme.name) return

        templates.update((a) => {
            if (a[themeId]) a[themeId] = { ...a[themeId], name, modified: Date.now() }
            return a
        })
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur()
    }

    function copy() {
        const id = duplicateTheme(themeId)
        if (id) openTheme(id)
    }
</script>

{#if theme}
    <div class="themeHeader">
        {#if show}
            <MaterialButton variant="outlined" icon="back" title={show.name} on:click={closeTheme}>{translateText("nt.theme_back", $dictionary)}</MaterialButton>
        {/if}

        <div class="name">
            <input value={theme.name} disabled={readOnly} aria-label={translateText("nt.theme_name", $dictionary)} data-title={translateText("nt.theme_name", $dictionary)} on:change={rename} on:keydown={keydown} />
            <p>{translateText("nt.theme_editing", $dictionary)}. {translateText("nt.theme_editing_hint", $dictionary)}</p>
        </div>

        <MaterialButton icon="duplicate" disabled={readOnly} on:click={copy}>{translateText("nt.theme_copy", $dictionary)}</MaterialButton>

        {#if isInUse}
            <span class="inUse">{translateText("nt.theme_in_use", $dictionary)}</span>
        {:else if canApply}
            <MaterialButton variant="contained" icon="check" title={show?.name} on:click={() => applyTheme(themeId)}>{translateText("nt.theme_apply", $dictionary)}</MaterialButton>
        {/if}
    </div>
{/if}

<style>
    .themeHeader {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 12px;

        font-size: 12px;
        background-color: var(--primary-darkest);
        border-bottom: 1px solid var(--border);
    }
    .themeHeader :global(button) {
        flex-shrink: 0;
        font-size: 12px;
        padding: 6px 10px;
    }

    .name {
        flex: 1;
        min-width: 0;
    }
    input {
        width: 100%;
        max-width: 340px;
        padding: 3px 6px;

        font-family: inherit;
        font-size: 14px;
        font-weight: 600;
        color: var(--text);
        background: none;
        border: 1px solid transparent;
        border-radius: var(--radius);
        text-overflow: ellipsis;
    }
    input:hover:not(:disabled) {
        border-color: var(--border);
    }
    input:focus {
        outline: none;
        background-color: var(--control);
        border-color: var(--secondary);
    }
    .name p {
        padding: 0 7px;
        color: var(--text-muted);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .inUse {
        flex-shrink: 0;
        color: var(--text-muted);
    }
</style>
