<!-- NT Show: a light scene for every part of a song and for other moments of the service -->

<script lang="ts">
    import { special } from "../../stores"
    import { translateText } from "../../utils/language"
    import { updateLightSettings } from "./light"
    import { OTHER_MOMENTS, SONG_MOMENTS, type LightMoment } from "./lightAutoData"
    import { getLightSettings } from "./lightData"

    $: settings = getLightSettings($special.lightkey)

    const getLabel = (moment: LightMoment) => translateText(moment === "song" || (OTHER_MOMENTS as readonly string[]).includes(moment) ? `nt.light_moment_${moment}` : `groups.${moment}`)

    function choose(moment: LightMoment, sceneId: string) {
        updateLightSettings({ moments: { ...settings.moments, [moment]: sceneId || undefined } })
    }
</script>

<div class="moments">
    {#each [...SONG_MOMENTS, ...OTHER_MOMENTS] as moment}
        <label class:wide={moment === "song"}>
            <span>{getLabel(moment)}</span>
            <select value={settings.moments[moment] || ""} on:change={(e) => choose(moment, e.currentTarget.value)}>
                <option value="">{translateText("nt.light_keep")}</option>
                {#each settings.scenes as scene (scene.id)}
                    <option value={scene.id}>{scene.name}</option>
                {/each}
            </select>
        </label>
    {/each}
</div>

<style>
    .moments {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px 12px;
    }
    label {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        font-size: 13px;
    }
    label.wide {
        grid-column: 1 / -1;
        margin-bottom: 8px;
    }
    span {
        flex: 1;
        min-width: 0;
    }
    select {
        width: 150px;
        min-height: 28px;
        padding: 0 6px;
        font-family: inherit;
        font-size: 13px;
        color: inherit;
        background-color: var(--control);
        border: 1px solid var(--border);
        border-radius: var(--radius);
    }
    select:focus {
        outline: none;
        border-color: var(--secondary);
    }
</style>
