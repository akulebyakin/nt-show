<script lang="ts">
    import { actions, special } from "../../../stores"
    import { getAllBindings, saveBindings } from "../../../utils/keybindings/actions"
    import { translateText } from "../../../utils/language"
    import { confirmCustom } from "../../../utils/popup"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    async function resetAll() {
        if (!(await confirmCustom(translateText("nt.keys_reset_all_confirm")))) return
        saveBindings(getAllBindings({}, $actions))
    }
</script>

{#if $special.keybindings}
    <MaterialButton icon="reset" on:click={resetAll}>
        <T id="nt.keys_reset_all" />
    </MaterialButton>
{/if}
