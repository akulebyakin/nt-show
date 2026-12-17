<script lang="ts">
    export let title: string
    export let subtitle: string = ""
</script>

<header>
    <div class="text">
        {#if subtitle}<p>{subtitle}</p>{/if}
        <h1>{title}</h1>
    </div>
    <slot />
</header>

<style>
    header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 16px 12px;
    }

    .text {
        flex: 1;
        min-width: 0;
    }

    p,
    h1 {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    p {
        font-size: 12px;
        color: var(--phone-muted);
    }
    p::first-letter {
        text-transform: uppercase;
    }
    h1 {
        padding: 0;
        font-size: 20px;
        font-weight: 700;
        text-align: start;
        color: var(--text);
    }
</style>
