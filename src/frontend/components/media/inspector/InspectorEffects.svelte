<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { uid } from "uid"
    import type { MediaStyle } from "../../../../types/Main"
    import { special } from "../../../stores"
    import { addFilterString } from "../../edit/scripts/textStyle"
    import EditValues from "../../edit/tools/EditValues.svelte"
    import { filterSections } from "../../edit/values/media"
    import { clone } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../../inputs/MaterialTextInput.svelte"

    export let settings: MediaStyle

    const dispatch = createEventDispatcher()
    const setFilter = (filter: string) => dispatch("change", { filter: filter || undefined })

    // PRESETS

    type Preset = { id: string; name: string; filter: string }
    const builtIn: Preset[] = [
        { id: "none", name: "inspector.effect_none", filter: "" },
        { id: "gray", name: "inspector.effect_gray", filter: "grayscale(1)" },
        { id: "sepia", name: "inspector.effect_sepia", filter: "sepia(1)" },
        { id: "dark", name: "inspector.effect_dark", filter: "brightness(0.5)" },
        { id: "blur", name: "inspector.effect_blur", filter: "blur(12px)" },
        { id: "vivid", name: "inspector.effect_vivid", filter: "contrast(1.2) saturate(1.5)" }
    ]
    $: saved = ($special.ntMediaEffects || []) as Preset[]

    const normalize = (filter = "") => filter.split(" ").filter(Boolean).sort().join(" ")
    $: current = normalize(settings.filter)

    let name = ""
    $: isSaved = [...builtIn, ...saved].some((a) => normalize(a.filter) === current)
    function save() {
        if (!name.trim() || !settings.filter) return
        special.update((a) => ({ ...a, ntMediaEffects: [...(a.ntMediaEffects || []), { id: uid(6), name: name.trim(), filter: settings.filter }] }))
        name = ""
    }
    function remove(id: string) {
        special.update((a) => ({ ...a, ntMediaEffects: (a.ntMediaEffects || []).filter((preset: Preset) => preset.id !== id) }))
    }

    function changed(e: any) {
        const input = e.detail
        const value = input.values.value?.id !== undefined ? input.values.value.id : input.values.value
        setFilter(addFilterString(settings.filter || "", [input.key, value]))
    }
</script>

<div class="presets">
    {#each builtIn as preset}
        <MaterialButton small variant="outlined" isActive={current === normalize(preset.filter)} on:click={() => setFilter(preset.filter)}><T id={preset.name} /></MaterialButton>
    {/each}
    {#each saved as preset (preset.id)}
        <span class="saved">
            <MaterialButton small variant="outlined" isActive={current === normalize(preset.filter)} on:click={() => setFilter(preset.filter)}>{preset.name}</MaterialButton>
            <MaterialButton small icon="close" title="actions.delete" on:click={() => remove(preset.id)} white />
        </span>
    {/each}
</div>

{#if !isSaved}
    <div class="save">
        <MaterialTextInput label="inspector.effect_name" value={name} on:input={(e) => (name = e.detail)} />
        <MaterialButton variant="outlined" icon="save" disabled={!name.trim()} on:click={save}><T id="inspector.effect_save" /></MaterialButton>
    </div>
{/if}

<EditValues sections={clone(filterSections)} item={settings} on:change={changed} />

<style>
    .presets {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-bottom: 10px;
    }
    .saved,
    .save {
        display: flex;
        align-items: center;
    }
    .save {
        gap: 5px;
        margin-bottom: 10px;
    }
</style>
