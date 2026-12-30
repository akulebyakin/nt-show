<!-- NT Show: look of the whole song, picked from the templates -->

<script lang="ts">
    import { activeEdit, activeShow, categories, dictionary, outputs, showsCache, styles, templateCategories, templates } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { translateText } from "../../../utils/language"
    import { getAccess } from "../../../utils/profile"
    import Card from "../../drawer/Card.svelte"
    import TemplateSlide from "../../drawer/pages/TemplateSlide.svelte"
    import Icon from "../../helpers/Icon.svelte"
    import { keysToID, sortByName } from "../../helpers/array"
    import { getResolution } from "../../helpers/output"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialCheckbox from "../../inputs/MaterialCheckbox.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"
    import SelectElem from "../../system/SelectElem.svelte"
    import { applyTheme, createThemeFromSlide, getNewThemeName, openTheme } from "../scripts/themes"

    $: showId = $activeShow?.id || ""
    $: show = $showsCache[showId]
    // the template of a category is used in place of the one set on the song
    $: categoryTemplate = $categories[show?.category || ""]?.template || ""
    $: activeId = categoryTemplate || show?.settings?.template || ""

    const profile = getAccess("templates")
    $: readOnly = profile.global === "read"
    const isReadOnly = (category: string | null) => readOnly || profile[category || ""] === "read"

    $: resolution = getResolution(null, { $outputs, $styles })
    $: all = sortByName(keysToID($templates).filter((a) => a.name && a.settings?.mode !== "text" && a.settings?.mode !== "item" && !$templateCategories[a.category || ""]?.isArchive))
    // themes made here go before the ones that came with the app
    $: list = [...all.filter((a) => !a.isDefault), ...all.filter((a) => a.isDefault)]

    // the slides of the templates are drawn a few at a time
    let shown = 4
    $: if (shown < list.length) setTimeout(() => (shown += 6), 40)

    // NEW THEME

    let creating = false
    let name = ""
    let applyNew = true

    function startCreating() {
        name = getNewThemeName(showId)
        creating = true
    }

    function create() {
        const id = createThemeFromSlide(showId, $activeEdit.slide ?? 0, name)
        creating = false
        if (!id) return

        if (applyNew) applyTheme(id)
        newToast("nt.theme_created")
    }
</script>

<div class="theme">
    {#if !readOnly}
        {#if creating}
            <div class="new">
                <p class="hint">{translateText("nt.theme_from_slide_hint", $dictionary)}</p>
                <MaterialTextInput label="nt.theme_name" value={name} autofocus autoselect on:input={(e) => (name = e.detail)} />
                {#if !categoryTemplate}
                    <MaterialCheckbox label="nt.theme_apply_new" checked={applyNew} on:change={(e) => (applyNew = e.detail)} />
                {/if}
                <div class="buttons">
                    <MaterialButton on:click={() => (creating = false)}>{translateText("popup.cancel", $dictionary)}</MaterialButton>
                    <MaterialButton variant="contained" icon="check" on:click={create}>{translateText("nt.theme_create", $dictionary)}</MaterialButton>
                </div>
            </div>
        {:else}
            <MaterialButton variant="outlined" icon="add" title="nt.theme_from_slide_hint" on:click={startCreating}>{translateText("nt.theme_from_slide", $dictionary)}</MaterialButton>
        {/if}
    {/if}

    {#if activeId && $templates[activeId] && !isReadOnly($templates[activeId].category)}
        <MaterialButton variant="outlined" icon="edit" title={$templates[activeId].name} on:click={() => openTheme(activeId)}>{translateText("nt.edit_theme", $dictionary)}</MaterialButton>
    {/if}

    <p class="hint">{translateText(categoryTemplate ? "nt.theme_from_category" : "nt.theme_hint", $dictionary)}{activeId && !categoryTemplate ? `. ${translateText("nt.theme_again_hint", $dictionary)}` : ""}</p>

    <div class="grid">
        {#each list as template, i (template.id)}
            {@const locked = isReadOnly(template.category)}
            <div class="card" class:unavailable={!!categoryTemplate && template.id !== activeId}>
                <!-- right click: rename, duplicate, delete -->
                <SelectElem id="template" data={template.id} class="context #template_card{locked ? '_readonly' : template.isDefault ? '_default' : ''}" onlyRightClickSelect fill>
                    <Card width={100} active={template.id === activeId} label={template.name} renameId={locked ? "" : `template_${template.id}`} color={template.color} {resolution} on:click={() => applyTheme(template.id)}>
                        {#if i < shown}
                            <TemplateSlide templateId={template.id} {template} preview />
                        {/if}
                    </Card>
                </SelectElem>

                {#if !locked}
                    <button class="edit" data-title={translateText("nt.edit_theme", $dictionary)} aria-label={translateText("nt.edit_theme", $dictionary)} on:click={() => openTheme(template.id)}>
                        <Icon id="edit" size={0.9} white />
                    </button>
                {/if}
            </div>
        {/each}
    </div>
</div>

<style>
    .theme {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
    }

    .new {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 10px;

        background-color: var(--primary-darker);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    .buttons {
        display: flex;
        justify-content: flex-end;
        gap: 6px;
    }

    .hint {
        font-size: 12px;
        line-height: 1.4;
        color: var(--text-muted);
        white-space: normal;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
    }
    .card {
        min-width: 0;
        position: relative;
    }
    .card.unavailable :global(.main) {
        opacity: 0.5;
    }

    .edit {
        position: absolute;
        top: 9px;
        inset-inline-end: 9px;
        z-index: 3;

        display: flex;
        padding: 5px;

        background-color: rgb(20 20 22 / 0.8);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        cursor: pointer;
        opacity: 0;
    }
    .edit :global(svg) {
        fill: var(--text);
    }
    .card:hover .edit,
    .edit:focus-visible {
        opacity: 1;
    }
    .edit:hover {
        background-color: var(--control-hover);
    }
</style>
