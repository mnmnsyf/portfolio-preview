<template>
  <div ref="root" class="work-index" @pointermove="onMove" @pointerleave="onLeave">
    <ul class="work-rows">
      <li v-for="(item, index) in items" :key="item.href">
        <a
          :href="item.href"
          class="work-row"
          :class="{ dim: hovered >= 0 && hovered !== index }"
          @pointerenter="enter(index, $event)"
          @focus="hovered = index"
          @blur="hovered = -1"
        >
          <span class="work-title">{{ t(item.title) }}</span>
          <span class="work-summary">{{ t(item.summary) }}</span>
          <span class="work-kind">{{ t(item.kind) }}</span>
          <span class="work-year tabular">{{ item.year }}</span>
          <span class="work-arrow" aria-hidden="true">→</span>
        </a>
      </li>
    </ul>
    <div
      class="work-preview"
      :class="{ show: hovered >= 0 && pointerFine }"
      :style="{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${tilt}deg)` }"
      aria-hidden="true"
    >
      <img
        v-for="(item, index) in items"
        :key="item.image"
        :src="assetUrl(item.image)"
        alt=""
        loading="lazy"
        :class="{ current: index === hovered, diagram: item.image.endsWith('.svg') }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { assetUrl } from '@/assetUrl'
import { t } from '@/i18n'

const items = [
  {
    title: 'Mandate Order',
    summary: 'Routing for 2,000+ agents, KD-tree connectivity, skill and input systems',
    kind: 'Shipped · UE5 · C++',
    year: '2023–25',
    href: '#/engine/project-mo',
    image: '/project-mo-siege.png',
  },
  {
    title: 'CesiumJS Gaussian Splats',
    summary: 'Progressive accumulation that brings stochastic splats to sorted quality',
    kind: 'Open source · WebGL 2 / GLSL',
    year: '2026',
    href: '#/graphics/cesium-stochastic-splats',
    image: '/cesium-splats-zoom.jpg',
  },
  {
    title: 'ArticulateArena',
    summary: 'Evaluating articulated objects by the motions their joints induce',
    kind: 'Research · co-first author',
    year: '2026',
    href: '#/research/articulatearena',
    image: '/articulatearena-category.png',
  },
  {
    title: 'ANGLE Graphics SDK',
    summary: 'Native C++ EGL bridge to managed OpenGL ES APIs for .NET',
    kind: 'C++ / C# · EGL · GLES',
    year: '2026',
    href: '#/engine/angle-graphics-sdk',
    image: '/angle-sdk-architecture.svg',
  },
  {
    title: 'Path Tracing Denoising',
    summary: 'UE5 training data and a PyTorch denoiser for low-sample path tracing',
    kind: 'UE5 · PyTorch · ongoing',
    year: '2026',
    href: '#/graphics/path-tracing-denoising',
    image: '/denoising-workflow.svg',
  },
  {
    title: 'Mass-Spring Soft Body',
    summary: 'Spring lattice with constraint-based collisions, Euler and RK4',
    kind: 'Simulation · live demo',
    year: '2026',
    href: '#/graphics/jello-simulation',
    image: '/jello-scene.jpg',
  },
  {
    title: 'Inverse Kinematics & Skinning',
    summary: 'Jacobian IK through automatic differentiation, with mesh skinning',
    kind: 'Animation · live demo',
    year: '2026',
    href: '#/graphics/ik-skinning',
    image: '/ik-lbs-vs-dqs.jpg',
  },
]

const root = ref<HTMLElement | null>(null)
const hovered = ref(-1)
const pointerFine = ref(false)
const pos = reactive({ x: 0, y: 0 })
const tilt = ref(0)
const target = { x: 0, y: 0 }
let raf = 0
let running = false
let entering = true

/** The preview trails the pointer with critically damped easing and leans into motion. */
function follow() {
  const dx = target.x - pos.x
  const dy = target.y - pos.y
  pos.x += dx * 0.16
  pos.y += dy * 0.16
  tilt.value += (Math.max(-8, Math.min(8, dx * 0.05)) - tilt.value) * 0.12
  if (Math.abs(dx) + Math.abs(dy) > 0.3 || Math.abs(tilt.value) > 0.05) {
    raf = requestAnimationFrame(follow)
  } else running = false
}

function onMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || !root.value) return
  const rect = root.value.getBoundingClientRect()
  target.x = event.clientX - rect.left
  target.y = event.clientY - rect.top
  if (entering) {
    // Appear under the pointer rather than flying in from the last exit point.
    pos.x = target.x
    pos.y = target.y
    entering = false
  }
  if (!running) {
    running = true
    raf = requestAnimationFrame(follow)
  }
}
function enter(index: number, event: PointerEvent) {
  hovered.value = index
  onMove(event)
}
function onLeave() {
  hovered.value = -1
  entering = true
}

onMounted(() => {
  pointerFine.value =
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<style scoped>
.work-index {
  position: relative;
}
.work-rows {
  border-top: 1px solid var(--text);
}
.work-row {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.3fr) minmax(0, 0.8fr) 64px 20px;
  align-items: baseline;
  gap: 24px;
  padding: 26px 0;
  border-bottom: 1px solid var(--rule);
  color: var(--text);
  transition: opacity 180ms var(--ease-out);
}
.work-row:hover,
.work-row:focus-visible {
  text-decoration: none;
  color: var(--text);
}
.work-row.dim {
  opacity: 0.38;
}
.work-title {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: var(--text-heading);
  line-height: 1.15;
  letter-spacing: var(--heading-tracking);
  transition: transform 200ms var(--ease-out);
}
.work-row:hover .work-title,
.work-row:focus-visible .work-title {
  transform: translateX(8px);
}
.work-summary {
  font-size: var(--text-body);
  line-height: 1.5;
  color: var(--text-muted);
}
.work-kind,
.work-year {
  font-size: var(--text-sm);
  color: var(--text-faint);
}
.work-year {
  text-align: right;
}
.work-arrow {
  color: var(--accent);
  transform: translateX(-8px);
  opacity: 0;
  transition:
    transform 200ms var(--ease-out),
    opacity 200ms var(--ease-out);
}
.work-row:hover .work-arrow,
.work-row:focus-visible .work-arrow {
  transform: none;
  opacity: 1;
}
.work-preview {
  position: absolute;
  left: 0;
  top: 0;
  width: 320px;
  aspect-ratio: 16 / 10;
  margin: -110px 0 0 40px;
  pointer-events: none;
  z-index: 3;
  border-radius: 8px;
  overflow: hidden;
  background: var(--bg-inset);
  box-shadow: 0 24px 60px -18px #0d101766;
  opacity: 0;
  transition: opacity 180ms var(--ease-out);
  will-change: transform;
}
.work-preview.show {
  opacity: 1;
}
.work-preview img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transform: scale(1.06);
  transition:
    opacity 180ms var(--ease-out),
    transform 240ms var(--ease-out);
}
.work-preview img.diagram {
  object-fit: contain;
  padding: 18px;
  background: var(--bg-raised);
}
.work-preview img.current {
  opacity: 1;
  transform: none;
}
@media (max-width: 1100px) {
  .work-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) 64px 20px;
  }
  .work-kind {
    display: none;
  }
}
@media (max-width: 760px) {
  .work-row {
    grid-template-columns: minmax(0, 1fr) 18px;
    gap: 6px 12px;
    padding: 20px 0;
  }
  .work-summary,
  .work-kind {
    display: block;
    grid-column: 1;
  }
  .work-year {
    display: none;
  }
  .work-arrow {
    opacity: 1;
    transform: none;
    grid-column: 2;
    grid-row: 1;
  }
  .work-preview {
    display: none;
  }
}
</style>
