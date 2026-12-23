<!-- NT Show: timer, time on the screen and target of a stage message (the panel and the macro use the same) -->

<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { translateText } from "../../../utils/language"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import { DEFAULT_SECONDS, getMessageInputs, type MessageOptions } from "./screenMessage"

    export let value: MessageOptions
    export let mainDisabled = false

    const options = getMessageInputs(translateText)

    const dispatch = createEventDispatcher()
    const change = (key: keyof MessageOptions, newValue: number | boolean) => dispatch("change", { key, value: newValue })
</script>

<div class="row">
    <MaterialDropdown label="nt.message_timer" options={options.countdown} value={(value.countdown || 0).toString()} on:change={(e) => change("countdown", Number(e.detail))} />
    <MaterialDropdown label="nt.message_stays" options={options.seconds} value={(value.seconds ?? DEFAULT_SECONDS).toString()} on:change={(e) => change("seconds", Number(e.detail))} />
</div>
<MaterialToggleSwitch small label="nt.message_main" checked={value.main && !mainDisabled} disabled={mainDisabled} on:change={(e) => change("main", e.detail)} />

<style>
    .row {
        display: flex;
        gap: 6px;
    }
    .row > :global(*) {
        flex: 1;
        min-width: 0;
    }
</style>
