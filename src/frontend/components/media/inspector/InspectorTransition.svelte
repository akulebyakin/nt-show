<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import type { MediaStyle } from "../../../../types/Main"
    import type { Transition } from "../../../../types/Show"
    import { transitionData } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { changeTransitionType, DEFAULT_TRANSITIONS } from "../../../utils/showTransitions"
    import { getEffectVariant, slideEffects } from "../../../utils/slideEffects"
    import { easings, transitionTypes } from "../../../utils/transitions"
    import { clone } from "../../helpers/array"
    import T from "../../helpers/T.svelte"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import MaterialDropdown from "../../inputs/MaterialDropdown.svelte"
    import MaterialNumberInput from "../../inputs/MaterialNumberInput.svelte"
    import MaterialToggleSwitch from "../../inputs/MaterialToggleSwitch.svelte"
    import TransitionPreview from "../../main/popups/TransitionPreview.svelte"

    export let settings: MediaStyle

    const dispatch = createEventDispatcher()
    const change = (transition: Transition | undefined) => dispatch("change", { transition })

    $: own = settings.transition
    let hovered = ""

    function toggle(isOn: boolean) {
        if (!isOn) {
            change(undefined)
            return
        }

        const { type, duration, easing, custom } = $transitionData.media?.type ? $transitionData.media : DEFAULT_TRANSITIONS.media
        change(clone({ type, duration, easing, ...(custom ? { custom } : {}) }))
    }

    function changeType(id: string) {
        if (own) change(changeTransitionType(own, id as any, DEFAULT_TRANSITIONS.media.duration))
    }

    $: variants = (own && slideEffects[own.type]?.variants) || []
</script>

<MaterialToggleSwitch label="inspector.own_transition" checked={!!own} defaultValue={false} on:change={(e) => toggle(e.detail)} />

{#if own}
    <InputRow>
        <MaterialNumberInput label="transition.duration" disabled={own.type === "none"} value={(own?.duration ?? 800) / 1000} max={20} step={0.1} on:change={(e) => own && change({ ...own, duration: e.detail * 1000 })} />
        <MaterialDropdown label="transition.easing" disabled={own.type === "none"} options={easings.map((a) => ({ value: a.value, label: translateText(a.label) }))} value={own.easing || "sine"} on:change={(e) => own && change({ ...own, easing: e.detail })} />
    </InputRow>
    {#if variants.length}
        <MaterialDropdown label="transition.variant" options={variants.map((value) => ({ value, label: translateText(`transition.variant_${value}`) }))} value={getEffectVariant(own.type, own.custom)} on:change={(e) => own && change({ ...own, custom: { ...own.custom, direction: e.detail } })} />
    {/if}

    <div class="types">
        {#each transitionTypes as type}
            {@const isActive = type.id === own?.type}
            <div role="none" on:mouseenter={() => (hovered = type.id)} on:mouseleave={() => (hovered = "")}>
                <MaterialButton showOutline={isActive} {isActive} on:click={() => changeType(type.id)}>
                    <TransitionPreview type={type.id} custom={isActive ? own?.custom : undefined} playing={hovered === type.id} />
                    <span class="name"><T id={type.name} /></span>
                </MaterialButton>
            </div>
        {/each}
    </div>
{:else}
    <p class="hint"><T id="inspector.own_transition_tip" /></p>
{/if}

<style>
    .hint {
        padding: 10px 0;
        font-size: 0.85em;
        color: var(--text-muted);
        white-space: normal;
    }

    .types {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
        gap: 5px;
        margin-top: 10px;
    }
    .types :global(button) {
        flex-direction: column;
        justify-content: flex-start;
        gap: 5px;
        width: 100%;
        height: 100%;
        padding: 6px 4px;
        font-weight: normal;
    }
    .name {
        font-size: 0.8em;
        line-height: 1.2;
        text-align: center;
        white-space: normal;
    }
</style>
