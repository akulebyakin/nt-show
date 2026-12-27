<script lang="ts">
    import { dictionary } from "../../../stores"
    import { translateText } from "../../../utils/language"

    export let title: string
</script>

<section>
    <header>
        <h3>{translateText(title, $dictionary)}</h3>
        <!-- small button on the right side of the title -->
        <slot name="action" />
    </header>
    <slot />
</section>

<style>
    section {
        display: flex;
        flex-direction: column;
        min-height: 0;

        background-color: var(--primary);
        border: 1px solid var(--border);
        border-radius: var(--radius);
        overflow: hidden;
    }

    header {
        position: relative;
        flex-shrink: 0;
        border-bottom: 1px solid var(--border);
    }

    h3 {
        padding: 14px 16px;

        font-size: 1em;
        font-weight: 600;
        color: var(--text);
    }
</style>
