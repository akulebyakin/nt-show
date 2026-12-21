<script lang="ts">
    import { translateText } from "../../utils/language"
    import { dictionary } from "../../stores"

    export let active = false
</script>

<button type="button" class="favorite-star" class:active tabindex="-1" aria-pressed={active} data-title={translateText(active ? "actions.remove_favorite" : "actions.add_favorite", $dictionary)} on:click>
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
    </svg>
</button>

<style>
    button {
        flex-shrink: 0;
        display: flex;
        /* larger click area without making the row taller */
        margin: -0.5rem -0.5rem -0.5rem auto;
        padding: 0.5rem;

        background: none;
        border: none;
        cursor: pointer;
        opacity: 0.35;
    }
    button:hover,
    button.active {
        opacity: 1;
    }

    path {
        fill: none;
        stroke: var(--text);
        stroke-width: 1.6;
        stroke-linejoin: round;
    }
    .active path {
        fill: #ffc83d;
        stroke: #ffc83d;
    }
</style>
