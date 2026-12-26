<!-- Screens and windows chosen in the system window (Linux with Wayland), see pickScreen.ts -->
<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { outputs } from "../../../stores"
    import Icon from "../../helpers/Icon.svelte"
    import { findMatchingOut } from "../../helpers/output"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import SelectElem from "../../system/SelectElem.svelte"
    import Card from "../Card.svelte"
    import { pickedScreens, pickingScreen, pickScreen, type PickedScreen } from "./pickScreen"

    const dispatch = createEventDispatcher()
    function click(event: any, screen: PickedScreen) {
        dispatch("click", { event: event.detail || event, screen })
    }
</script>

<!-- no live picture in the tile: each extra capture could make the system ask again -->
{#each $pickedScreens as screen (screen.id)}
    <Card class="context #screen_card" outlineColor={findMatchingOut(screen.id, $outputs)} active={findMatchingOut(screen.id, $outputs) !== null} on:click={(e) => click(e, screen)} title={screen.name} label={screen.name} icon="screen" white={false} showPlayOnHover>
        <SelectElem style="display: flex;align-items: center;justify-content: center;height: 100%;" id="screen" data={{ id: screen.id, type: "screen", name: screen.name }} draggable>
            <Icon id="screen" size={3} white />
        </SelectElem>
    </Card>
{/each}

<div class="pick">
    <MaterialButton variant="outlined" icon="screen" disabled={$pickingScreen} on:click={pickScreen}>
        <T id="nt.pick_screen" />
    </MaterialButton>
    <p><T id="nt.pick_screen_tip" /></p>
</div>

<style>
    .pick {
        width: 100%;
        padding: 20px;

        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
    }

    .pick p {
        opacity: 0.6;
        font-size: 0.9em;
    }
</style>
