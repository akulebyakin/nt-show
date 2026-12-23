<!-- NT Show: what a background video does when it ends -->

<script lang="ts">
    import { dictionary, special } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import { DEFAULT_BACKGROUND_END, getBackgroundEnd } from "./videoRepeatData"

    $: options = [
        { value: "freeze", label: translateText("nt.background_end_freeze", $dictionary) },
        { value: "clear", label: translateText("nt.background_end_clear", $dictionary) },
        { value: "repeat", label: translateText("nt.background_end_repeat", $dictionary) }
    ]

    function update(e: any) {
        special.update((a) => ({ ...a, backgroundVideoEnd: getBackgroundEnd(e.detail) }))
    }
</script>

<MaterialDropdown label="nt.background_video_end" value={getBackgroundEnd($special.backgroundVideoEnd)} defaultValue={DEFAULT_BACKGROUND_END} {options} on:change={update} />
