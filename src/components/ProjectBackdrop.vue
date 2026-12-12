<template>
  <Teleport to="body">
    <div v-if="supported" class="backdrop" aria-hidden="true">
      <canvas ref="canvas" class="backdrop-canvas"></canvas>
      <div class="backdrop-veil" :style="{ opacity: veil }"></div>
      <Transition name="swap" mode="out-in">
        <p v-if="status" :key="project ?? ''" class="backdrop-status">{{ status }}</p>
      </Transition>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Backdrop, type SceneLoader } from '@/backdrop/renderer'
import type { Palette } from '@/backdrop/gl'
import { readColor } from '@/theme'

/**
 * The live scene behind the role pages: the project being read gets its own
 * real-time scene, and scrolling to the next project cross-fades to its one.
 * `veil` (0–1) lays the page colour over the scene so body text stays readable.
 */
const props = defineProps<{ project: string | null; veil: number }>()

const loaders: Record<string, SceneLoader> = {
  'cesium-stochastic-splats': () => import('@/backdrop/splatScene'),
  'project-mo': () => import('@/backdrop/agentsScene'),
}

const canvas = ref<HTMLCanvasElement | null>(null)
const supported = ref(true)
const status = ref('')
let backdrop: Backdrop | null = null
let resizeObserver: ResizeObserver | undefined
let themeObserver: MutationObserver | undefined

function palette(): Palette {
  return { bg: readColor('--gl-bg'), ink: readColor('--gl-ink'), accent: readColor('--gl-accent') }
}
function onVisibility() {
  if (document.hidden) backdrop?.stop()
  else backdrop?.start()
}

onMounted(() => {
  const el = canvas.value
  if (!el) return
  backdrop = Backdrop.create(el, loaders, {
    mobile: window.matchMedia('(max-width: 760px), (pointer: coarse)').matches,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    palette: palette(),
  })
  if (!backdrop) {
    supported.value = false
    return
  }
  backdrop.onStatus = (text) => (status.value = text)
  backdrop.show(props.project)
  backdrop.start()
  resizeObserver = new ResizeObserver(() => backdrop?.resize())
  resizeObserver.observe(el)
  themeObserver = new MutationObserver(() => backdrop?.setPalette(palette()))
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  document.addEventListener('visibilitychange', onVisibility)
})

watch(
  () => props.project,
  (id) => backdrop?.show(id),
)

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility)
  resizeObserver?.disconnect()
  themeObserver?.disconnect()
  backdrop?.dispose()
  backdrop = null
})
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}
.backdrop-canvas {
  width: 100%;
  height: 100%;
  display: block;
}
.backdrop-veil {
  position: absolute;
  inset: 0;
  background: var(--bg);
  transition: opacity 400ms var(--ease-out);
}
.backdrop-status {
  position: absolute;
  left: max(var(--gutter), calc((100vw - var(--page)) / 2 + var(--gutter)));
  bottom: 18px;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}
@media (max-width: 1100px) {
  .backdrop-status {
    display: none;
  }
}
@media print {
  .backdrop {
    display: none;
  }
}
</style>
