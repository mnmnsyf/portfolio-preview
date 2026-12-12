<template>
  <DemoFrame
    label="Stochastic splats · progressive accumulation"
    hint="drag the frame count · switch between progressive and TAA"
    caption="A small CPU re-creation of the idea, not the CesiumJS code: each frame keeps every splat with probability equal to its opacity and depth-tests the survivors, so a single frame is noisy but its average equals sorted alpha blending. Progressive takes a plain 1/N mean and keeps converging; a fixed-weight TAA blend levels off. The error is measured against the sorted render."
  >
    <canvas
      ref="canvas"
      class="splat-canvas"
      :width="W"
      :height="H"
      role="img"
      :aria-label="
        t('Gaussian splats rendered stochastically, averaged over the chosen number of frames')
      "
    ></canvas>
    <template #readout>
      {{ showReference ? t('sorted reference') : `${frames} / ${MAX_FRAMES} ${t('frames')}` }} ·
      RMSE {{ rmseLabel }}
    </template>
    <template #controls>
      <button type="button" :aria-pressed="mode === 'progressive'" @click="mode = 'progressive'">
        {{ t('Progressive 1/N') }}
      </button>
      <button type="button" :aria-pressed="mode === 'taa'" @click="mode = 'taa'">
        {{ t('Fixed-weight TAA') }}
      </button>
      <label class="frames-control">
        {{ t('Frames') }}
        <input
          v-model.number="frames"
          type="range"
          min="1"
          :max="MAX_FRAMES"
          step="1"
          :aria-valuetext="`${frames} ${t('frames')}`"
          @pointerdown="userDragged = true"
          @keydown="userDragged = true"
        />
        <span class="telemetry">{{ frames }}</span>
      </label>
      <button
        type="button"
        :aria-pressed="showReference"
        @pointerdown="showReference = true"
        @pointerup="showReference = false"
        @pointerleave="showReference = false"
        @keydown.space.prevent="showReference = true"
        @keyup.space.prevent="showReference = false"
      >
        {{ t('Hold for sorted') }}
      </button>
    </template>
  </DemoFrame>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import DemoFrame from './DemoFrame.vue'
import { t } from '@/i18n'
import { readColor } from '@/theme'

const W = 256
const H = 128
const PIXELS = W * H
const MAX_FRAMES = 128
const SPLATS = 340
/** History weight of the comparison TAA: 10% of each new frame, no clamping. */
const TAA_ALPHA = 0.1

const canvas = ref<HTMLCanvasElement | null>(null)
const frames = ref(1)
const mode = ref<'progressive' | 'taa'>('progressive')
const showReference = ref(false)
const userDragged = ref(false)
const rmse = ref(0)
const rmseLabel = computed(() => rmse.value.toFixed(1))

interface Splat {
  x: number
  y: number
  z: number
  // Inverse covariance of the 2D Gaussian footprint.
  a: number
  b: number
  c: number
  radius: number
  opacity: number
  color: [number, number, number]
}

let splats: Splat[] = []
let background: [number, number, number] = [0, 0, 0]
let reference = new Float32Array(PIXELS * 3)
/** Every stochastic frame, kept so the slider can move both ways without re-rendering. */
let stored: Uint8Array[] = []
const accum = new Float32Array(PIXELS * 3)
let accumFrames = 0
const image = new Float32Array(PIXELS * 3)
let ctx: CanvasRenderingContext2D | null = null
let pixels: ImageData | null = null
let raf = 0
let visible = false
let observer: IntersectionObserver | undefined
let themeObserver: MutationObserver | undefined

/** A seeded generator, so the scene and its noise are the same on every visit. */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

function buildScene() {
  const random = rng(1407)
  const ink = readColor('--gl-ink')
  const accent = readColor('--gl-accent')
  background = readColor('--gl-bg')
  const mix = (p: [number, number, number], q: [number, number, number], k: number) =>
    p.map((v, i) => v + (q[i]! - v) * k) as [number, number, number]
  const palette = [
    accent,
    mix(accent, ink, 0.35),
    ink,
    mix(ink, background, 0.45),
    mix(accent, background, 0.4),
  ]
  // Three overlapping rings and a loose cloud: plenty of layered translucency to sort.
  const centers = [
    [0.3, 0.52, 0.2],
    [0.52, 0.45, 0.24],
    [0.73, 0.55, 0.19],
  ]
  splats = []
  for (let i = 0; i < SPLATS; i++) {
    let x: number
    let y: number
    if (i < SPLATS * 0.8) {
      const [cx, cy, r] = centers[i % 3]!
      const angle = random() * Math.PI * 2
      const rr = r! * (0.75 + random() * 0.35)
      x = (cx! + Math.cos(angle) * rr * 0.55) * W
      y = (cy! + Math.sin(angle) * rr) * H
    } else {
      x = random() * W
      y = (0.15 + random() * 0.7) * H
    }
    const sx = 2 + random() * 6
    const sy = 1.2 + random() * 3.5
    const theta = random() * Math.PI
    const cos = Math.cos(theta)
    const sin = Math.sin(theta)
    // Σ = R diag(sx², sy²) Rᵀ, inverted in closed form.
    const s11 = cos * cos * sx * sx + sin * sin * sy * sy
    const s22 = sin * sin * sx * sx + cos * cos * sy * sy
    const s12 = cos * sin * (sx * sx - sy * sy)
    const det = s11 * s22 - s12 * s12
    splats.push({
      x,
      y,
      z: random(),
      a: s22 / det,
      b: -s12 / det,
      c: s11 / det,
      radius: Math.ceil(3 * Math.max(sx, sy)),
      opacity: 0.35 + random() * 0.55,
      color: palette[Math.floor(random() * palette.length)]!,
    })
  }
}

function footprint(s: Splat, px: number, py: number) {
  const dx = px + 0.5 - s.x
  const dy = py + 0.5 - s.y
  return s.opacity * Math.exp(-0.5 * (s.a * dx * dx + 2 * s.b * dx * dy + s.c * dy * dy))
}

function renderReference() {
  reference = new Float32Array(PIXELS * 3)
  for (let i = 0; i < PIXELS; i++) reference.set(background, i * 3)
  // Back to front: farthest (largest z) first, each composited over what is behind.
  const order = [...splats].sort((p, q) => q.z - p.z)
  for (const s of order) {
    const x0 = Math.max(0, Math.floor(s.x - s.radius))
    const x1 = Math.min(W - 1, Math.ceil(s.x + s.radius))
    const y0 = Math.max(0, Math.floor(s.y - s.radius))
    const y1 = Math.min(H - 1, Math.ceil(s.y + s.radius))
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const g = footprint(s, px, py)
        if (g < 0.004) continue
        const o = (py * W + px) * 3
        reference[o] = reference[o]! + (s.color[0] - reference[o]!) * g
        reference[o + 1] = reference[o + 1]! + (s.color[1] - reference[o + 1]!) * g
        reference[o + 2] = reference[o + 2]! + (s.color[2] - reference[o + 2]!) * g
      }
    }
  }
}

const depth = new Float32Array(PIXELS)
const winner = new Int32Array(PIXELS)
/** One stochastic frame: keep each splat sample with probability = its alpha, nearest survivor wins. */
function renderFrame(index: number) {
  const random = rng(9001 + index * 7919)
  depth.fill(Infinity)
  winner.fill(-1)
  for (let i = 0; i < splats.length; i++) {
    const s = splats[i]!
    const x0 = Math.max(0, Math.floor(s.x - s.radius))
    const x1 = Math.min(W - 1, Math.ceil(s.x + s.radius))
    const y0 = Math.max(0, Math.floor(s.y - s.radius))
    const y1 = Math.min(H - 1, Math.ceil(s.y + s.radius))
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const p = py * W + px
        if (s.z >= depth[p]!) continue
        if (random() < footprint(s, px, py)) {
          depth[p] = s.z
          winner[p] = i
        }
      }
    }
  }
  const out = new Uint8Array(PIXELS * 3)
  for (let p = 0; p < PIXELS; p++) {
    const c = winner[p]! >= 0 ? splats[winner[p]!]!.color : background
    out[p * 3] = c[0] * 255
    out[p * 3 + 1] = c[1] * 255
    out[p * 3 + 2] = c[2] * 255
  }
  return out
}

/** Moves the running sum to n frames, adding or removing stored frames as needed. */
function progressiveImage(n: number) {
  while (accumFrames < n) {
    const f = stored[accumFrames]!
    for (let i = 0; i < f.length; i++) accum[i] = accum[i]! + f[i]!
    accumFrames++
  }
  while (accumFrames > n) {
    accumFrames--
    const f = stored[accumFrames]!
    for (let i = 0; i < f.length; i++) accum[i] = accum[i]! - f[i]!
  }
  const k = 1 / (255 * n)
  for (let i = 0; i < image.length; i++) image[i] = accum[i]! * k
}

function taaImage(n: number) {
  const first = stored[0]!
  for (let i = 0; i < image.length; i++) image[i] = first[i]! / 255
  for (let f = 1; f < n; f++) {
    const frame = stored[f]!
    for (let i = 0; i < image.length; i++) {
      image[i] = image[i]! + (frame[i]! / 255 - image[i]!) * TAA_ALPHA
    }
  }
}

function draw() {
  if (!ctx || !pixels || stored.length === 0) return
  const n = Math.min(frames.value, stored.length)
  const source = showReference.value ? reference : image
  if (!showReference.value) {
    if (mode.value === 'progressive') progressiveImage(n)
    else taaImage(n)
  }
  let error = 0
  const data = pixels.data
  for (let p = 0; p < PIXELS; p++) {
    for (let ch = 0; ch < 3; ch++) {
      const v = source[p * 3 + ch]!
      const d = (v - reference[p * 3 + ch]!) * 255
      error += d * d
      data[p * 4 + ch] = v * 255
    }
    data[p * 4 + 3] = 255
  }
  rmse.value = Math.sqrt(error / (PIXELS * 3))
  ctx.putImageData(pixels, 0, 0)
}

/** Renders the stored frames a few at a time while the demo is on screen, like a renderer converging. */
function work() {
  raf = requestAnimationFrame(work)
  if (!visible || stored.length >= MAX_FRAMES) return
  const start = performance.now()
  while (stored.length < MAX_FRAMES && performance.now() - start < 8) {
    stored.push(renderFrame(stored.length))
  }
  if (!userDragged.value) frames.value = stored.length
  else draw()
}

function rebuild() {
  buildScene()
  renderReference()
  stored = []
  accum.fill(0)
  accumFrames = 0
  stored.push(renderFrame(0))
  if (!userDragged.value) frames.value = 1
  draw()
}

watch([frames, mode, showReference], draw)

onMounted(() => {
  const el = canvas.value
  if (!el) return
  ctx = el.getContext('2d')
  if (!ctx) return
  pixels = ctx.createImageData(W, H)
  rebuild()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) userDragged.value = true
  observer = new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? false))
  observer.observe(el)
  themeObserver = new MutationObserver(rebuild)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  raf = requestAnimationFrame(work)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  observer?.disconnect()
  themeObserver?.disconnect()
})
</script>

<style scoped>
.splat-canvas {
  display: block;
  image-rendering: pixelated;
  cursor: default !important;
}
.frames-control input {
  width: min(220px, 40vw);
}
</style>
