<script lang="ts">
    import { onMount } from "svelte"
    import { createThief, THIEF_SIZE, updateThief, type Point, type Thief } from "./cursorThief"

    let thief: Thief | null = null
    let pointer: Point | null = null

    let frame = 0
    let timeout: NodeJS.Timeout | null = null
    let lastUpdate = 0

    function update() {
        stop()
        const now = performance.now()
        const elapsed = now - lastUpdate
        lastUpdate = now

        const viewport = { width: window.innerWidth }
        if (!thief) {
            if (!pointer) return
            thief = createThief(pointer, viewport)
        }
        thief = updateThief(thief, pointer, viewport, elapsed)

        // only running needs every frame, the rest is animated by CSS
        if (thief.state === "run") frame = requestAnimationFrame(update)
        else if (thief.timeLeft > 0) timeout = setTimeout(update, thief.timeLeft)
    }

    function stop() {
        cancelAnimationFrame(frame)
        frame = 0
        if (timeout) clearTimeout(timeout)
        timeout = null
    }

    function requestUpdate() {
        if (!frame) frame = requestAnimationFrame(update)
    }

    function pointerMoved(e: MouseEvent) {
        pointer = { x: e.clientX, y: e.clientY }
        requestUpdate()
    }

    function pointerLeft() {
        pointer = null
        requestUpdate()
    }

    onMount(() => {
        // "capture", so she also follows the pointer where a component stops the event
        window.addEventListener("mousemove", pointerMoved, { capture: true, passive: true })
        document.documentElement.addEventListener("mouseleave", pointerLeft)

        return () => {
            stop()
            window.removeEventListener("mousemove", pointerMoved, { capture: true })
            document.documentElement.removeEventListener("mouseleave", pointerLeft)
        }
    })

    $: state = thief?.state
    $: sitting = state === "fall" || state === "rest" || state === "sleep"
</script>

{#if thief}
    <div class="thief {state}" style="width: {THIEF_SIZE.width}px;height: {THIEF_SIZE.height}px;transform: translate({thief.x - THIEF_SIZE.width / 2}px, {thief.y - THIEF_SIZE.height / 2}px) scaleX({thief.facing === 'left' ? 1 : -1});" aria-hidden="true">
        <!-- drawn facing left, the hands are at 8,50 when she pulls -->
        <svg viewBox="0 0 72 84" width="100%" height="100%">
            <g class="figure">
                <!-- pigtails -->
                <path class="tail" d="M50 20 C64 18 70 32 66 50 C64 56 60 57 60 51 C61 42 57 36 50 32 Z" fill="#6b3f2e" />
                <path class="tail back" d="M20 20 C10 20 6 30 9 42 C10 47 14 47 14 42 C14 36 17 33 21 31 Z" fill="#5a3325" />

                <!-- legs -->
                {#if sitting}
                    <g stroke="#2b2f45" stroke-width="6" stroke-linecap="round">
                        <path d="M34 70 L20 74" />
                        <path d="M40 71 L27 77" />
                    </g>
                    <ellipse cx="16" cy="73" rx="4" ry="5" fill="#ff6b6b" />
                    <ellipse cx="23" cy="77" rx="4" ry="5" fill="#ff6b6b" />
                {:else}
                    <g class="leg one">
                        <path d="M32 64 L31 75" stroke="#2b2f45" stroke-width="6" stroke-linecap="round" />
                        <path d="M25 80 Q25 75 31 75 L35 75 L35 80 Z" fill="#ff6b6b" />
                    </g>
                    <g class="leg two">
                        <path d="M41 64 L42 75" stroke="#2b2f45" stroke-width="6" stroke-linecap="round" />
                        <path d="M36 80 Q36 75 42 75 L46 75 L46 80 Z" fill="#ff6b6b" />
                    </g>
                {/if}

                <g class="upper" class:sitting>
                    <!-- hoodie and skirt -->
                    <path d="M28 57 L46 57 L51 68 Q37 72 23 68 Z" fill="#39406b" />
                    <path d="M29 42 Q37 39 45 42 L48 60 Q37 63 26 60 Z" fill="#4c8dff" />
                    <path d="M31 43 Q37 49 43 43" fill="none" stroke="#dce8ff" stroke-width="2.5" stroke-linecap="round" />

                    <!-- arms -->
                    <g class="arms" fill="none" stroke="#3f7ae6" stroke-width="5.5" stroke-linecap="round">
                        {#if state === "tug"}
                            <path d="M43 47 L13 51" />
                            <path d="M31 47 L13 48" />
                            <circle cx="9" cy="50" r="3.6" fill="#ffe0cc" stroke="none" />
                        {:else if sitting}
                            <path d="M31 47 L25 58" />
                            <path d="M43 47 L49 58" />
                            <circle cx="24" cy="61" r="3" fill="#ffe0cc" stroke="none" />
                            <circle cx="50" cy="61" r="3" fill="#ffe0cc" stroke="none" />
                        {:else}
                            <g class="arm one">
                                <path d="M31 47 L22 54" />
                                <circle cx="19" cy="55" r="3" fill="#ffe0cc" stroke="none" />
                            </g>
                            <g class="arm two">
                                <path d="M43 47 L51 54" />
                                <circle cx="54" cy="56" r="3" fill="#ffe0cc" stroke="none" />
                            </g>
                        {/if}
                    </g>

                    <!-- head -->
                    <g class="head">
                        <path d="M16 26 C14 6 28 1 37 2 C50 2 58 12 56 28 C55 38 50 42 44 43 L26 43 C20 40 17 35 16 26 Z" fill="#7d4a36" />
                        <path d="M18 26 C18 14 28 12 35 12 C46 12 52 18 52 28 C52 38 43 44 34 44 C25 44 18 37 18 26 Z" fill="#ffe8d9" />
                        <path d="M17 27 C17 11 27 6 37 6 C48 6 54 14 53 30 C50 27 48 22 47 18 C45 22 43 23 41 24 C41 20 40 18 39 17 C36 22 31 24 27 24 C28 22 28 20 28 18 C24 21 20 23 17 27 Z" fill="#8f5640" />
                        <path d="M26 9 Q35 5 45 10" fill="none" stroke="#b97a5f" stroke-width="2" stroke-linecap="round" />
                        <circle cx="50" cy="16" r="3.5" fill="#ff6b6b" />
                        <circle cx="19" cy="18" r="3" fill="#ff6b6b" />

                        <ellipse cx="22.5" cy="36" rx="2.8" ry="1.6" fill="#ff9a8f" opacity="0.7" />
                        <ellipse cx="44" cy="36" rx="3.2" ry="1.7" fill="#ff9a8f" opacity="0.7" />

                        {#if state === "tug"}
                            <g fill="none" stroke="#3a2430" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M23 27 L28 30 L23 33" />
                                <path d="M42 27 L37 30 L42 33" />
                            </g>
                            <path d="M29 38 Q32 35.5 35 38" fill="none" stroke="#a3434a" stroke-width="1.8" stroke-linecap="round" />
                        {:else if state === "fall"}
                            <g fill="none" stroke="#3a2430" stroke-width="2" stroke-linecap="round">
                                <path d="M23 28 L28 33 M28 28 L23 33" />
                                <path d="M37 28 L42 33 M42 28 L37 33" />
                            </g>
                            <ellipse cx="32" cy="39" rx="2.4" ry="2.8" fill="#a3434a" />
                        {:else if state === "sleep"}
                            <g fill="none" stroke="#3a2430" stroke-width="2" stroke-linecap="round">
                                <path d="M22 30 Q25 33 28 30" />
                                <path d="M37 30 Q40 33 43 30" />
                            </g>
                            <circle cx="32" cy="38" r="1.4" fill="#a3434a" />
                        {:else}
                            <g class="eyes">
                                <ellipse cx="25.5" cy="30" rx="3.4" ry="4.8" fill="#3a2430" />
                                <ellipse cx="39.5" cy="30" rx="3.6" ry="4.8" fill="#3a2430" />
                                <ellipse cx="25.5" cy="32" rx="2.2" ry="2.4" fill="#4c8dff" />
                                <ellipse cx="39.5" cy="32" rx="2.4" ry="2.4" fill="#4c8dff" />
                                <circle cx="24.3" cy="28" r="1.4" fill="#fff" />
                                <circle cx="38.3" cy="28" r="1.4" fill="#fff" />
                            </g>
                            {#if state === "rest"}
                                <path d="M29 39.5 Q32 37 35 39.5" fill="none" stroke="#a3434a" stroke-width="1.8" stroke-linecap="round" />
                            {:else}
                                <path d="M28.5 37 Q32 42.5 35.5 37 Z" fill="#a3434a" />
                            {/if}
                        {/if}
                    </g>
                </g>

                {#if state === "tug"}
                    <g fill="#7cc4ff">
                        <path class="sweat" d="M54 9 q3 4 0 6 q-3 -2 0 -6" />
                        <path class="sweat late" d="M60 14 q3 4 0 6 q-3 -2 0 -6" />
                    </g>
                {/if}
            </g>

            {#if state === "fall"}
                <g class="stars" fill="#ffd24c">
                    <circle cx="24" cy="6" r="2" />
                    <circle cx="37" cy="3" r="2.4" />
                    <circle cx="50" cy="7" r="2" />
                </g>
            {:else if state === "sleep"}
                <!-- turned back when she is mirrored, so the letters are readable -->
                <g class="snore" transform={thief.facing === "right" ? "translate(120 0) scale(-1 1)" : null} fill="#9fc2ff" font-size="12" font-weight="bold">
                    <text x="56" y="16">z</text>
                    <text class="late" x="62" y="9">z</text>
                </g>
            {/if}
        </svg>
    </div>
{/if}

<style>
    .thief {
        position: fixed;
        top: 0;
        left: 0;
        /* above everything in the window, but every click goes through her */
        z-index: 5998;
        pointer-events: none;
    }
    svg {
        display: block;
        overflow: visible;
        filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.5));
    }

    /* RUN */
    .run .figure {
        animation: hop 0.28s ease-in-out infinite alternate;
    }
    .run .leg {
        animation: stride 0.28s ease-in-out infinite alternate;
        transform-origin: 37px 62px;
    }
    .run .arm {
        animation: stride 0.28s ease-in-out infinite alternate;
        transform-origin: 37px 46px;
    }
    .run .two {
        animation-direction: alternate-reverse;
    }
    .run .tail {
        animation: stream 0.28s ease-in-out infinite alternate;
        transform-origin: 48px 22px;
    }

    /* TUG: she swings around her hands, so they stay on the pointer */
    .tug .figure {
        animation: pull 0.55s cubic-bezier(0.3, 0, 0.3, 1) infinite alternate;
        transform-origin: 8px 50px;
    }
    .tug .leg {
        animation: slip 0.275s linear infinite alternate;
        transform-origin: 37px 62px;
    }
    .tug .two {
        animation-direction: alternate-reverse;
    }
    .sweat {
        animation: sweat 0.7s ease-out infinite;
    }
    .late {
        animation-delay: 0.35s;
    }

    /* SITTING */
    .upper.sitting {
        transform: translateY(6px);
    }
    .fall .figure {
        animation: bump 0.35s ease-out;
    }
    .stars circle {
        animation: twinkle 0.4s ease-in-out infinite alternate;
    }
    .stars circle:nth-child(2) {
        animation-direction: alternate-reverse;
    }
    .sleep .head {
        animation: nod 1.8s ease-in-out infinite alternate;
        transform-origin: 36px 44px;
    }
    .snore text {
        animation: snore 2.4s ease-in-out infinite;
    }
    .snore .late {
        animation-delay: 0.6s;
    }

    .eyes {
        animation: blink 3s infinite;
        transform-origin: 32px 31px;
    }

    @keyframes hop {
        to {
            transform: translateY(-4px) rotate(-4deg);
        }
    }
    @keyframes stride {
        from {
            transform: rotate(-28deg);
        }
        to {
            transform: rotate(28deg);
        }
    }
    @keyframes stream {
        to {
            transform: rotate(-14deg);
        }
    }
    @keyframes pull {
        from {
            transform: rotate(2deg);
        }
        to {
            transform: rotate(13deg) scaleX(1.06);
        }
    }
    @keyframes slip {
        from {
            transform: rotate(-26deg);
        }
        to {
            transform: rotate(-6deg);
        }
    }
    @keyframes sweat {
        from {
            transform: translate(0, 0);
            opacity: 1;
        }
        to {
            transform: translate(8px, -8px);
            opacity: 0;
        }
    }
    @keyframes bump {
        from {
            transform: translate(3px, -12px) rotate(14deg);
        }
        70% {
            transform: translateY(2px);
        }
        to {
            transform: none;
        }
    }
    @keyframes twinkle {
        to {
            transform: translateY(-3px);
            opacity: 0.4;
        }
    }
    @keyframes nod {
        to {
            transform: rotate(-7deg) translateY(1.5px);
        }
    }
    @keyframes snore {
        from {
            transform: translate(0, 4px);
            opacity: 0;
        }
        50% {
            opacity: 1;
        }
        to {
            transform: translate(4px, -6px);
            opacity: 0;
        }
    }
    @keyframes blink {
        0%,
        94%,
        100% {
            transform: none;
        }
        97% {
            transform: scaleY(0.1);
        }
    }
</style>
