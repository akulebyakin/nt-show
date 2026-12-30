<!-- NT Show: a timer was dropped on a slide with other content -->

<script lang="ts">
    import { popupData } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import MaterialMultiChoice from "../../inputs/MaterialMultiChoice.svelte"

    const places = [
        { id: "slide", name: translateText("nt.timer_on_slide"), icon: "overlays" },
        { id: "new", name: translateText("nt.timer_new_slide"), icon: "add" }
    ]

    function choose(id: string) {
        popupData.set({ id: "timer_drop", value: id })
    }
</script>

<MaterialMultiChoice options={places} on:click={(e) => choose(e.detail)} />
