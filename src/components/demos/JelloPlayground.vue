<template>
  <div class="jello-scene">
    <canvas
      ref="canvas"
      role="img"
      :aria-label="
        t('Jello playground: mass-spring soft bodies on a ramp, helix, sphere, cone and wave pool')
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
import { useCanvasLoop } from './useCanvasLoop'
import { cssColor } from '@/theme'
import { fpsMeter, telemetry } from '@/viewport'

/**
 * A 2D port of the CSCI 520 jello cube: 8×8 mass-spring lattices with
 * structural, shear and bend springs, an area-pressure constraint, RK4
 * integration, spring-anchor dragging with soft selection and a force clamp,
 * and the same obstacle set as the C++ showcase world: inclined plane,
 * helix, sphere, cone, a wave field with buoyancy and Stokes drift, and
 * jello–jello contact.
 */
const meter = fpsMeter()

const N = 8
const NODES = N * N
const MAX_BODIES = 4
const SUBSTEPS = 8
const GRAVITY = 1500
const K_STRUCT = 2600
const K_SHEAR = 1700
const K_BEND = 800
const D_SPRING = 9
const K_PRESSURE = 9000
const K_SHAPE = 140
const DRAG_K = 520
const DRAG_D = 26
const DRAG_MAX = 26000
const V_MAX = 2600

interface Spring {
  a: number
  b: number
  rest: number
  k: number
  kind: 0 | 1 | 2
}

interface Body {
  p: Float64Array
  v: Float64Array
  restArea: number
  hue: number
  /** Seconds spent folded; past a limit the body is dropped in again. */
  bad: number
}

const canvas = ref<HTMLCanvasElement | null>(null)
const bodyCount = ref(0)
const areaPercent = ref(100)

const springs: Spring[] = []
const boundary: number[] = []
const idx = (c: number, r: number) => r * N + c

// Lattice topology is the same for every body: build it once.
for (let r = 0; r < N; r++)
  for (let c = 0; c < N; c++) {
    const add = (b: number, k: number, kind: Spring['kind']) =>
      springs.push({ a: idx(c, r), b, rest: 0, k, kind })
    if (c + 1 < N) add(idx(c + 1, r), K_STRUCT, 0)
    if (r + 1 < N) add(idx(c, r + 1), K_STRUCT, 0)
    if (c + 1 < N && r + 1 < N) {
      add(idx(c + 1, r + 1), K_SHEAR, 1)
      springs.push({ a: idx(c + 1, r), b: idx(c, r + 1), rest: 0, k: K_SHEAR, kind: 1 })
    }
    if (c + 2 < N) add(idx(c + 2, r), K_BEND, 2)
    if (r + 2 < N) add(idx(c, r + 2), K_BEND, 2)
  }
for (let c = 0; c < N; c++) boundary.push(idx(c, 0))
for (let r = 1; r < N; r++) boundary.push(idx(N - 1, r))
for (let c = N - 2; c >= 0; c--) boundary.push(idx(c, N - 1))
for (let r = N - 2; r > 0; r--) boundary.push(idx(0, r))
const isBoundary = new Uint8Array(NODES)
for (const i of boundary) isBoundary[i] = 1

let bodies: Body[] = []
let W = 0
let H = 0
let floor = 0
let spacing = 14
let simTime = 0

// World geometry, rebuilt on resize. Everything sits to the right of the headline.
const world = {
  ramp: { ax: 0, ay: 0, bx: 0, by: 0, th: 4 },
  /** A second, shallow incline near the floor that sends stray jellos back toward the cone. */
  slope: null as null | { ax: number; ay: number; bx: number; by: number; th: number },
  sphere: { x: 0, y: 0, r: 0 },
  cone: [0, 0, 0, 0, 0, 0] as number[],
  helix: [] as { x: number; y: number; z: number }[],
  helixR: 6,
  pool: { x0: 0, base: 0, amp: 7, k: 0.035, omega: 2.4, drift: 260 },
}

function layout(w: number, h: number) {
  W = w
  H = h
  const portrait = h > w * 1.1
  const m = Math.min(w, h)
  spacing = Math.max(8, Math.min(m * 0.024, 17))
  const R = world
  if (portrait) {
    // On a phone the headline fills the lower half, so the world ends just above it.
    const title = canvas.value?.closest('.viewport')?.querySelector('.hero-title')
    const top = title
      ? title.getBoundingClientRect().top - canvas.value!.getBoundingClientRect().top
      : h * 0.34
    floor = Math.max(h * 0.26, Math.min(h * 0.5, top - 10))
    const y0 = Math.min(h * 0.13, floor * 0.45)
    const Y = (f: number) => y0 + (floor - y0) * f
    R.ramp = { ax: w * 0.05, ay: Y(0.22), bx: w * 0.42, by: Y(0.5), th: 3 }
    R.sphere = { x: w * 0.82, y: Y(0.4), r: m * 0.085 }
    R.cone = [w * 0.53, Y(0.62), w * 0.44, floor, w * 0.62, floor]
    R.pool = { ...R.pool, x0: w * 0.64, base: floor - spacing * 2, amp: 3 }
    world.helix = []
    R.slope = null
  } else {
    floor = h - 2
    R.ramp = { ax: w * 0.5, ay: h * 0.17, bx: w * 0.67, by: h * 0.26, th: 4 }
    R.sphere = { x: w * 0.9, y: h * 0.3, r: m * 0.08 }
    R.cone = [w * 0.79, h * 0.74, w * 0.72, floor, w * 0.86, floor]
    R.pool = { ...R.pool, x0: w * 0.86, base: h * 0.8, amp: 7 }
    R.slope = { ax: w * 0.44, ay: h * 0.9, bx: w * 0.73, by: h, th: 3 }
    buildHelix(w * 0.715, h * 0.36, h * 0.62, m * 0.04)
  }
  R.ramp.th = Math.max(R.ramp.th, spacing * 0.35)
  R.helixR = Math.max(5, spacing * 0.6)
}

/** A helix seen from the side is a sine of beads; z only decides which beads read as in front. */
function buildHelix(cx: number, y0: number, y1: number, radius: number) {
  world.helix = []
  const turns = 2.25
  const count = Math.round((y1 - y0) / (spacing * 0.85))
  for (let i = 0; i <= count; i++) {
    const t = (i / count) * turns * Math.PI * 2
    world.helix.push({
      x: cx + radius * Math.sin(t),
      y: y0 + ((y1 - y0) * i) / count,
      z: Math.cos(t),
    })
  }
}

function spawn(x: number, y: number, vx = 0, vy = 0, tilt = 0) {
  const side = (N - 1) * spacing
  const p = new Float64Array(NODES * 2)
  const v = new Float64Array(NODES * 2)
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const i = idx(c, r)
      const lx = c * spacing - side / 2
      const ly = r * spacing - side / 2
      p[2 * i] = x + lx * cos - ly * sin
      p[2 * i + 1] = y + lx * sin + ly * cos
      v[2 * i] = vx
      v[2 * i + 1] = vy
    }
  const body: Body = { p, v, restArea: 0, hue: bodies.length, bad: 0 }
  body.restArea = area(p)
  // A phone's strip above the headline only has room for three.
  if (bodies.length >= (H > W * 1.1 ? MAX_BODIES - 1 : MAX_BODIES)) bodies.shift()
  bodies.push(body)
  bodyCount.value = bodies.length
}

function drop() {
  bodies = []
  simTime = 0
  for (const s of springs) {
    const ar = Math.floor(s.a / N)
    const ac = s.a % N
    const br = Math.floor(s.b / N)
    const bc = s.b % N
    s.rest = Math.hypot(ac - bc, ar - br) * spacing
  }
  const portrait = H > W * 1.1
  if (portrait) {
    spawn(W * 0.2, world.ramp.ay - spacing * 6, 40, 0, 0.1)
    spawn(W * 0.8, world.sphere.y - world.sphere.r - spacing * 6, -30, 0, -0.3)
  } else {
    spawn(W * 0.55, H * 0.02, 60, 0, 0.12)
    spawn(W * 0.87, H * 0.06, -40, 0, -0.35)
  }
}

function area(p: Float64Array) {
  let sum = 0
  for (let e = 0; e < boundary.length; e++) {
    const a = boundary[e]!
    const b = boundary[(e + 1) % boundary.length]!
    sum += p[2 * a]! * p[2 * b + 1]! - p[2 * b]! * p[2 * a + 1]!
  }
  return sum / 2
}

// Drag state: the anchor follows the pointer, nodes near the grabbed node follow the anchor.
let dragBody: Body | null = null
let dragNode = -1
const anchor = { x: 0, y: 0 }
let dragRadius = 40

/** Acceleration of every node of one body in state (p, v); writes into a. */
function accel(b: Body, p: Float64Array, v: Float64Array, a: Float64Array, time: number) {
  a.fill(0)
  for (let i = 0; i < NODES; i++) a[2 * i + 1] = GRAVITY
  for (const s of springs) {
    const ax = 2 * s.a
    const bx = 2 * s.b
    const dx = p[bx]! - p[ax]!
    const dy = p[bx + 1]! - p[ax + 1]!
    const len = Math.hypot(dx, dy) || 1e-6
    const ux = dx / len
    const uy = dy / len
    const rel = (v[bx]! - v[ax]!) * ux + (v[bx + 1]! - v[ax + 1]!) * uy
    const f = s.k * (len - s.rest) + D_SPRING * rel
    a[ax]! += f * ux
    a[ax + 1]! += f * uy
    a[bx]! -= f * ux
    a[bx + 1]! -= f * uy
  }
  // Pressure: the signed outline area pushes each edge along its outward normal.
  const pressure = ((b.restArea - area(p)) / Math.abs(b.restArea)) * K_PRESSURE
  const sign = b.restArea > 0 ? 1 : -1
  for (let e = 0; e < boundary.length; e++) {
    const i = boundary[e]!
    const j = boundary[(e + 1) % boundary.length]!
    const nx = (p[2 * j + 1]! - p[2 * i + 1]!) * sign * 0.5 * pressure
    const ny = -(p[2 * j]! - p[2 * i]!) * sign * 0.5 * pressure
    a[2 * i]! += nx * 0.5
    a[2 * i + 1]! += ny * 0.5
    a[2 * j]! += nx * 0.5
    a[2 * j + 1]! += ny * 0.5
  }
  // Shape matching: a soft pull toward the best-fit rotated rest lattice. It
  // keeps the jello from folding inside out after a hard throw.
  {
    let cx = 0
    let cy = 0
    for (let i = 0; i < NODES; i++) {
      cx += p[2 * i]!
      cy += p[2 * i + 1]!
    }
    cx /= NODES
    cy /= NODES
    let sDot = 0
    let sCross = 0
    const half = ((N - 1) * spacing) / 2
    for (let i = 0; i < NODES; i++) {
      const qx = (i % N) * spacing - half
      const qy = Math.floor(i / N) * spacing - half
      const rx = p[2 * i]! - cx
      const ry = p[2 * i + 1]! - cy
      sDot += qx * rx + qy * ry
      sCross += qx * ry - qy * rx
    }
    const len = Math.hypot(sDot, sCross) || 1
    const cos = sDot / len
    const sin = sCross / len
    for (let i = 0; i < NODES; i++) {
      const qx = (i % N) * spacing - half
      const qy = Math.floor(i / N) * spacing - half
      a[2 * i]! += K_SHAPE * (cx + cos * qx - sin * qy - p[2 * i]!)
      a[2 * i + 1]! += K_SHAPE * (cy + sin * qx + cos * qy - p[2 * i + 1]!)
    }
  }
  // Wave field: buoyancy spring to the moving surface plus Stokes drift.
  const pool = world.pool
  for (let i = 0; i < NODES; i++) {
    const x = p[2 * i]!
    if (x < pool.x0) continue
    const phase = pool.k * x - pool.omega * time
    const depth = p[2 * i + 1]! - (pool.base + pool.amp * Math.sin(phase))
    if (depth < -spacing * 0.5) continue
    a[2 * i + 1]! += -60 * depth - 4 * v[2 * i + 1]! - GRAVITY * 0.6
    // The tide turns every few seconds so floating jellos rock between the wall and the cone.
    a[2 * i]! += pool.drift * Math.sin(time * 0.45) * (1 + 0.5 * Math.cos(phase)) - 1.5 * v[2 * i]!
  }
  // Spring-anchor drag with quadratic falloff and a per-node force clamp.
  if (dragBody === b && dragNode >= 0) {
    const cx = p[2 * dragNode]!
    const cy = p[2 * dragNode + 1]!
    for (let i = 0; i < NODES; i++) {
      const d = Math.hypot(p[2 * i]! - cx, p[2 * i + 1]! - cy)
      if (d >= dragRadius) continue
      const w = (1 - d / dragRadius) ** 2
      let fx = (DRAG_K * (anchor.x - p[2 * i]!) - DRAG_D * v[2 * i]!) * w
      let fy = (DRAG_K * (anchor.y - p[2 * i + 1]!) - DRAG_D * v[2 * i + 1]!) * w
      const mag = Math.hypot(fx, fy)
      if (mag > DRAG_MAX) {
        fx *= DRAG_MAX / mag
        fy *= DRAG_MAX / mag
      }
      a[2 * i]! += fx
      a[2 * i + 1]! += fy
    }
  }
}

const k1 = new Float64Array(NODES * 2)
const k2 = new Float64Array(NODES * 2)
const k3 = new Float64Array(NODES * 2)
const k4 = new Float64Array(NODES * 2)
const tp = new Float64Array(NODES * 2)
const tv = new Float64Array(NODES * 2)

/** Classic RK4 on (p, v), as in the C++ integrator. */
function rk4(b: Body, h: number) {
  const { p, v } = b
  const M = NODES * 2
  accel(b, p, v, k1, simTime)
  for (let i = 0; i < M; i++) {
    tp[i] = p[i]! + 0.5 * h * v[i]!
    tv[i] = v[i]! + 0.5 * h * k1[i]!
  }
  accel(b, tp, tv, k2, simTime + h / 2)
  const v2 = Float64Array.from(tv)
  for (let i = 0; i < M; i++) {
    tp[i] = p[i]! + 0.5 * h * v2[i]!
    tv[i] = v[i]! + 0.5 * h * k2[i]!
  }
  accel(b, tp, tv, k3, simTime + h / 2)
  const v3 = Float64Array.from(tv)
  for (let i = 0; i < M; i++) {
    tp[i] = p[i]! + h * v3[i]!
    tv[i] = v[i]! + h * k3[i]!
  }
  accel(b, tp, tv, k4, simTime + h)
  for (let i = 0; i < M; i++) {
    p[i]! += (h / 6) * (v[i]! + 2 * v2[i]! + 2 * v3[i]! + tv[i]!)
    v[i]! += (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!)
  }
}

/** Project a node out along n and keep only a fraction of the inward velocity. */
function push(
  b: Body,
  i: number,
  nx: number,
  ny: number,
  depth: number,
  bounce = 0.25,
  friction = 0.98,
) {
  const { p, v } = b
  p[2 * i]! += nx * depth
  p[2 * i + 1]! += ny * depth
  const vn = v[2 * i]! * nx + v[2 * i + 1]! * ny
  if (vn < 0) {
    v[2 * i]! -= (1 + bounce) * vn * nx
    v[2 * i + 1]! -= (1 + bounce) * vn * ny
    v[2 * i]! *= friction
    v[2 * i + 1]! *= friction
  }
}

function collide(b: Body) {
  const { p, v } = b
  const R = world
  for (let i = 0; i < NODES; i++) {
    // Velocity clamp keeps a fast flick from tunnelling through thin obstacles.
    const sp = Math.hypot(v[2 * i]!, v[2 * i + 1]!)
    if (sp > V_MAX) {
      v[2 * i]! *= V_MAX / sp
      v[2 * i + 1]! *= V_MAX / sp
    }
    let x = p[2 * i]!
    let y = p[2 * i + 1]!
    if (y > floor) push(b, i, 0, -1, y - floor, 0.15, 0.94)
    if (y < 2 - H) push(b, i, 0, 1, 2 - H - y)
    if (x < 2) push(b, i, 1, 0, 2 - x)
    if (x > W - 2) push(b, i, -1, 0, x - (W - 2))
    x = p[2 * i]!
    y = p[2 * i + 1]!
    // Inclined planes, as thick segments.
    for (const seg of R.slope ? [R.ramp, R.slope] : [R.ramp]) {
      const { ax, ay, bx, by, th } = seg
      const ex = bx - ax
      const ey = by - ay
      const tt = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)))
      const qx = x - (ax + ex * tt)
      const qy = y - (ay + ey * tt)
      const d = Math.hypot(qx, qy)
      if (d < th && d > 1e-6) push(b, i, qx / d, qy / d, th - d, 0.1, 0.995)
    }
    // Sphere.
    {
      const dx = p[2 * i]! - R.sphere.x
      const dy = p[2 * i + 1]! - R.sphere.y
      const d = Math.hypot(dx, dy)
      if (d < R.sphere.r && d > 1e-6) push(b, i, dx / d, dy / d, R.sphere.r - d, 0.35)
    }
    // Helix beads.
    for (const bead of R.helix) {
      const dx = p[2 * i]! - bead.x
      const dy = p[2 * i + 1]! - bead.y
      const d2 = dx * dx + dy * dy
      if (d2 < R.helixR * R.helixR && d2 > 1e-9) {
        const d = Math.sqrt(d2)
        push(b, i, dx / d, dy / d, R.helixR - d, 0.3)
      }
    }
    // Cone (a triangle in 2D): leave through the nearest edge.
    coneOut(b, i)
  }
}

function coneOut(b: Body, i: number) {
  const c = world.cone
  const x = b.p[2 * i]!
  const y = b.p[2 * i + 1]!
  let best = Infinity
  let bnx = 0
  let bny = 0
  for (let e = 0; e < 3; e++) {
    const ax = c[2 * e]!
    const ay = c[2 * e + 1]!
    const bx = c[(2 * e + 2) % 6]!
    const by = c[(2 * e + 3) % 6]!
    const ex = bx - ax
    const ey = by - ay
    const len = Math.hypot(ex, ey)
    // Outward normal for a clockwise-in-screen triangle (apex, left, right).
    const nx = -ey / len
    const ny = ex / len
    const dist = (x - ax) * nx + (y - ay) * ny
    if (dist > 0) return
    if (-dist < best) {
      best = -dist
      bnx = nx
      bny = ny
    }
  }
  push(b, i, bnx, bny, best, 0.25)
}

/**
 * Nodes alone let a thin feature slip between two of them, so the outline's
 * edges are also pushed off the round obstacles: sphere, helix beads and the
 * cone's apex.
 */
function edgesOffCircles(b: Body) {
  const R = world
  const circles: [number, number, number][] = [[R.sphere.x, R.sphere.y, R.sphere.r]]
  for (const bead of R.helix) circles.push([bead.x, bead.y, R.helixR])
  circles.push([R.cone[0]!, R.cone[1]!, 3])
  const { p } = b
  for (let e = 0; e < boundary.length; e++) {
    const i = boundary[e]!
    const j = boundary[(e + 1) % boundary.length]!
    const ax = p[2 * i]!
    const ay = p[2 * i + 1]!
    const ex = p[2 * j]! - ax
    const ey = p[2 * j + 1]! - ay
    const l2 = ex * ex + ey * ey || 1e-9
    for (const [cx, cy, r] of circles) {
      const tt = Math.max(0, Math.min(1, ((cx - ax) * ex + (cy - ay) * ey) / l2))
      const qx = ax + ex * tt - cx
      const qy = ay + ey * tt - cy
      const d2 = qx * qx + qy * qy
      if (d2 >= r * r || d2 < 1e-9) continue
      const d = Math.sqrt(d2)
      const depth = r - d
      push(b, i, qx / d, qy / d, depth * (1 - tt), 0.2)
      push(b, j, qx / d, qy / d, depth * tt, 0.2)
    }
  }
}

/**
 * Jello–jello contact. Close boundary nodes repel as in the C++ version, and a
 * node that has crossed into the other outline is pushed back out through the
 * nearest edge, with the opposite push shared by that edge's two nodes.
 */
function contact(A: Body, B: Body) {
  separate(A, B)
  separate(B, A)
}

function separate(A: Body, B: Body) {
  const n = boundary.length
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const j of boundary) {
    minX = Math.min(minX, B.p[2 * j]!)
    maxX = Math.max(maxX, B.p[2 * j]!)
    minY = Math.min(minY, B.p[2 * j + 1]!)
    maxY = Math.max(maxY, B.p[2 * j + 1]!)
  }
  const pad = spacing * 0.5
  const sign = B.restArea > 0 ? 1 : -1
  for (const i of boundary) {
    const x = A.p[2 * i]!
    const y = A.p[2 * i + 1]!
    if (x < minX - pad || x > maxX + pad || y < minY - pad || y > maxY + pad) continue
    let inside = false
    let best = Infinity
    let be = 0
    let bt = 0
    let bnx = 0
    let bny = 0
    for (let e = 0; e < n; e++) {
      const a = boundary[e]!
      const b = boundary[(e + 1) % n]!
      const ax = B.p[2 * a]!
      const ay = B.p[2 * a + 1]!
      const bx = B.p[2 * b]!
      const by = B.p[2 * b + 1]!
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
      const ex = bx - ax
      const ey = by - ay
      const l2 = ex * ex + ey * ey || 1e-9
      const tt = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2))
      const d = Math.hypot(x - (ax + ex * tt), y - (ay + ey * tt))
      if (d < best) {
        best = d
        be = e
        bt = tt
        const len = Math.sqrt(l2)
        bnx = (ey / len) * sign
        bny = (-ex / len) * sign
      }
    }
    const skin = spacing * 0.35
    if (!inside && best >= skin) continue
    // Clamped and softened: a hard projection here fights the stiff springs and injects energy.
    const depth = Math.min(inside ? best + skin : skin - best, spacing * 0.3) * 0.1
    const a = boundary[be]!
    const b = boundary[(be + 1) % n]!
    push(A, i, bnx, bny, depth * 0.5, 0.3)
    push(B, a, -bnx, -bny, depth * 0.5 * (1 - bt), 0.3)
    push(B, b, -bnx, -bny, depth * 0.5 * bt, 0.3)
  }
}

function step(dt: number) {
  const h = dt / SUBSTEPS
  for (let s = 0; s < SUBSTEPS; s++) {
    for (const b of bodies) {
      rk4(b, h)
      collide(b)
      edgesOffCircles(b)
    }
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) contact(bodies[i]!, bodies[j]!)
    simTime += h
  }
  // Fail-safe: a body that stays folded or non-finite is replaced by a fresh one.
  for (let k = 0; k < bodies.length; k++) {
    const b = bodies[k]!
    const r = area(b.p) / b.restArea
    b.bad = Number.isFinite(r) && r > 0.35 ? 0 : b.bad + dt
    if (b.bad > 0.6) {
      if (dragBody === b) onUp()
      bodies.splice(k, 1)
      spawn(W * (H > W * 1.1 ? 0.3 : 0.56), -spacing * N, 0, 0, 0)
      k--
    }
  }
}

const { point } = useCanvasLoop(canvas, {
  setup(w, h) {
    layout(w, h)
    drop()
  },
  resize(w, h) {
    const sx = w / W
    const sy = h / H
    for (const b of bodies)
      for (let i = 0; i < NODES; i++) {
        b.p[2 * i]! *= sx
        b.p[2 * i + 1]! *= sy
      }
    const oldSpacing = spacing
    layout(w, h)
    if (Math.abs(spacing - oldSpacing) > 0.5) drop()
  },
  frame({ ctx, width, height, dt, time }) {
    meter(time * 1000)
    step(dt)
    let ratio = 0
    for (const b of bodies) ratio += area(b.p) / b.restArea
    areaPercent.value = bodies.length ? Math.round((ratio / bodies.length) * 100) : 100
    draw(ctx, width, height)
  },
})

function draw(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const ink = cssColor('--text')
  const faint = cssColor('--rule-strong')
  const accent = cssColor('--accent')
  ctx.clearRect(0, 0, width, height)
  const R = world

  // Wave pool.
  const pool = R.pool
  ctx.beginPath()
  for (let x = pool.x0; x <= width + 4; x += 6) {
    const y = pool.base + pool.amp * Math.sin(pool.k * x - pool.omega * simTime)
    if (x === pool.x0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = ink
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.lineTo(width, floor)
  ctx.lineTo(pool.x0, floor)
  ctx.closePath()
  ctx.fillStyle = accent
  ctx.globalAlpha = 0.06
  ctx.fill()
  ctx.globalAlpha = 1

  // Floor line (only drawn when the world stops above the headline).
  if (floor < height - 4) {
    ctx.strokeStyle = faint
    ctx.beginPath()
    ctx.moveTo(0, floor)
    ctx.lineTo(width, floor)
    ctx.stroke()
  }

  // Ramp.
  ctx.strokeStyle = faint
  ctx.lineCap = 'round'
  ctx.lineWidth = R.ramp.th * 2
  ctx.globalAlpha = 0.55
  ctx.beginPath()
  ctx.moveTo(R.ramp.ax, R.ramp.ay)
  ctx.lineTo(R.ramp.bx, R.ramp.by)
  ctx.stroke()
  if (R.slope) {
    ctx.lineWidth = 2
    ctx.globalAlpha = 0.4
    ctx.beginPath()
    ctx.moveTo(R.slope.ax, R.slope.ay)
    ctx.lineTo(R.slope.bx, R.slope.by)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.lineWidth = 1
  ctx.lineCap = 'butt'

  // Sphere.
  ctx.beginPath()
  ctx.arc(R.sphere.x, R.sphere.y, R.sphere.r, 0, Math.PI * 2)
  ctx.strokeStyle = faint
  ctx.setLineDash([3, 4])
  ctx.stroke()
  ctx.setLineDash([])

  // Cone.
  const c = R.cone
  ctx.beginPath()
  ctx.moveTo(c[0]!, c[1]!)
  ctx.lineTo(c[2]!, c[3]!)
  ctx.lineTo(c[4]!, c[5]!)
  ctx.closePath()
  ctx.fillStyle = ink
  ctx.globalAlpha = 0.05
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = faint
  ctx.stroke()

  // Helix: back beads faint, front beads solid, so the coil reads as 3D.
  for (const bead of R.helix) {
    ctx.beginPath()
    ctx.arc(bead.x, bead.y, R.helixR * (0.75 + 0.25 * bead.z), 0, Math.PI * 2)
    ctx.fillStyle = bead.z > 0 ? ink : faint
    ctx.globalAlpha = bead.z > 0 ? 0.55 : 0.5
    ctx.fill()
  }
  ctx.globalAlpha = 1

  for (const b of bodies) drawBody(ctx, b, ink, faint, accent)

  if (dragBody && dragNode >= 0) {
    ctx.strokeStyle = accent
    ctx.setLineDash([2, 3])
    ctx.beginPath()
    ctx.moveTo(dragBody.p[2 * dragNode]!, dragBody.p[2 * dragNode + 1]!)
    ctx.lineTo(anchor.x, anchor.y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(anchor.x, anchor.y, 4, 0, Math.PI * 2)
    ctx.fillStyle = accent
    ctx.fill()
  }
}

function drawBody(
  ctx: CanvasRenderingContext2D,
  b: Body,
  ink: string,
  faint: string,
  accent: string,
) {
  const { p } = b
  ctx.beginPath()
  boundary.forEach((i, n) =>
    n ? ctx.lineTo(p[2 * i]!, p[2 * i + 1]!) : ctx.moveTo(p[2 * i]!, p[2 * i + 1]!),
  )
  ctx.closePath()
  ctx.fillStyle = accent
  ctx.globalAlpha = b === dragBody ? 0.2 : 0.11
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.25
  ctx.stroke()

  // Springs colour by strain: calm springs stay grey, stretched ones turn signal orange.
  ctx.lineWidth = 0.9
  for (const s of springs) {
    if (s.kind === 2) continue
    const len = Math.hypot(p[2 * s.b]! - p[2 * s.a]!, p[2 * s.b + 1]! - p[2 * s.a + 1]!)
    const strain = Math.min(1, Math.abs(len - s.rest) / s.rest / 0.2)
    ctx.strokeStyle = strain > 0.15 ? accent : faint
    ctx.globalAlpha = (s.kind === 1 ? 0.25 : 0.45) + strain * 0.55
    ctx.beginPath()
    ctx.moveTo(p[2 * s.a]!, p[2 * s.a + 1]!)
    ctx.lineTo(p[2 * s.b]!, p[2 * s.b + 1]!)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.fillStyle = ink
  for (let i = 0; i < NODES; i++) {
    ctx.beginPath()
    ctx.arc(p[2 * i]!, p[2 * i + 1]!, isBoundary[i] ? 1.8 : 1.3, 0, Math.PI * 2)
    ctx.fill()
  }
}

function onDown(event: PointerEvent) {
  const q = point(event)
  let best: Body | null = null
  let bestNode = -1
  let bestD = 40 * 40
  for (const b of bodies)
    for (let i = 0; i < NODES; i++) {
      const d = (b.p[2 * i]! - q.x) ** 2 + (b.p[2 * i + 1]! - q.y) ** 2
      if (d < bestD) {
        bestD = d
        best = b
        bestNode = i
      }
    }
  if (!best) {
    // Empty space drops a new jello under the pointer (oldest one goes when full).
    if (q.y < floor - spacing * 4) spawn(q.x, q.y, 0, 0, (Math.random() - 0.5) * 0.8)
    return
  }
  dragBody = best
  dragNode = bestNode
  dragRadius = spacing * 3.4
  anchor.x = q.x
  anchor.y = q.y
  ;(event.target as Element).setPointerCapture(event.pointerId)
}
function onMove(event: PointerEvent) {
  if (!dragBody) return
  const q = point(event)
  anchor.x = q.x
  anchor.y = q.y
}
function onUp() {
  dragBody = null
  dragNode = -1
}

watchEffect(() => {
  telemetry.detail = `${bodyCount.value} ${t('jellos')} · ${bodyCount.value * NODES} ${t('nodes')} · ${t('area')} ${areaPercent.value}% · RK4`
})
defineExpose({ drop })
</script>

<style scoped>
.jello-scene {
  position: absolute;
  inset: 0;
}
.jello-scene canvas {
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
}
.jello-scene canvas:active {
  cursor: grabbing;
}
</style>
