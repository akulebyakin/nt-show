<!-- NT Show: what a macro or a slide does with the lights -->

<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { activePopup, popupData, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../inputs/MaterialNumberInput.svelte"
    import Tip from "../main/Tip.svelte"
    import { getLightSettings, toLevel } from "./lightData"

    export let actionId: string
    export let value: any = {}

    $: settings = getLightSettings($special.lightkey)
    $: isReady = !!settings.host && (actionId !== "light_scene" || settings.scenes.length > 0)

    const states = [
        { value: "on", label: translateText("nt.light_on") },
        { value: "off", label: translateText("nt.light_off") }
    ]

    const dispatch = createEventDispatcher()
    function update(key: string, newValue: any) {
        dispatch("change", { ...value, [key]: newValue })
    }

    function setUp() {
        popupData.set({})
        activePopup.set("lightkey")
    }
</script>

{#if isReady}
    {#if actionId === "light_scene"}
        <MaterialDropdown label="nt.light_scene" options={settings.scenes.map((a) => ({ value: a.id, label: a.name }))} value={value?.id} on:change={(e) => update("id", e.detail)} />
    {/if}

    {#if actionId === "light_brightness"}
        <MaterialNumberInput label="nt.light_brightness (%)" value={Math.round(toLevel(value?.value) * 100)} max={100} step={5} defaultValue={100} on:change={(e) => update("value", e.detail / 100)} showSlider />
    {:else}
        <MaterialDropdown label="variables.value" options={states} value={value?.value === false ? "off" : "on"} on:change={(e) => update("value", e.detail === "on")} />
    {/if}
{:else}
    <Tip value={settings.host ? "nt.light_no_scenes_tip" : "nt.light_not_connected"} />
    <MaterialButton variant="outlined" icon="light" style="width: 100%;" on:click={setUp}>{translateText("nt.light_set_up")}</MaterialButton>
{/if}
