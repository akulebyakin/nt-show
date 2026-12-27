<script lang="ts">
    import { THIEF_SIZE, type ThiefState } from "./cursorThief"

    // Sonya, the mascot of NT Show. An original character: ginger bob with a loose strand, green eyes and a yellow hoodie.
    export let state: ThiefState
    export let facing: "left" | "right" = "left"

    $: sitting = state === "fall" || state === "rest" || state === "sleep"
</script>

<div class="sonya {state}" style="width: {THIEF_SIZE.width}px;height: {THIEF_SIZE.height}px;{facing === 'right' ? 'transform: scaleX(-1);' : ''}" aria-hidden="true">
    <!-- drawn facing left, the hands are at 8,50 when she pulls -->
    <svg viewBox="0 0 72 84" width="100%" height="100%">
        <g class="figure">
            <!-- legs -->
            {#if sitting}
                <g stroke="#ffe0cc" stroke-width="6" stroke-linecap="round">
                    <path d="M34 70 L20 74" />
                    <path d="M40 71 L27 77" />
                </g>
                <g stroke="#fff" stroke-width="6.4">
                    <path d="M25 72.6 L19 74.3" />
                    <path d="M32 75 L26 77.2" />
                </g>
                <ellipse cx="16" cy="73" rx="4" ry="5" fill="#d9483b" />
                <ellipse cx="23" cy="77" rx="4" ry="5" fill="#d9483b" />
            {:else}
                <g class="leg one">
                    <path d="M32 64 L31 75" stroke="#ffe0cc" stroke-width="6" stroke-linecap="round" />
                    <path d="M31.4 70 L31 75" stroke="#fff" stroke-width="6.4" />
                    <path d="M25 80 Q25 75 31 75 L35 75 L35 80 Z" fill="#d9483b" />
                </g>
                <g class="leg two">
                    <path d="M41 64 L42 75" stroke="#ffe0cc" stroke-width="6" stroke-linecap="round" />
                    <path d="M41.6 70 L42 75" stroke="#fff" stroke-width="6.4" />
                    <path d="M36 80 Q36 75 42 75 L46 75 L46 80 Z" fill="#d9483b" />
                </g>
            {/if}

            <g class="upper" class:sitting>
                <!-- denim shorts and hoodie -->
                <path d="M27 57 L47 57 L48 67 L38.5 68 L37 64 L35.5 68 L26 67 Z" fill="#3d5a8a" />
                <path d="M28 43 Q37 39 46 43 L49 60 Q37 64 25 60 Z" fill="#ffc53d" />
                <path d="M25.6 57 Q37 61 48.5 57 L49 60.5 Q37 64.5 25 60.5 Z" fill="#e8a51f" />
                <path d="M31 54 Q37 52 43 54 L44 59 Q37 60.5 30 59 Z" fill="#f2b32c" />
                <path d="M34 45 L33.5 51 M39 45 L39.5 51" stroke="#fff" stroke-width="1.3" stroke-linecap="round" />

                <!-- arms -->
                <g class="arms" fill="none" stroke="#f2b32c" stroke-width="5.8" stroke-linecap="round">
                    {#if state === "tug"}
                        <path d="M43 47 L13 51" />
                        <path d="M31 47 L13 48" />
                        <circle cx="9" cy="50" r="3.6" fill="#ffe0cc" stroke="none" />
                    {:else if state === "proud"}
                        <path d="M30 48 L15 38" />
                        <path d="M44 48 L59 38" />
                        <circle cx="12" cy="36" r="3.2" fill="#ffe0cc" stroke="none" />
                        <circle cx="62" cy="36" r="3.2" fill="#ffe0cc" stroke="none" />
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

                <!-- the hood behind the neck -->
                <path d="M25 44 Q37 51 50 43 Q50 38 46 38 L28 38 Q24 39 25 44 Z" fill="#e8a51f" />

                <!-- head -->
                <g class="head">
                    <!-- short bob, the ends curl outwards -->
                    <path d="M14 27 C12 7 25 0 37 0 C52 0 61 10 59 27 C59 34 60 38 64 41 C59 44 54 43 51 40 L22 41 C19 44 14 44 10 41 C14 38 14.5 33 14 27 Z" fill="#c9552b" />
                    <path d="M17 26 C17 14 27 11 35 11 C47 11 53 18 53 28 C53 38 44 44 34.5 44 C25 44 17 37 17 26 Z" fill="#ffe8d9" />
                    <!-- fringe swept to one side -->
                    <path d="M15.5 29 C14 11 25 3 37 3 C50 3 57 12 55.5 31 C53 28 51.5 24 51 20 C41 22 31 19 26 13 C25 19 20 23 15.5 29 Z" fill="#e8713a" />
                    <path d="M31 7 Q41 5 48 11" fill="none" stroke="#ffa56b" stroke-width="2.2" stroke-linecap="round" />
                    <path class="strand" d="M36 4 C33 -3 38 -8 45 -6 C41 -5 39 -2 40 4 Z" fill="#e8713a" />
                    <!-- star clip -->
                    <path d="M50 12 L51.6 15.3 L55.2 15.8 L52.6 18.3 L53.2 21.9 L50 20.2 L46.8 21.9 L47.4 18.3 L44.8 15.8 L48.4 15.3 Z" fill="#ffe066" stroke="#d99a1c" stroke-width="0.6" />

                    <ellipse cx="21.5" cy="36" rx="3" ry="1.7" fill="#ff8f80" opacity="0.75" />
                    <ellipse cx="45" cy="36" rx="3.4" ry="1.8" fill="#ff8f80" opacity="0.75" />
                    <g fill="#d98a63">
                        <circle cx="30" cy="34.5" r="0.6" />
                        <circle cx="32.2" cy="35.2" r="0.6" />
                        <circle cx="34.4" cy="34.5" r="0.6" />
                    </g>

                    {#if state === "tug"}
                        <g fill="none" stroke="#3a2430" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M22 26.5 L27.5 30 L22 33" />
                            <path d="M43 26.5 L37.5 30 L43 33" />
                        </g>
                        <!-- clenched teeth -->
                        <rect x="28" y="37" width="8.5" height="4" rx="1.6" fill="#fff" stroke="#8f3038" stroke-width="1.1" />
                        <path d="M31 37 V41 M33.6 37 V41" stroke="#8f3038" stroke-width="0.7" />
                    {:else if state === "fall"}
                        <g fill="none" stroke="#3a2430" stroke-width="2" stroke-linecap="round">
                            <path d="M22.5 27.5 L28 33 M28 27.5 L22.5 33" />
                            <path d="M37 27.5 L42.5 33 M42.5 27.5 L37 33" />
                        </g>
                        <ellipse cx="32" cy="39.5" rx="2.6" ry="2.8" fill="#a3434a" />
                    {:else if state === "sleep"}
                        <g fill="none" stroke="#3a2430" stroke-width="2" stroke-linecap="round">
                            <path d="M22 30 Q25 33 28 30" />
                            <path d="M37 30 Q40 33 43 30" />
                        </g>
                        <ellipse cx="32" cy="39" rx="1.7" ry="1.4" fill="#a3434a" />
                    {:else if state === "proud"}
                        <g fill="none" stroke="#3a2430" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21.5 31.5 Q25 26 28.5 31.5" />
                            <path d="M36.5 31.5 Q40 26 43.5 31.5" />
                        </g>
                        <path d="M27 36 Q32.3 45 37.5 36 Z" fill="#a3434a" />
                        <path d="M28.6 36 H36 L35.3 37.6 H29.3 Z" fill="#fff" />
                    {:else}
                        <g class="eyes">
                            <ellipse cx="25" cy="30" rx="3.8" ry="5.2" fill="#3a2430" />
                            <ellipse cx="40" cy="30" rx="4" ry="5.2" fill="#3a2430" />
                            <ellipse cx="25" cy="32" rx="2.7" ry="2.8" fill="#4fb053" />
                            <ellipse cx="40" cy="32" rx="2.9" ry="2.8" fill="#4fb053" />
                            <circle cx="23.7" cy="27.8" r="1.6" fill="#fff" />
                            <circle cx="38.6" cy="27.8" r="1.6" fill="#fff" />
                            <circle cx="26.4" cy="33" r="0.8" fill="#fff" />
                            <circle cx="41.5" cy="33" r="0.8" fill="#fff" />
                        </g>
                        {#if state === "rest"}
                            <!-- pouting -->
                            <path d="M21 23.5 L27 21.5 M44 23.5 L38 21.5" stroke="#a8441f" stroke-width="1.6" stroke-linecap="round" />
                            <path d="M29.5 40.5 Q32 37.5 34.5 40.5" fill="none" stroke="#a3434a" stroke-width="1.8" stroke-linecap="round" />
                            <path class="tear" d="M45.5 35 q2.4 3.4 0 5 q-2.4 -1.6 0 -5" fill="#7cc4ff" />
                        {:else if state === "run"}
                            <path d="M21 21.5 L27 23.5 M44 21.5 L38 23.5" stroke="#a8441f" stroke-width="1.6" stroke-linecap="round" />
                            <path d="M28 36.5 Q32.3 44 36.5 36.5 Z" fill="#a3434a" />
                        {:else}
                            <path d="M29 37.5 Q32.3 40.5 35.5 37.5" fill="none" stroke="#a3434a" stroke-width="1.8" stroke-linecap="round" />
                        {/if}
                    {/if}
                </g>
            </g>

            {#if state === "tug"}
                <g fill="#7cc4ff">
                    <path class="sweat" d="M58 5 q3 4 0 6 q-3 -2 0 -6" />
                    <path class="sweat late" d="M64 12 q3 4 0 6 q-3 -2 0 -6" />
                </g>
            {/if}
        </g>

        {#if state === "fall"}
            <g class="stars" fill="#ffd24c">
                <circle cx="22" cy="-2" r="2" />
                <circle cx="37" cy="-7" r="2.4" />
                <circle cx="52" cy="-1" r="2" />
            </g>
        {:else if state === "proud"}
            <g class="sparkles" fill="#ffe066">
                <path d="M4 16 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" />
                <path d="M68 12 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" />
            </g>
        {:else if state === "sleep"}
            <!-- turned back when she is mirrored, so the letters are readable -->
            <g class="snore" transform={facing === "right" ? "translate(126 0) scale(-1 1)" : null} fill="#9fc2ff" font-size="12" font-weight="bold">
                <text x="59" y="10">z</text>
                <text class="late" x="65" y="3">z</text>
            </g>
        {/if}
    </svg>
</div>

<style>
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
    .run .strand {
        animation: stream 0.28s ease-in-out infinite alternate;
        transform-origin: 36px 6px;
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

    .tear {
        animation: drip 1.1s ease-in infinite;
    }

    /* PROUD */
    .proud .figure {
        animation: jump 0.24s ease-out infinite alternate;
    }
    .sparkles path {
        animation: twinkle 0.3s ease-in-out infinite alternate;
    }
    .sparkles path:nth-child(2) {
        animation-direction: alternate-reverse;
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
    @keyframes drip {
        from {
            transform: translateY(0);
            opacity: 1;
        }
        to {
            transform: translateY(7px);
            opacity: 0;
        }
    }
    @keyframes jump {
        to {
            transform: translateY(-6px);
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
