<!-- NT Show: shows how many slides the edit tools will change, and selects all of them in one click -->

<script lang="ts">
    import { activeEdit, activeShow, dictionary, selected, showsCache } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import Icon from "../../helpers/Icon.svelte"
    import { getLayoutRef } from "../../helpers/show"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { getEditIndexes } from "../scripts/multiSlide"

    $: slideCount = getLayoutRef("active", $showsCache).length
    $: editCount = getEditIndexes({ $activeEdit, $selected, $showsCache }).length

    function selectAllSlides() {
        const showId = $activeShow?.id
        selected.set({ id: "slide", data: getLayoutRef().map((_, index) => ({ index, showId })) })
    }

    function clearSelection() {
        selected.set({ id: null, data: [] })
    }
</script>

{#if editCount > 1}
    <div class="bar active">
        <Icon id="slide" size={0.9} white />
        <p>{translateText("nt.edit_many_slides", $dictionary).replace("{count}", editCount.toString())}</p>
        <MaterialButton icon="close" title="nt.edit_one_slide" style="padding: 6px;" on:click={clearSelection} white />
    </div>
{:else if slideCount > 1}
    <div class="bar">
        <MaterialButton icon="slide" title="nt.edit_all_slides_tip" style="width: 100%;padding: 6px 10px;font-size: 0.85em;" on:click={selectAllSlides}>
            {translateText("nt.edit_all_slides", $dictionary)}
        </MaterialButton>
    </div>
{/if}

<style>
    .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;

        min-height: 32px;
        border-bottom: 1px solid var(--primary-lighter);
    }

    .bar.active {
        padding-inline-start: 12px;
        background-color: var(--secondary-opacity);
        border-bottom-color: var(--secondary);
    }

    p {
        flex: 1;
        font-size: 0.85em;
        white-space: normal;
    }
</style>
