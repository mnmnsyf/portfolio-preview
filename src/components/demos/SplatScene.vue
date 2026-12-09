<template>
  <div class="splat-scene">
    <canvas
      ref="canvas"
      role="img"
      :aria-label="
        t('Rotating cloud of anisotropic Gaussian splats that can be orbited by dragging')
      "
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
    ></canvas>
  </div>
</template>

<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import { t } from '@/i18n'
import { cssColor } from '@/theme'
import { fpsMeter, telemetry } from '@/viewport'
import { useCanvasLoop } from './useCanvasLoop'

/*
 * A small Gaussian splat renderer on a 2D canvas. Each splat is a 3D Gaussian
 * (position, per-axis scale, rotation). Every frame its covariance is projected
 * through the perspective Jacobian, J W Σ Wᵀ Jᵀ, to a screen-space ellipse; the
 * splats are depth-sorted and composited back to front with a Gaussian falloff.
 * The scene is a lattice tower on a ground disc, a nod to the tileset used in
 * the CesiumJS work.
 */

interface Splat {
  p: [number, number, number]
  /** Covariance in world space: xx, xy, xz, yy, yz, zz. */
  cov: [number, number, number, number, number, number]
  alpha: number
  signal: boolean
}

const canvas = ref<HTMLCanvasElement | null>(null)
const meter = fpsMeter()
const COUNT = 1400
let splats: Splat[] = []
let yaw = 0.6
let pitch = 0.32
let spin = 0.18

let dragging = false
const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const last = { x: 0, y: 0 }
let order: number[] = []
let depth = new Float32Array(0)
let sprites: { ink: HTMLCanvasElement; signal: HTMLCanvasElement } | null = null
let spriteColors = ''

function rand(seed: { s: number }) {
  // Deterministic, so the cloud looks the same on every visit.
  seed.s = (seed.s * 16807) % 2147483647
  return (seed.s - 1) / 2147483646
}

/** Σ = R S Sᵀ Rᵀ for a rotation about Y by `a` then about X by `b`. */
function covariance(sx: number, sy: number, sz: number, a: number, b: number): Splat['cov'] {
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  const cb = Math.cos(b)
  const sb = Math.sin(b)
  // R = Rx(b) · Ry(a)
  const r = [
    [ca, 0, sa],
    [sb * sa, cb, -sb * ca],
    [-cb * sa, sb, cb * ca],
  ]
  const s = [sx * sx, sy * sy, sz * sz]
  const c = (i: number, j: number) =>
    r[i]![0]! * r[j]![0]! * s[0]! + r[i]![1]! * r[j]![1]! * s[1]! + r[i]![2]! * r[j]![2]! * s[2]!
  return [c(0, 0), c(0, 1), c(0, 2), c(1, 1), c(1, 2), c(2, 2)]
}

function build() {
  const seed = { s: 42 }
  const rnd = () => rand(seed)
  splats = []
  for (let i = 0; i < COUNT; i++) {
    const kind = rnd()
    let p: [number, number, number]
    let cov: Splat['cov']
    let signal = false
    if (kind < 0.3) {
      // Ground disc: flat splats lying in the plane.
      const a = rnd() * Math.PI * 2
      const r = Math.sqrt(rnd()) * 1.35
      p = [Math.cos(a) * r, -1, Math.sin(a) * r]
      cov = covariance(0.05 + rnd() * 0.04, 0.01, 0.05 + rnd() * 0.04, rnd() * 3, 0)
    } else if (kind < 0.82) {
      // Tower legs and rings: splats stretched along the structure.
      const h = rnd()
      const width = 0.55 * (1 - h * 0.7)
      const y = -1 + h * 2.3
      if (rnd() < 0.55) {
        const leg = Math.floor(rnd() * 4)
        const a = (leg / 4) * Math.PI * 2 + Math.PI / 4
        p = [Math.cos(a) * width, y, Math.sin(a) * width]
        cov = covariance(0.018, 0.07, 0.018, 0, 0)
      } else {
        const ring = Math.round(h * 9) / 9
        const yr = -1 + ring * 2.3
        const w = 0.55 * (1 - ring * 0.7)
        const a = rnd() * Math.PI * 2
        p = [Math.cos(a) * w, yr, Math.sin(a) * w]
        cov = covariance(0.06, 0.012, 0.018, -a + Math.PI / 2, 0)
      }
      signal = rnd() < 0.1
    } else {
      // A loose halo of soft splats around the spire.
      const a = rnd() * Math.PI * 2
      const r = 0.4 + rnd() * 0.9
      const y = -0.6 + rnd() * 2
      p = [Math.cos(a) * r, y, Math.sin(a) * r]
      const s = 0.03 + rnd() * 0.05
      cov = covariance(s, s * (0.4 + rnd()), s * 0.5, rnd() * 3, rnd() * 3)
      signal = rnd() < 0.28
    }
    splats.push({ p, cov, alpha: 0.35 + rnd() * 0.45, signal })
  }
  order = splats.map((_, i) => i)
  depth = new Float32Array(splats.length)
}

/** A Gaussian sprite, tinted once per theme; ellipses are drawn by transforming it. */
function makeSprite(color: string) {
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  // exp(-r²/2σ²) sampled at the stops, with the sprite edge at about 2.4σ.
  for (const [stop, a] of [
    [0, 1],
    [0.2, 0.87],
    [0.4, 0.58],
    [0.6, 0.29],
    [0.8, 0.11],
    [1, 0],
  ] as const)
    grad.addColorStop(stop, `rgba(255,255,255,${a})`)
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = color
  g.fillRect(0, 0, size, size)
  return c
}

function ensureSprites() {
  const ink = cssColor('--text')
  const signal = cssColor('--accent')
  const key = ink + signal
  if (sprites && spriteColors === key) return sprites
  sprites = { ink: makeSprite(ink), signal: makeSprite(signal) }
  spriteColors = key
  return sprites
}

const { point } = useCanvasLoop(canvas, {
  setup: build,
  frame({ ctx, width, height, dt, time }) {
    meter(time * 1000)
    if (!dragging && !reducedMotion) yaw += spin * dt
    const sprite = ensureSprites()
    ctx.clearRect(0, 0, width, height)

    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    const cp = Math.cos(pitch)
    const sp = Math.sin(pitch)
    // View rotation W = Rx(pitch) · Ry(yaw).
    const w = [
      [cy, 0, sy],
      [sp * sy, cp, -sp * cy],
      [-cp * sy, sp, cp * cy],
    ]
    const distance = 4.6
    const focal = Math.min(width, height) * 0.95
    // Keep the cloud right of the headline on wide screens.
    const ox = width > 900 ? width * 0.72 : width * 0.5
    const oy = height * (width > 900 ? 0.5 : 0.36)

    const cam = new Float32Array(splats.length * 3)
    for (let i = 0; i < splats.length; i++) {
      const [x, y, z] = splats[i]!.p
      const cx = w[0]![0]! * x + w[0]![1]! * y + w[0]![2]! * z
      const cyy = w[1]![0]! * x + w[1]![1]! * y + w[1]![2]! * z
      const cz = w[2]![0]! * x + w[2]![1]! * y + w[2]![2]! * z + distance
      cam[i * 3] = cx
      cam[i * 3 + 1] = cyy
      cam[i * 3 + 2] = cz
      depth[i] = cz
    }
    // Back to front: farthest first.
    order.sort((a, b) => depth[b]! - depth[a]!)

    for (const i of order) {
      const s = splats[i]!
      const x = cam[i * 3]!
      const y = cam[i * 3 + 1]!
      const z = cam[i * 3 + 2]!
      if (z < 0.5) continue
      // Σ_cam = W Σ Wᵀ
      const [a, b, c, d, e, f] = s.cov
      const S = [
        [a, b, c],
        [b, d, e],
        [c, e, f],
      ]
      const WS = w.map((row) =>
        [0, 1, 2].map((j) => row[0]! * S[0]![j]! + row[1]! * S[1]![j]! + row[2]! * S[2]![j]!),
      )
      const C = (r: number, k: number) =>
        WS[r]![0]! * w[k]![0]! + WS[r]![1]! * w[k]![1]! + WS[r]![2]! * w[k]![2]!
      // Perspective Jacobian J = [[f/z, 0, -f x/z²], [0, f/z, -f y/z²]]
      const j00 = focal / z
      const j02 = (-focal * x) / (z * z)
      const j11 = focal / z
      const j12 = (-focal * y) / (z * z)
      const c00 = C(0, 0),
        c01 = C(0, 1),
        c02 = C(0, 2),
        c11 = C(1, 1),
        c12 = C(1, 2),
        c22 = C(2, 2)
      const sxx = j00 * j00 * c00 + 2 * j00 * j02 * c02 + j02 * j02 * c22 + 0.3
      const syy = j11 * j11 * c11 + 2 * j11 * j12 * c12 + j12 * j12 * c22 + 0.3
      const sxy = j00 * j11 * c01 + j00 * j12 * c02 + j02 * j11 * c12 + j02 * j12 * c22
      // Eigen-decomposition of the 2×2 screen covariance gives the ellipse axes.
      const tr = (sxx + syy) / 2
      const det = Math.sqrt(Math.max(0, ((sxx - syy) / 2) ** 2 + sxy * sxy))
      const l1 = tr + det
      const l2 = Math.max(tr - det, 0.05)
      const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy)
      const r1 = Math.sqrt(l1) * 2.4
      const r2 = Math.sqrt(l2) * 2.4
      if (r1 < 0.3) continue
      const px = ox + (focal * x) / z
      const py = oy - (focal * y) / z
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalAlpha = s.alpha * Math.min(1, 3.2 / z)
      ctx.translate(px * (canvas.value!.width / width), py * (canvas.value!.height / height))
      ctx.rotate(-angle)
      const k = canvas.value!.width / width
      ctx.drawImage(s.signal ? sprite.signal : sprite.ink, -r1 * k, -r2 * k, 2 * r1 * k, 2 * r2 * k)
    }
    const dpr = canvas.value!.width / width
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalAlpha = 1
  },
})

function onDown(event: PointerEvent) {
  dragging = true
  const p = point(event)
  last.x = p.x
  last.y = p.y
  ;(event.target as Element).setPointerCapture(event.pointerId)
}
function onMove(event: PointerEvent) {
  if (!dragging) return
  const p = point(event)
  yaw += (p.x - last.x) * 0.008
  pitch = Math.max(-1.2, Math.min(1.2, pitch + (p.y - last.y) * 0.006))
  last.x = p.x
  last.y = p.y
}
function onUp() {
  dragging = false
}

/** Return to the opening view. */
function reset() {
  yaw = 0.6
  pitch = 0.32
  spin = 0.18
}

watchEffect(() => {
  telemetry.detail = `${COUNT} ${t('splats')} · ${t('sorted')}`
})
defineExpose({ reset })
</script>

<style scoped>
.splat-scene {
  position: absolute;
  inset: 0;
}
.splat-scene canvas {
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
}
.splat-scene canvas:active {
  cursor: grabbing;
}
</style>
