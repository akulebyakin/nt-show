<!-- NT Show: look of the whole song, picked from the templates -->

<script lang="ts">
    import { activeDrawerTab, activeEdit, activePage, activeShow, categories, dictionary, outputs, showsCache, styles, templateCategories, templates } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Card from "../../drawer/Card.svelte"
    import TemplateSlide from "../../drawer/pages/TemplateSlide.svelte"
    import { keysToID, sortByName } from "../../helpers/array"
    import { history } from "../../helpers/history"
    import { getResolution } from "../../helpers/output"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    $: show = $showsCache[$activeShow?.id || ""]
    // the template of a category is used in place of the one set on the song
    $: categoryTemplate = $categories[show?.category || ""]?.template || ""
    $: activeId = categoryTemplate || show?.settings?.template || ""

    $: resolution = getResolution(null, { $outputs, $styles })
    $: list = sortByName(keysToID($templates).filter((a) => a.name && a.settings?.mode !== "text" && a.settings?.mode !== "item" && !$templateCategories[a.category || ""]?.isArchive))

    // the slides of the templates are drawn a few at a time
    let shown = 4
    $: if (shown < list.length) setTimeout(() => (shown += 6), 40)

    function apply(id: string) {
        if (!$activeShow || categoryTemplate || id === activeId) return
        history({ id: "TEMPLATE", newData: { id, data: { createItems: true } }, location: { page: "none", override: "show#" + $activeShow.id } })
    }

    function edit() {
        activeDrawerTab.set("templates")
        activeEdit.set({ type: "template", id: activeId, items: [] })
        activePage.set("edit")
    }
</script>

<div class="theme">
    <p class="hint">{translateText(categoryTemplate ? "nt.theme_from_category" : "nt.theme_hint", $dictionary)}</p>

    <div class="grid" class:disabled={!!categoryTemplate}>
        {#each list as template, i (template.id)}
            <div class="card">
                <Card width={100} active={template.id === activeId} label={template.name} color={template.color} {resolution} on:click={() => apply(template.id)}>
                    {#if i < shown}
                        <TemplateSlide templateId={template.id} {template} preview />
                    {/if}
                </Card>
            </div>
        {/each}
    </div>

    {#if activeId && $templates[activeId]}
        <MaterialButton variant="outlined" icon="edit" on:click={edit}>{translateText("nt.edit_theme", $dictionary)}</MaterialButton>
    {/if}
</div>

<style>
    .theme {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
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
    .grid.disabled {
        opacity: 0.5;
        pointer-events: none;
    }
    .card {
        min-width: 0;
    }
</style>
