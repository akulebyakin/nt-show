<script lang="ts">
    export let settings: { [key: string]: any } = {}
    export let active = false

    // not added before it is used for the first time
    let used = false
    $: if (active) used = true

    // start transparent to fade in the first time as well
    let visible = false
    $: if (used) requestAnimationFrame(() => (visible = active))
</script>

{#if used}
    <div class="fill" class:active={visible && active} class:rainbow={settings.rainbow} style="background-color: {settings.color};--opacity: {settings.opacity ?? 0.8};" />
{/if}

<style>
    .fill {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background-color: black;
        pointer-events: none;

        opacity: 0;
        visibility: hidden;
        transition:
            opacity 0.35s ease,
            background-color 0.35s ease,
            visibility 0s 0.35s;
    }
    .fill.active {
        opacity: var(--opacity);
        visibility: visible;
        transition:
            opacity 0.35s ease,
            background-color 0.35s ease;
    }

    .fill.rainbow.active {
        animation: rainbow 24s linear infinite;
    }

    @keyframes rainbow {
        0%,
        100% {
            background-color: #ff3b4e;
        }
        16% {
            background-color: #ff9f1c;
        }
        33% {
            background-color: #3ddc84;
        }
        50% {
            background-color: #22c7e8;
        }
        66% {
            background-color: #4c6fff;
        }
        83% {
            background-color: #c44cff;
        }
    }
</style>
