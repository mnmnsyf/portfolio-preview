import type { BackdropScene, SceneOptions } from './renderer'
import {
  FULLSCREEN_VERT,
  dropTarget,
  lookAt,
  mix,
  multiply,
  perspective,
  program,
  rng,
  target,
  type Palette,
  type Rgb,
  type Target,
} from './gl'

/**
 * A lattice tower of 3D Gaussian splats, drawn the way the CesiumJS work does
 * it: unsorted, with stochastic transparency (each fragment survives with
 * probability equal to its opacity, then depth-tests as if opaque). One frame
 * is noisy. While the camera moves, history is blended with a fixed weight, as
 * TAA does; when the camera holds still, frames go into a plain 1/N running
 * average and the image converges to what sorted blending would give.
 */

const SPLAT_VERT = `#version 300 es
in vec3 aPos;
in vec4 aColor;
in float aScale;
uniform mat4 uViewProj;
uniform mat4 uView;
uniform float uFocal;
out vec4 vColor;
flat out int vId;
void main() {
  vec4 view = uView * vec4(aPos, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
  // Cover 2.5 sigma of the Gaussian on screen.
  gl_PointSize = clamp(aScale * uFocal / max(-view.z, 0.1) * 5.0, 1.0, 96.0);
  vColor = aColor;
  vId = gl_VertexID;
}`

const SPLAT_FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
flat in int vId;
uniform uint uFrame;
out vec4 color;
uint hash(uint x) {
  x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
  return x;
}
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float alpha = vColor.a * exp(-3.125 * r2);
  uvec2 p = uvec2(gl_FragCoord.xy);
  uint h = hash(p.x * 1973u ^ p.y * 9277u ^ uint(vId) * 26699u ^ uFrame * 104729u);
  if (float(h) / 4294967295.0 >= alpha) discard;
  color = vec4(vColor.rgb, 1.0);
}`

const ACCUM_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uFrame;
uniform sampler2D uHistory;
uniform float uWeight;
out vec4 color;
void main() {
  vec3 f = texture(uFrame, vUv).rgb;
  vec3 h = texture(uHistory, vUv).rgb;
  color = vec4(mix(h, f, uWeight), 1.0);
}`

const COPY_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uSource;
out vec4 color;
void main() { color = vec4(texture(uSource, vUv).rgb, 1.0); }`

const MOVE_SECONDS = 5
const HOLD_SECONDS = 7

export function create(gl: WebGL2RenderingContext, options: SceneOptions): BackdropScene {
  const count = options.mobile ? 9000 : 26000
  const splatProgram = program(gl, SPLAT_VERT, SPLAT_FRAG)
  const accumProgram = program(gl, FULLSCREEN_VERT, ACCUM_FRAG)
  const copyProgram = program(gl, FULLSCREEN_VERT, COPY_FRAG)
  const u = {
    viewProj: gl.getUniformLocation(splatProgram, 'uViewProj'),
    view: gl.getUniformLocation(splatProgram, 'uView'),
    focal: gl.getUniformLocation(splatProgram, 'uFocal'),
    frame: gl.getUniformLocation(splatProgram, 'uFrame'),
    accFrame: gl.getUniformLocation(accumProgram, 'uFrame'),
    accHistory: gl.getUniformLocation(accumProgram, 'uHistory'),
    accWeight: gl.getUniformLocation(accumProgram, 'uWeight'),
    copySource: gl.getUniformLocation(copyProgram, 'uSource'),
  }

  // Geometry: four tapering legs, cross bracing and a mast, plus a sparse ground ring.
  const random = rng(4047)
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 4)
  const scales = new Float32Array(count)
  const kinds = new Uint8Array(count)
  const segments: [Rgb, Rgb][] = []
  const leg = (h: number) => 1.25 * (1 - h / 4.6) + 0.18
  const corners = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]
  for (const [cx, cz] of corners)
    segments.push([
      [cx! * leg(0), 0, cz! * leg(0)],
      [cx! * leg(4.2), 4.2, cz! * leg(4.2)],
    ])
  for (let h = 0.3; h < 4.2; h += 0.6) {
    for (let c = 0; c < 4; c++) {
      const [ax, az] = corners[c]!
      const [bx, bz] = corners[(c + 1) % 4]!
      const h2 = h + 0.6
      segments.push([
        [ax! * leg(h), h, az! * leg(h)],
        [bx! * leg(h2), h2, bz! * leg(h2)],
      ])
      segments.push([
        [bx! * leg(h), h, bz! * leg(h)],
        [ax! * leg(h2), h2, az! * leg(h2)],
      ])
      segments.push([
        [ax! * leg(h), h, az! * leg(h)],
        [bx! * leg(h), h, bz! * leg(h)],
      ])
    }
  }
  segments.push([
    [0, 4.2, 0],
    [0, 5.6, 0],
  ])
  const lengths = segments.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
  const total = lengths.reduce((s, l) => s + l, 0)

  for (let i = 0; i < count; i++) {
    let x: number, y: number, z: number
    if (i < count * 0.72) {
      let pick = random() * total
      let s = 0
      while (pick > lengths[s]! && s < segments.length - 1) pick -= lengths[s++]!
      const [a, b] = segments[s]!
      const k = pick / lengths[s]!
      const j = 0.05
      x = a[0] + (b[0] - a[0]) * k + (random() - 0.5) * j
      y = a[1] + (b[1] - a[1]) * k + (random() - 0.5) * j
      z = a[2] + (b[2] - a[2]) * k + (random() - 0.5) * j
      kinds[i] = 0
      scales[i] = 0.012 + random() * 0.016
    } else if (i < count * 0.95) {
      const r = 1.6 + Math.sqrt(random()) * 2.6
      const angle = random() * Math.PI * 2
      x = Math.cos(angle) * r
      y = random() * 0.05
      z = Math.sin(angle) * r
      kinds[i] = 1
      scales[i] = 0.018 + random() * 0.03
    } else {
      // A loose veil of large, faint splats around the structure: hard to sort, easy to see converge.
      const angle = random() * Math.PI * 2
      const r = 0.6 + random() * 2.4
      x = Math.cos(angle) * r
      y = 0.4 + random() * 5
      z = Math.sin(angle) * r
      kinds[i] = 2
      scales[i] = 0.035 + random() * 0.05
    }
    positions.set([x, y, z], i * 3)
  }
  const tones = Array.from({ length: count }, () => random())

  const vao = gl.createVertexArray()!
  gl.bindVertexArray(vao)
  const buffer = (data: Float32Array, name: string, size: number) => {
    const b = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, b)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(splatProgram, name)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
    return b
  }
  const posBuffer = buffer(positions, 'aPos', 3)
  const colorBuffer = buffer(colors, 'aColor', 4)
  const scaleBuffer = buffer(scales, 'aScale', 1)
  gl.bindVertexArray(null)

  function paint(palette: Palette) {
    for (let i = 0; i < count; i++) {
      const t = tones[i]!
      let c: Rgb
      let a: number
      if (kinds[i] === 0) {
        c = t < 0.22 ? palette.accent : mix(palette.ink, palette.bg, t * 0.35)
        a = 0.55 + t * 0.4
      } else if (kinds[i] === 1) {
        c = mix(palette.ink, palette.bg, 0.55 + t * 0.3)
        a = 0.18 + t * 0.3
      } else {
        c = t < 0.35 ? mix(palette.accent, palette.bg, 0.3) : mix(palette.ink, palette.bg, 0.4)
        a = 0.1 + t * 0.2
      }
      colors.set([c[0], c[1], c[2], a], i * 4)
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, colors, gl.STATIC_DRAW)
  }
  let palette = options.palette
  paint(palette)

  let frameTarget: Target | null = null
  let history: [Target | null, Target | null] = [null, null]
  let width = 0
  let height = 0
  let frameIndex = 0
  let still = 0
  let moving = true
  let clock = options.reduced ? MOVE_SECONDS : 0
  let accumulated = 0

  function ensureTargets(w: number, h: number) {
    if (frameTarget && w === width && h === height) return
    width = w
    height = h
    dropTarget(gl, frameTarget)
    dropTarget(gl, history[0])
    dropTarget(gl, history[1])
    frameTarget = target(gl, w, h, { depth: true })
    history = [
      target(gl, w, h, { float: options.floatTargets }),
      target(gl, w, h, { float: options.floatTargets }),
    ]
    still = 0
    accumulated = 0
  }

  const maxFrames = options.floatTargets ? 1024 : 64

  return {
    render(out, _time, dt) {
      ensureTargets(out.width, out.height)
      if (!options.reduced) clock += dt
      const phase = clock % (MOVE_SECONDS + HOLD_SECONDS)
      const nowMoving = !options.reduced && phase < MOVE_SECONDS
      if (nowMoving !== moving) {
        moving = nowMoving
        // History is already a decent estimate; count it as a few frames when the hold starts.
        if (!moving) still = 4
      }
      // The camera turns with an ease-in-out during the move, then holds exactly still.
      const cycles = Math.floor(clock / (MOVE_SECONDS + HOLD_SECONDS))
      const k = Math.min(1, phase / MOVE_SECONDS)
      const eased = k * k * (3 - 2 * k)
      const azimuth = 0.6 + (cycles + eased) * 1.1
      const eye: Rgb = [
        Math.cos(azimuth) * 15,
        4.6 + Math.sin(azimuth * 0.5) * 0.8,
        Math.sin(azimuth) * 15,
      ]
      const aspect = width / height
      const wide = !options.mobile && aspect >= 1
      const proj = perspective(0.62, aspect, 0.1, 80, wide ? -0.62 : 0, wide ? -0.18 : -0.3)
      const view = lookAt(eye, [0, 2.6, 0])
      const viewProj = multiply(proj, view)

      // 1. One stochastic frame.
      const fb = frameTarget!
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fbo)
      gl.viewport(0, 0, width, height)
      gl.clearColor(palette.bg[0], palette.bg[1], palette.bg[2], 1)
      gl.clearDepth(1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LESS)
      gl.disable(gl.BLEND)
      gl.useProgram(splatProgram)
      gl.uniformMatrix4fv(u.viewProj, false, viewProj)
      gl.uniformMatrix4fv(u.view, false, view)
      gl.uniform1f(u.focal, height / 2 / Math.tan(0.31))
      gl.uniform1ui(u.frame, frameIndex++)
      gl.bindVertexArray(vao)
      gl.drawArrays(gl.POINTS, 0, count)
      gl.bindVertexArray(null)
      gl.disable(gl.DEPTH_TEST)

      // 2. Fold it into history: fixed weight while moving, 1/N while still.
      let weight: number
      if (accumulated === 0) weight = 1
      else if (moving) weight = 0.2
      else weight = 1 / Math.min(++still, maxFrames)
      accumulated++
      const [read, write] = history
      gl.bindFramebuffer(gl.FRAMEBUFFER, write!.fbo)
      gl.useProgram(accumProgram)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, fb.color)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, read!.color)
      gl.uniform1i(u.accFrame, 0)
      gl.uniform1i(u.accHistory, 1)
      gl.uniform1f(u.accWeight, weight)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      history = [write, read]

      // 3. Present.
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo)
      gl.viewport(0, 0, out.width, out.height)
      gl.useProgram(copyProgram)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, write!.color)
      gl.uniform1i(u.copySource, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    setPalette(next) {
      palette = next
      paint(next)
      accumulated = 0
      still = 0
    },
    status() {
      const n = `${Math.round(count / 1000)}k splats`
      return moving ? `${n} · moving · TAA` : `${n} · still · ${Math.min(still, maxFrames)} frames`
    },
    settled() {
      return options.reduced && still >= maxFrames
    },
    dispose() {
      dropTarget(gl, frameTarget)
      dropTarget(gl, history[0])
      dropTarget(gl, history[1])
      gl.deleteBuffer(posBuffer)
      gl.deleteBuffer(colorBuffer)
      gl.deleteBuffer(scaleBuffer)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(splatProgram)
      gl.deleteProgram(accumProgram)
      gl.deleteProgram(copyProgram)
    },
  }
}
