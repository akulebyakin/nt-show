<script lang="ts">
    import { onDestroy } from "svelte"
    import type { Draw } from "../../../types/Draw"
    import { draw } from "../../stores"

    export let settings: { [key: string]: any } = {}

    const LIFETIME = 1100
    const INTERVAL = 20

    type Particle = { id: number; x: number; y: number; size: number; moveX: number; moveY: number; turn: number; hue: number }
    let particles: Particle[] = []

    let nextId = 0
    let lastTime = 0
    const timeouts = new Set<NodeJS.Timeout>()
    onDestroy(() => timeouts.forEach((a) => clearTimeout(a)))

    const between = (min: number, max: number) => min + Math.random() * (max - min)

    $: addParticles($draw)
    function addParticles(pos: Draw | null) {
        if (!pos || Date.now() - lastTime < INTERVAL) return
        lastTime = Date.now()

        const added = [createParticle(pos), createParticle(pos), createParticle(pos)]
        particles = [...particles, ...added]

        const timeout = setTimeout(() => {
            timeouts.delete(timeout)
            particles = particles.filter((a) => !added.includes(a))
        }, LIFETIME)
        timeouts.add(timeout)
    }

    // mostly small ones with a few large, slowly spreading and rising
    function createParticle({ x, y }: Draw): Particle {
        const size = (settings.size || 40) / 2 + Math.random() ** 2 * ((settings.size || 40) + 60)
        const angle = between(0, Math.PI * 2)
        const distance = between(20, 110)
        return { id: nextId++, x, y, size, moveX: Math.cos(angle) * distance, moveY: Math.sin(angle) * distance - 40, turn: between(-120, 120), hue: between(-25, 25) }
    }
</script>

{#each particles as p (p.id)}
    <div class="particle" class:glow={settings.glow === true} class:hollow={settings.hollow === true} style="--color: {settings.color || '#4c8dff'};--opacity: {settings.opacity || 0.8};--size: {p.size}px;--move: {p.moveX}px, {p.moveY}px;--turn: {p.turn}deg;--lifetime: {LIFETIME}ms;border-radius: {settings.radius}%;top: {p.y}px;left: {p.x}px;filter: hue-rotate({p.hue}deg);" />
{/each}

<style>
    .particle {
        position: absolute;
        pointer-events: none;
        width: var(--size);
        height: var(--size);
        background-color: var(--color);
        animation: spread var(--lifetime) cubic-bezier(0.15, 0.6, 0.35, 1) both;
    }

    .particle.hollow {
        background-color: transparent;
        border: max(2px, calc(var(--size) * 0.1)) solid var(--color);
    }

    .particle.glow {
        box-shadow: 0 0 var(--size) var(--color);
    }
    .particle.glow:not(.hollow) {
        background-image: radial-gradient(circle, rgb(255 255 255 / 0.75), transparent 65%);
    }

    @keyframes spread {
        0% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.3);
        }
        12% {
            opacity: var(--opacity);
        }
        55% {
            opacity: var(--opacity);
        }
        100% {
            opacity: 0;
            transform: translate(-50%, -50%) translate(var(--move)) rotate(var(--turn)) scale(0.15);
        }
    }
</style>
