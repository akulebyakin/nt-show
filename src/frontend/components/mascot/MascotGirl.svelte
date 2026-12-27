<script lang="ts">
    import { THIEF_SIZE, type ThiefState } from "./cursorThief"

    // Iskra ("spark"), the mascot of NT Show. An original character: the sound girl of the team, with puffy mint pigtails
    // that turn lilac at the ends, big headphones, a warm navy jacket with a glowing stripe and wide trousers.
    export let state: ThiefState
    export let facing: "left" | "right" = "left"

    $: sitting = state === "fall" || state === "rest" || state === "sleep"
</script>

<div class="mascot {state}" style="width: {THIEF_SIZE.width}px;height: {THIEF_SIZE.height}px;{facing === 'right' ? 'transform: scaleX(-1);' : ''}" aria-hidden="true">
    <!-- drawn facing left, the hands are at 8,50 when she pulls -->
    <svg viewBox="0 0 72 84" width="100%" height="100%">
        <g class="figure">
            <!-- legs -->
            {#if sitting}
                <g stroke="#5a5480" stroke-width="7.5" stroke-linecap="round">
                    <path d="M34 70 L21 73.5" />
                    <path d="M40 71 L28 76.5" />
                </g>
                <ellipse cx="15.5" cy="73" rx="4.2" ry="5.4" fill="#f4f4fa" />
                <ellipse cx="22.5" cy="77" rx="4.2" ry="5.4" fill="#f4f4fa" />
                <path d="M12 70 Q10.6 73.5 12.4 77 M19 74 Q17.6 77.5 19.4 81" fill="none" stroke="#ff6f61" stroke-width="1.6" stroke-linecap="round" />
            {:else}
                <g class="leg one">
                    <path d="M32 64 L31 73.5" stroke="#5a5480" stroke-width="8" stroke-linecap="round" />
                    <path d="M24.5 80 Q24.5 74 31 74 L35 74 L35 80 Z" fill="#f4f4fa" />
                    <path d="M24.7 80 H34.8" stroke="#ff6f61" stroke-width="2" stroke-linecap="round" />
                </g>
                <g class="leg two">
                    <path d="M41 64 L42 73.5" stroke="#5a5480" stroke-width="8" stroke-linecap="round" />
                    <path d="M35.5 80 Q35.5 74 42 74 L46 74 L46 80 Z" fill="#f4f4fa" />
                    <path d="M35.7 80 H45.8" stroke="#ff6f61" stroke-width="2" stroke-linecap="round" />
                </g>
            {/if}

            <g class="upper" class:sitting>
                <!-- wide trousers and a puffer jacket, zipped up -->
                <path d="M27 58 L47 58 L48.5 68 Q37 70.5 25.5 68 Z" fill="#5a5480" />
                <path d="M27 43 Q37 38 47 43 Q53 52 50.5 61 Q37 66.5 23.5 61 Q21 52 27 43 Z" fill="#2c3763" />
                <path d="M24 49.5 Q37 54.5 50.5 49.5 M22.9 55.5 Q37 61 51.3 55.5" fill="none" stroke="#1f2849" stroke-width="1.3" />
                <path d="M23.4 59.6 Q37 65.2 50.8 59.6" fill="none" stroke="#5ff0ff" stroke-width="1.7" stroke-linecap="round" />
                <path d="M35 44 L34.4 63" stroke="#ff6f61" stroke-width="1.3" stroke-linecap="round" />

                <!-- arms -->
                <g class="arms" fill="none" stroke="#36437a" stroke-width="7" stroke-linecap="round">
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

                <!-- high collar -->
                <path d="M25.5 45.5 Q37 52 49.5 44.5 Q50 38 46 37 L28 37 Q24.5 39 25.5 45.5 Z" fill="#1f2849" />
                <path d="M26.5 44 Q37 49.5 48.8 43.2" fill="none" stroke="#5ff0ff" stroke-width="1.1" stroke-linecap="round" />

                <!-- head -->
                <g class="head">
                    <!-- pigtails -->
                    <g class="strand">
                        <path d="M52 9 C60 1 72 6 73 18 C74 27 71 32 73 39 C66 40 60 35 59 27 C58 20 56 15 52 14 Z" fill="#7fe0bf" />
                        <path d="M72 27 C71.6 32 71.5 35 73 39 C67 40 62 36.5 60 31 C64 32 69 30.5 72 27 Z" fill="#b79cf2" />
                        <path d="M61 8 Q67 11 67 20" fill="none" stroke="#c6f7e4" stroke-width="1.8" stroke-linecap="round" />
                    </g>
                    <g class="strand">
                        <path d="M20 9 C12 1 1 6 0 18 C-1 27 2 32 0 39 C7 40 12 35 13 27 C14 20 16 15 20 14 Z" fill="#6bcfae" />
                        <path d="M1 27 C1.4 32 1.5 35 0 39 C6 40 10.5 36.5 12.5 31 C8.5 32 4 30.5 1 27 Z" fill="#a184e3" />
                    </g>
                    <path d="M15.5 28 C13.5 8 25 1 37 1 C51 1 59 11 57 29 C56 37 50 42 44 43 L26 43 C20 41 16.5 36 15.5 28 Z" fill="#5cbf9f" />
                    <path d="M17 26 C17 14 27 11 35 11 C47 11 53 18 53 28 C53 38 44 44 34.5 44 C25 44 17 37 17 26 Z" fill="#ffe8d9" />
                    <!-- fringe in pointed locks -->
                    <path d="M16 29 C14 11 25 3 37 3 C50 3 57.5 12 55 31 C52.5 28 51 24.5 50.5 20 C48.5 22.5 46.5 24 44 25 C44 21.5 43 19 41.5 17 C38.5 20.5 34.5 23 30.5 24 C31 21 30.5 18.5 29.5 16.5 C26 21 20.5 23 16 29 Z" fill="#8decc9" />
                    <path d="M27 9 Q36 4.5 46 9" fill="none" stroke="#d4fbec" stroke-width="2.2" stroke-linecap="round" />
                    <!-- headphones -->
                    <path d="M16.5 25 C13 -5 59 -6 56.5 25" fill="none" stroke="#f4f4fa" stroke-width="3.4" stroke-linecap="round" />
                    <rect x="12.5" y="21" width="6" height="12" rx="3" fill="#ff6f61" />
                    <rect x="52.5" y="20" width="8" height="14" rx="4" fill="#ff6f61" />
                    <rect x="55" y="23.5" width="3" height="7" rx="1.5" fill="#5ff0ff" />

                    <ellipse cx="21.5" cy="36" rx="3" ry="1.7" fill="#ff8f80" opacity="0.75" />
                    <ellipse cx="45" cy="36" rx="3.4" ry="1.8" fill="#ff8f80" opacity="0.75" />
                    <!-- a plaster, she falls a lot -->
                    <path d="M30 35.2 L34.6 34.6" stroke="#f0a877" stroke-width="2.4" stroke-linecap="round" />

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
                            <ellipse cx="25" cy="32" rx="2.7" ry="2.8" fill="#9b6cf0" />
                            <ellipse cx="40" cy="32" rx="2.9" ry="2.8" fill="#9b6cf0" />
                            <circle cx="23.7" cy="27.8" r="1.6" fill="#fff" />
                            <circle cx="38.6" cy="27.8" r="1.6" fill="#fff" />
                            <circle cx="26.4" cy="33" r="0.8" fill="#fff" />
                            <circle cx="41.5" cy="33" r="0.8" fill="#fff" />
                        </g>
                        {#if state === "rest"}
                            <!-- pouting -->
                            <path d="M21 23.5 L27 21.5 M44 23.5 L38 21.5" stroke="#3d8f76" stroke-width="1.6" stroke-linecap="round" />
                            <path d="M29.5 40.5 Q32 37.5 34.5 40.5" fill="none" stroke="#a3434a" stroke-width="1.8" stroke-linecap="round" />
                            <path class="tear" d="M45.5 35 q2.4 3.4 0 5 q-2.4 -1.6 0 -5" fill="#7cc4ff" />
                        {:else if state === "run"}
                            <path d="M21 21.5 L27 23.5 M44 21.5 L38 23.5" stroke="#3d8f76" stroke-width="1.6" stroke-linecap="round" />
                            <path d="M28 36.5 Q32.3 44 36.5 36.5 Z" fill="#a3434a" />
                        {:else}
                            <path d="M29 37.5 Q32.3 40.5 35.5 37.5" fill="none" stroke="#a3434a" stroke-width="1.8" stroke-linecap="round" />
                        {/if}
                    {/if}
                </g>
            </g>

            {#if state === "tug"}
                <g fill="#7cc4ff">
                    <path class="sweat" d="M52 -9 q3 4 0 6 q-3 -2 0 -6" />
                    <path class="sweat late" d="M60 -5 q3 4 0 6 q-3 -2 0 -6" />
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
                <path d="M8 -10 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" />
                <path d="M64 -13 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6 Z" />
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
        transform-origin: 36px 12px;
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
            transform: rotate(-7deg) translateY(-2px);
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
