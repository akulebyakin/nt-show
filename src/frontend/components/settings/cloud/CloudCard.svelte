<script lang="ts">
    import { dictionary } from "../../../stores"
    import { translateText } from "../../../utils/language"

    export let title: string
</script>

<section>
    <h3>{translateText(title, $dictionary)}</h3>
    <slot />
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        min-height: 0;

        background-color: var(--primary);
        border: 1px solid var(--border);
        border-radius: 10px;
        overflow: hidden;
    }

    h3 {
        flex-shrink: 0;
        padding: 14px 16px;

        font-size: 1em;
        font-weight: 600;
        color: var(--text);
        border-bottom: 1px solid var(--border);
    }
</style>
