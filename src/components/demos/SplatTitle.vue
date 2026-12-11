<template>
  <canvas ref="canvas" class="splat-title" aria-hidden="true"></canvas>
</template>

<script setup lang="ts">
/**
 * The hero headline drawn as a few thousand Gaussian splats on WebGL 2.
 *
 * The real <h1> stays in the DOM (selectable, read by screen readers); this
 * layer samples its rendered glyphs, places one splat per sample, and pulls
 * each splat onto its glyph with a damped spring. The pointer pushes splats
 * aside, and scrolling out of the hero scatters them in depth. Without WebGL 2,
 * or with reduced motion, nothing mounts and the DOM headline shows as usual.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { locale } from '@/i18n'

const props = defineProps<{ host: HTMLElement | null }>()
const emit = defineEmits<{ ready: [boolean] }>()
const canvas = ref<HTMLCanvasElement | null>(null)

const STIFFNESS = 70
const DAMPING = 2 * Math.sqrt(STIFFNESS) * 0.62
const PUSH_RADIUS = 96
const PUSH_FORCE = 9000
const MAX_SPLATS = 12000
const ACCENT_SHARE = 0.03

let gl: WebGL2RenderingContext | null = null
let program: WebGLProgram | null = null
let buffer: WebGLBuffer | null = null
let uRes: WebGLUniformLocation | null = null
let uInk: WebGLUniformLocation | null = null
let uAccent: WebGLUniformLocation | null = null

let n = 0
let target = new Float32Array(0) // tx, ty
let pos = new Float32Array(0)
let vel = new Float32Array(0)
let seed = new Float32Array(0) // dirX, dirY, depth, delay
let tint = new Float32Array(0)
let scale = new Float32Array(0)
let gpu = new Float32Array(0) // x, y, size, alpha, tint
let step = 3
let width = 0
let height = 0
let dpr = 1
let raf = 0
let last = 0
let clock = 0
let visible = true
const pointer = { x: -1e4, y: -1e4, active: false }
let observer: IntersectionObserver | undefined
let resizeObserver: ResizeObserver | undefined
let themeObserver: MutationObserver | undefined

const VERT = `#version 300 es
in vec2 aPos; in float aSize; in float aAlpha; in float aTint;
uniform vec2 uRes;
out float vAlpha; out float vTint;
void main() {
  vec2 clip = aPos / uRes * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  gl_PointSize = aSize;
  vAlpha = aAlpha; vTint = aTint;
}`
const FRAG = `#version 300 es
precision mediump float;
in float vAlpha; in float vTint;
uniform vec3 uInk; uniform vec3 uAccent;
out vec4 color;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float a = exp(-5.0 * r2) * vAlpha;
  vec3 c = mix(uInk, uAccent, vTint);
  color = vec4(c * a, a);
}`

function compile(type: number, src: string) {
  const s = gl!.createShader(type)!
  gl!.shaderSource(s, src)
  gl!.compileShader(s)
  return gl!.getShaderParameter(s, gl!.COMPILE_STATUS) ? s : null
}

function rgb(name: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  document.body.appendChild(probe)
  const m = getComputedStyle(probe).color.match(/[\d.]+/g) ?? ['128', '128', '128']
  probe.remove()
  return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255]
}

function readColors() {
  if (!gl || !program) return
  gl.useProgram(program)
  gl.uniform3fv(uInk, rgb('--gl-ink'))
  gl.uniform3fv(uAccent, rgb('--gl-accent'))
}

function initGl() {
  const el = canvas.value
  if (!el) return false
  gl = el.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true })
  if (!gl) return false
  const vs = compile(gl.VERTEX_SHADER, VERT)
  const fs = compile(gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return false
  program = gl.createProgram()!
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
  gl.useProgram(program)
  buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  const stride = 5 * 4
  const attrs: [string, number, number][] = [
    ['aPos', 2, 0],
    ['aSize', 1, 8],
    ['aAlpha', 1, 12],
    ['aTint', 1, 16],
  ]
  for (const [name, size, offset] of attrs) {
    const loc = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset)
  }
  uRes = gl.getUniformLocation(program, 'uRes')
  uInk = gl.getUniformLocation(program, 'uInk')
  uAccent = gl.getUniformLocation(program, 'uAccent')
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  readColors()
  return true
}

/** Rasterize the live headline, word by word at its laid-out positions, and keep one sample per cell. */
function sample(assemble: boolean) {
  const host = props.host
  const el = canvas.value
  const title = host?.querySelector<HTMLElement>('.hero-title')
  if (!host || !el || !title) return
  const box = host.getBoundingClientRect()
  width = box.width
  height = box.height
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  el.width = Math.round(width * dpr)
  el.height = Math.round(height * dpr)

  const style = getComputedStyle(title)
  const fontSize = parseFloat(style.fontSize)
  const off = document.createElement('canvas')
  off.width = Math.ceil(width)
  off.height = Math.ceil(height)
  const g = off.getContext('2d', { willReadFrequently: true })!
  g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  if ('letterSpacing' in g)
    (g as unknown as { letterSpacing: string }).letterSpacing = style.letterSpacing
  g.fillStyle = '#000'
  g.textBaseline = 'alphabetic'

  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? ''
    const re = /\S+/g
    for (let m = re.exec(text); m; m = re.exec(text)) {
      range.setStart(node, m.index)
      range.setEnd(node, m.index + m[0].length)
      // A word can wrap only at its spaces, so each word is one rect; CJK text breaks per glyph.
      const rects = [...range.getClientRects()]
      if (rects.length === 1) {
        const r = rects[0]!
        const metrics = g.measureText(m[0])
        g.fillText(m[0], r.left - box.left, r.top - box.top + metrics.fontBoundingBoxAscent)
      } else {
        for (let i = 0; i < m[0].length; i++) {
          range.setStart(node, m.index + i)
          range.setEnd(node, m.index + i + 1)
          const r = range.getBoundingClientRect()
          const ch = m[0][i]!
          g.fillText(
            ch,
            r.left - box.left,
            r.top - box.top + g.measureText(ch).fontBoundingBoxAscent,
          )
        }
      }
    }
  }

  const img = g.getImageData(0, 0, off.width, off.height).data
  // Han strokes are thinner than Latin stems, so they need a finer grid to stay legible.
  step = Math.min(4, Math.max(2, Math.round(fontSize / (locale.value === 'zh' ? 34 : 26))))
  let points: number[] = []
  for (;;) {
    points = []
    for (let y = 0; y < off.height; y += step) {
      for (let x = 0; x < off.width; x += step) {
        if (img[(y * off.width + x) * 4 + 3]! > 110) {
          // Jitter inside the cell so the glyphs read as a splat cloud, not a pixel grid.
          points.push(
            x + step * (0.2 + Math.random() * 0.6),
            y + step * (0.2 + Math.random() * 0.6),
          )
        }
      }
    }
    if (points.length / 2 <= MAX_SPLATS) break
    step += 1
  }

  const prevPos = pos
  const prevN = n
  n = points.length / 2
  target = new Float32Array(points)
  pos = new Float32Array(n * 2)
  vel = new Float32Array(n * 2)
  seed = new Float32Array(n * 4)
  tint = new Float32Array(n)
  scale = new Float32Array(n)
  gpu = new Float32Array(n * 5)
  const titleBox = title.getBoundingClientRect()
  const left = titleBox.left - box.left
  const span = Math.max(1, titleBox.width)
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2
    seed[i * 4] = Math.cos(angle)
    seed[i * 4 + 1] = Math.sin(angle) - 0.6
    seed[i * 4 + 2] = Math.random()
    // A left-to-right sweep with jitter, so the line resolves the way it reads.
    seed[i * 4 + 3] = ((target[i * 2]! - left) / span) * 0.7 + Math.random() * 0.25
    tint[i] = Math.random() < ACCENT_SHARE ? 1 : 0
    scale[i] = 0.8 + Math.random() * 0.45
    if (!assemble && i < prevN) {
      pos[i * 2] = prevPos[i * 2]!
      pos[i * 2 + 1] = prevPos[i * 2 + 1]!
    } else if (assemble) {
      // Start as a loose cloud on the right of the frame, where the scene is.
      const r = Math.sqrt(-2 * Math.log(Math.random() + 1e-6)) * Math.min(width, height) * 0.16
      const a = Math.random() * Math.PI * 2
      pos[i * 2] = width * 0.72 + Math.cos(a) * r
      pos[i * 2 + 1] = height * 0.42 + Math.sin(a) * r * 0.7
    } else {
      pos[i * 2] = target[i * 2]!
      pos[i * 2 + 1] = target[i * 2 + 1]!
    }
  }
  clock = assemble ? 0 : 10
}

function frame(t: number) {
  raf = requestAnimationFrame(frame)
  if (!gl || !visible || n === 0) {
    last = t
    return
  }
  const dt = Math.min((t - (last || t)) / 1000, 1 / 30)
  last = t
  clock += dt

  const host = props.host!
  const top = host.getBoundingClientRect().top
  const scroll = Math.min(Math.max(-top / Math.max(1, height), 0), 1)
  const scatter = scroll * scroll * (3 - 2 * scroll)

  const sub = 2
  const h = dt / sub
  const r2 = PUSH_RADIUS * PUSH_RADIUS
  for (let s = 0; s < sub; s++) {
    for (let i = 0; i < n; i++) {
      const ix = i * 2
      const iy = ix + 1
      if (clock < seed[i * 4 + 3]!) continue
      let ax = STIFFNESS * (target[ix]! - pos[ix]!) - DAMPING * vel[ix]!
      let ay = STIFFNESS * (target[iy]! - pos[iy]!) - DAMPING * vel[iy]!
      if (pointer.active) {
        const dx = pos[ix]! - pointer.x
        const dy = pos[iy]! - pointer.y
        const d2 = dx * dx + dy * dy
        if (d2 < r2 && d2 > 1) {
          const d = Math.sqrt(d2)
          const f = (PUSH_FORCE * (1 - d / PUSH_RADIUS)) / d
          // Mostly outward, with a slight swirl so the hole closes like a fluid.
          ax += f * (dx - dy * 0.35)
          ay += f * (dy + dx * 0.35)
        }
      }
      vel[ix] = vel[ix]! + ax * h
      vel[iy] = vel[iy]! + ay * h
      pos[ix] = pos[ix]! + vel[ix]! * h
      pos[iy] = pos[iy]! + vel[iy]! * h
    }
  }

  const base = step * 3 * dpr
  const spread = Math.max(width, height) * 0.4
  for (let i = 0; i < n; i++) {
    const depth = seed[i * 4 + 2]!
    const k = scatter * (0.4 + depth)
    const o = i * 5
    gpu[o] = pos[i * 2]! + seed[i * 4]! * spread * k
    gpu[o + 1] = pos[i * 2 + 1]! + seed[i * 4 + 1]! * spread * k
    // Splats nearer the camera grow and fade as they fly out of focus.
    gpu[o + 2] = base * scale[i]! * (1 + scatter * depth * 4)
    const waiting = clock < seed[i * 4 + 3]! ? 0.35 : 1
    const fade = Math.max(0, 1 - scatter * (1.6 + depth))
    gpu[o + 3] = waiting * fade * fade
    gpu[o + 4] = tint[i]!
  }

  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform2f(uRes, width, height)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, gpu, gl.DYNAMIC_DRAW)
  gl.drawArrays(gl.POINTS, 0, n)
}

function onPointer(event: PointerEvent) {
  const host = props.host
  if (!host) return
  const box = host.getBoundingClientRect()
  pointer.x = event.clientX - box.left
  pointer.y = event.clientY - box.top
  pointer.active = pointer.y >= 0 && pointer.y <= box.height
}
function onLeave() {
  pointer.active = false
}

let resizeTimer = 0
function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = window.setTimeout(() => sample(false), 120)
}

onMounted(async () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !initGl()) {
    emit('ready', false)
    return
  }
  await document.fonts?.ready
  sample(true)
  emit('ready', true)
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  resizeObserver = new ResizeObserver(onResize)
  if (props.host) resizeObserver.observe(props.host)
  observer = new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? false))
  if (props.host) observer.observe(props.host)
  themeObserver = new MutationObserver(readColors)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
  raf = requestAnimationFrame(frame)
})

watch(locale, async () => {
  if (!gl) return
  await nextTick()
  sample(true)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  clearTimeout(resizeTimer)
  window.removeEventListener('pointermove', onPointer)
  document.documentElement.removeEventListener('pointerleave', onLeave)
  resizeObserver?.disconnect()
  observer?.disconnect()
  themeObserver?.disconnect()
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
})
</script>

<style scoped>
.splat-title {
  position: absolute;
  inset: 0;
  z-index: 2;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
