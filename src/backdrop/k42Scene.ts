import type { BackdropScene, SceneOptions } from './renderer'
import { assetUrl } from '@/assetUrl'
import {
  lookAt,
  multiply,
  perspective,
  program,
  rng,
  type Mat4,
  type Palette,
  type Rgb,
} from './gl'

/**
 * K-42, the target asteroid of the K-42 Interceptor game, drawn from the
 * game's own assets: the 58,000-triangle mesh and baked colour and normal
 * maps that were imported into Unreal, plus the asset package's gameplay
 * data (centre of mass, principal spin axis and the four modelled gas vents).
 *
 * The scene repeats one beat of the game: the asteroid tumbles about its
 * principal axis and vents gas; an impactor flies in and hits it off the
 * centre of mass; the dotted line is the path before the hit and the
 * coloured one the deflected path after it (angle exaggerated so it reads).
 *
 * public/backdrop/k42.bin: a 40-byte header (magic, vertex count, index
 * count, bbox min, bbox max) and 14 bytes per vertex (position as unorm16 in
 * the bbox, normal as snorm8 ×3 + pad, UV as unorm16), then uint16 indices.
 * Mesh units are 100 m, body space is z-up as exported from Blender.
 */

const MESH_URL = '/backdrop/k42.bin'
const COLOR_URL = '/backdrop/k42-d.jpg'
const NORMAL_URL = '/backdrop/k42-n.jpg'

// From the asset package (metres / 100, Blender body space).
const CENTER_OF_MASS: Rgb = [-0.324, -0.034, 0.035]
const SPIN_AXIS: Rgb = [0.0076, 0.5729, 0.8196]
const JETS: { pos: Rgb; normal: Rgb }[] = [
  { pos: [1.535, 0.468, 1.284], normal: [0.312, 0.596, 0.74] },
  { pos: [0.725, 1.16, 0.313], normal: [0.112, 0.823, 0.557] },
  { pos: [1.969, -0.736, 1.032], normal: [0.974, -0.213, 0.078] },
  { pos: [-0.192, 0.643, 0.967], normal: [-0.494, 0.44, 0.751] },
]
const CYCLE = 14
const LAUNCH = 3
const IMPACT = 7.5
const SPIN_RATE = 0.16

const MESH_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform vec3 uMin;
uniform vec3 uMax;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vUv;
void main() {
  vec4 world = uModel * vec4(mix(uMin, uMax, aPos), 1.0);
  vWorld = world.xyz;
  vNormal = mat3(uModel) * aNormal;
  vUv = aUv;
  gl_Position = uViewProj * world;
}`

const MESH_FRAG = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec2 vUv;
uniform sampler2D uColor;
uniform sampler2D uNormalMap;
uniform vec3 uSun;
uniform vec3 uEye;
uniform vec3 uAmbient;
uniform float uFlash;
uniform vec3 uFlashPos;
out vec4 color;
void main() {
  // Tangent frame from screen derivatives (the bake has no tangents).
  vec3 n = normalize(vNormal);
  vec3 dp1 = dFdx(vWorld), dp2 = dFdy(vWorld);
  vec2 duv1 = dFdx(vUv), duv2 = dFdy(vUv);
  vec3 dp2perp = cross(dp2, n), dp1perp = cross(n, dp1);
  vec3 t = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 b = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(dot(t, t), dot(b, b)) + 1e-12);
  vec3 m = texture(uNormalMap, vUv).xyz * 2.0 - 1.0;
  vec3 N = normalize(mat3(t * invmax, b * invmax, n) * m);
  vec3 albedo = pow(texture(uColor, vUv).rgb, vec3(2.2));
  float diffuse = max(dot(N, uSun), 0.0);
  float rim = pow(1.0 - max(dot(n, normalize(uEye - vWorld)), 0.0), 3.0) * 0.25;
  float flash = uFlash / (1.0 + dot(vWorld - uFlashPos, vWorld - uFlashPos) * 1.5);
  vec3 lit = albedo * (diffuse * 1.5 + uAmbient) + rim * uAmbient + flash * vec3(1.0, 0.85, 0.6);
  color = vec4(pow(lit, vec3(1.0 / 2.2)), 1.0);
}`

const POINT_VERT = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec4 aColor;
layout(location = 2) in float aSize;
uniform mat4 uViewProj;
uniform float uScale;
out vec4 vColor;
void main() {
  gl_Position = uViewProj * vec4(aPos, 1.0);
  gl_PointSize = max(1.0, aSize * uScale);
  vColor = aColor;
}`

const POINT_FRAG = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 color;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r = dot(d, d);
  if (r > 1.0) discard;
  float a = vColor.a * (1.0 - r);
  color = vec4(vColor.rgb * a, a);
}`

function normalize(v: Rgb): Rgb {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** Body (Blender, z-up) to scene (y-up), rotated about the centre of mass. */
function bodyMatrix(angle: number): Mat4 {
  const [x, y, z] = SPIN_AXIS
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const t = 1 - c
  // Rotation about the spin axis (column-major 3×3).
  const r = [
    t * x * x + c,
    t * x * y + s * z,
    t * x * z - s * y,
    t * x * y - s * z,
    t * y * y + c,
    t * y * z + s * x,
    t * x * z + s * y,
    t * y * z - s * x,
    t * z * z + c,
  ]
  // Then swap axes: scene = (bx, bz, -by).
  const m = new Float32Array(16)
  for (let col = 0; col < 3; col++) {
    const bx = r[col * 3]!
    const by = r[col * 3 + 1]!
    const bz = r[col * 3 + 2]!
    m[col * 4] = bx
    m[col * 4 + 1] = bz
    m[col * 4 + 2] = -by
  }
  // Translation keeps the centre of mass at the origin.
  const [cx, cy, cz] = CENTER_OF_MASS
  for (let row = 0; row < 3; row++)
    m[12 + row] = -(m[row]! * cx + m[4 + row]! * cy + m[8 + row]! * cz)
  m[15] = 1
  return m
}

function transformPoint(m: Mat4, p: Rgb): Rgb {
  return [
    m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!,
    m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!,
    m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!,
  ]
}

function transformDir(m: Mat4, d: Rgb): Rgb {
  return [
    m[0]! * d[0] + m[4]! * d[1] + m[8]! * d[2],
    m[1]! * d[0] + m[5]! * d[1] + m[9]! * d[2],
    m[2]! * d[0] + m[6]! * d[1] + m[10]! * d[2],
  ]
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}

interface Particle {
  p: Rgb
  v: Rgb
  age: number
  life: number
  size: number
  kind: 0 | 1
}

export function create(gl: WebGL2RenderingContext, options: SceneOptions): BackdropScene {
  const meshProgram = program(gl, MESH_VERT, MESH_FRAG)
  const pointProgram = program(gl, POINT_VERT, POINT_FRAG)
  const mu = (name: string) => gl.getUniformLocation(meshProgram, name)
  const pu = (name: string) => gl.getUniformLocation(pointProgram, name)

  const meshVao = gl.createVertexArray()!
  const vertexBuffer = gl.createBuffer()!
  const indexBuffer = gl.createBuffer()!
  const colorTexture = gl.createTexture()!
  const normalTexture = gl.createTexture()!
  let indexCount = 0
  let texturesReady = 0
  let disposed = false
  const bboxMin: Rgb = [0, 0, 0]
  const bboxMax: Rgb = [0, 0, 0]

  void fetch(assetUrl(MESH_URL)!)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((data) => {
      if (disposed) return
      const head = new DataView(data, 0, 40)
      const vertices = head.getUint32(4, true)
      const indices = head.getUint32(8, true)
      for (let k = 0; k < 3; k++) {
        bboxMin[k] = head.getFloat32(12 + k * 4, true)
        bboxMax[k] = head.getFloat32(24 + k * 4, true)
      }
      gl.bindVertexArray(meshVao)
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 40, vertices * 14), gl.STATIC_DRAW)
      gl.enableVertexAttribArray(0)
      gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 14, 0)
      gl.enableVertexAttribArray(1)
      gl.vertexAttribPointer(1, 3, gl.BYTE, true, 14, 6)
      gl.enableVertexAttribArray(2)
      gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, 14, 10)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
      gl.bufferData(
        gl.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(data.slice(40 + vertices * 14, 40 + vertices * 14 + indices * 2)),
        gl.STATIC_DRAW,
      )
      gl.bindVertexArray(null)
      indexCount = indices
    })
    .catch(() => (indexCount = 0))

  for (const [url, tex] of [
    [COLOR_URL, colorTexture],
    [NORMAL_URL, normalTexture],
  ] as const) {
    void loadImage(assetUrl(url)!)
      .then((image) => {
        if (disposed) return
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        texturesReady++
      })
      .catch(() => undefined)
  }

  // Points: vent gas, ejecta, the impactor and its trail, and the two paths.
  const MAX_POINTS = 2400
  const pointData = new Float32Array(MAX_POINTS * 8)
  const pointVao = gl.createVertexArray()!
  const pointBuffer = gl.createBuffer()!
  gl.bindVertexArray(pointVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, pointData.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12)
  gl.enableVertexAttribArray(2)
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28)
  gl.bindVertexArray(null)

  const random = rng(42)
  const particles: Particle[] = []
  const maxGas = options.mobile ? 500 : 1100
  let palette: Palette = options.palette
  // Reduced motion shows the beat just after the hit, held still.
  let clock = options.reduced ? IMPACT + 2.2 : 0
  let lastPhase = options.reduced ? IMPACT + 2.2 : 0
  let frames = 0
  let gasDebt = 0

  // Path of the asteroid through the scene: in from upper right, out to lower left.
  const pathDir = normalize([-1, -0.28, 0.45])
  const deflectedDir = normalize([-1, -0.28 - 0.3, 0.45 + 0.12])
  // The impactor comes in from the upper left, towards the camera side.
  const approachDir = normalize([-1, 0.4, 0.3])

  function spawnEjecta(at: Rgb, normal: Rgb) {
    const n = options.mobile ? 120 : 260
    for (let i = 0; i < n; i++) {
      const jitter: Rgb = [random() - 0.5, random() - 0.5, random() - 0.5]
      const d = normalize([
        normal[0] + jitter[0] * 1.6,
        normal[1] + jitter[1] * 1.6,
        normal[2] + jitter[2] * 1.6,
      ])
      const speed = 0.5 + random() * 2.2
      particles.push({
        p: [...at] as Rgb,
        v: [d[0] * speed, d[1] * speed, d[2] * speed],
        age: 0,
        life: 2.5 + random() * 2.5,
        size: 1.5 + random() * 2.5,
        kind: 1,
      })
    }
  }

  function step(dt: number, model: Mat4) {
    // Vent gas: each jet emits along its outward normal, in world space.
    gasDebt += dt * (options.mobile ? 90 : 200)
    while (gasDebt >= 1) {
      gasDebt -= 1
      if (particles.length >= maxGas + 400) break
      const jet = JETS[Math.floor(random() * JETS.length)]!
      const p = transformPoint(model, jet.pos)
      const n = transformDir(model, jet.normal)
      const spread = 0.35
      const d = normalize([
        n[0] + (random() - 0.5) * spread,
        n[1] + (random() - 0.5) * spread,
        n[2] + (random() - 0.5) * spread,
      ])
      const speed = 0.6 + random() * 0.9
      particles.push({
        p,
        v: [d[0] * speed, d[1] * speed, d[2] * speed],
        age: 0,
        life: 2.2 + random() * 1.8,
        size: 2 + random() * 4,
        kind: 0,
      })
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i]!
      q.age += dt
      if (q.age >= q.life) {
        particles[i] = particles[particles.length - 1]!
        particles.pop()
        continue
      }
      q.p[0] += q.v[0] * dt
      q.p[1] += q.v[1] * dt
      q.p[2] += q.v[2] * dt
      // Gas spreads and slows; ejecta keeps going.
      if (q.kind === 0) {
        q.v[0] *= 1 - 0.35 * dt
        q.v[1] *= 1 - 0.35 * dt
        q.v[2] *= 1 - 0.35 * dt
      }
    }
  }

  const fov = 0.55

  return {
    render(out, _time, dt) {
      const step_dt = options.reduced ? 0 : Math.min(dt, 0.05)
      clock += step_dt
      frames++
      const phase = clock % CYCLE
      const angle = clock * SPIN_RATE
      const model = bodyMatrix(angle)

      // Aim point: on the side facing the impactor, 80 m above the centre of mass, so the hit is off-centre.
      const hitWorld: Rgb = [approachDir[0] * 1.9, approachDir[1] * 1.9 + 0.8, approachDir[2] * 1.9]
      const hitNormal = approachDir
      if (!options.reduced) {
        if (lastPhase < IMPACT && phase >= IMPACT) spawnEjecta(hitWorld, hitNormal)
        step(step_dt, model)
      } else if (frames === 1) {
        // Fill the held frame with gas and fresh ejecta.
        for (let i = 0; i < 60; i++) step(0.05, model)
        spawnEjecta(hitWorld, hitNormal)
        for (let i = 0; i < 30; i++) step(0.05, model)
      }
      lastPhase = phase

      const aspect = out.width / out.height
      const wide = !options.mobile && aspect >= 1
      const drift = clock * 0.03
      const eye: Rgb = [Math.sin(drift) * 3 + 2, 3.2, 20 + Math.cos(drift) * 1.2]
      const proj = perspective(fov, aspect, 0.5, 200, wide ? -0.55 : 0, wide ? -0.05 : -0.3)
      const view = lookAt(eye, [0, 0, 0])
      const viewProj = multiply(proj, view)

      gl.clearColor(palette.bg[0], palette.bg[1], palette.bg[2], 1)
      gl.clearDepth(1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

      // Impact flash fades over a second.
      const sinceHit = phase - IMPACT
      const flash = sinceHit >= 0 && sinceHit < 1.2 ? (1 - sinceHit / 1.2) ** 2 * 3 : 0

      if (indexCount > 0 && texturesReady === 2) {
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LESS)
        gl.disable(gl.BLEND)
        gl.useProgram(meshProgram)
        gl.uniformMatrix4fv(mu('uModel'), false, model)
        gl.uniformMatrix4fv(mu('uViewProj'), false, viewProj)
        gl.uniform3fv(mu('uMin'), bboxMin)
        gl.uniform3fv(mu('uMax'), bboxMax)
        gl.uniform3fv(mu('uSun'), normalize([0.9, 0.55, 0.35]))
        gl.uniform3fv(mu('uEye'), eye)
        const lum = (palette.bg[0] + palette.bg[1] + palette.bg[2]) / 3
        gl.uniform3f(mu('uAmbient'), 0.05 + lum * 0.12, 0.055 + lum * 0.12, 0.065 + lum * 0.13)
        gl.uniform1f(mu('uFlash'), flash)
        gl.uniform3fv(mu('uFlashPos'), hitWorld)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, colorTexture)
        gl.uniform1i(mu('uColor'), 0)
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, normalTexture)
        gl.uniform1i(mu('uNormalMap'), 1)
        gl.bindVertexArray(meshVao)
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0)
        gl.bindVertexArray(null)
      }

      // Points.
      let count = 0
      const push = (p: Rgb, c: Rgb, a: number, size: number) => {
        if (count >= MAX_POINTS || a <= 0.003) return
        pointData.set([p[0], p[1], p[2], c[0], c[1], c[2], a, size], count * 8)
        count++
      }
      const dark = (palette.bg[0] + palette.bg[1] + palette.bg[2]) / 3 < 0.5
      const gas: Rgb = dark ? [0.8, 0.86, 0.95] : [0.35, 0.4, 0.5]
      const ink = palette.ink
      const accent = palette.accent

      // Paths, as dots every 35 m: the old one through the asteroid, and after the hit the new one.
      const deflected = sinceHit >= 0 ? Math.min(1, sinceHit / 1.5) : 0
      for (let s = -26; s <= 30; s += 0.35) {
        const behind = s < 0
        const fade = Math.min(1, (30 - Math.abs(s)) / 8) * Math.min(1, Math.abs(s) / 3.4)
        const p: Rgb = [pathDir[0] * s, pathDir[1] * s, pathDir[2] * s]
        push(p, ink, (behind ? 0.5 : 0.5 * (1 - 0.5 * deflected)) * fade, 2.4)
        if (!behind && deflected > 0 && s <= 30 * deflected) {
          const q: Rgb = [deflectedDir[0] * s, deflectedDir[1] * s, deflectedDir[2] * s]
          push(q, accent, 0.9 * fade, 2.6)
        }
      }

      // Impactor: launched from far off along the hit normal, steered onto the moving target.
      if (phase >= LAUNCH && phase < IMPACT) {
        const k = ((phase - LAUNCH) / (IMPACT - LAUNCH)) ** 1.6
        const from: Rgb = [
          hitWorld[0] + approachDir[0] * 17,
          hitWorld[1] + approachDir[1] * 17,
          hitWorld[2] + approachDir[2] * 17,
        ]
        const at = (kk: number): Rgb => [
          from[0] + (hitWorld[0] - from[0]) * kk,
          from[1] + (hitWorld[1] - from[1]) * kk,
          from[2] + (hitWorld[2] - from[2]) * kk,
        ]
        for (let j = 0; j < 40; j++) {
          const kk = k - j * 0.01
          if (kk < 0) break
          push(at(kk), accent, 0.7 * (1 - j / 40), 2.2)
        }
        push(at(k), dark ? [1, 1, 1] : accent, 1, 6)
      }

      for (const q of particles) {
        const life = q.age / q.life
        if (q.kind === 0)
          push(q.p, gas, 0.22 * (1 - life) * Math.min(1, q.age * 4), q.size * (1 + life * 2))
        else push(q.p, dark ? [1, 0.88, 0.7] : ink, 0.85 * (1 - life), q.size)
      }

      if (count > 0) {
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.depthMask(false)
        gl.useProgram(pointProgram)
        gl.uniformMatrix4fv(pu('uViewProj'), false, viewProj)
        gl.uniform1f(pu('uScale'), Math.max(0.6, out.height / 900))
        gl.bindVertexArray(pointVao)
        gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pointData, 0, count * 8)
        gl.drawArrays(gl.POINTS, 0, count)
        gl.bindVertexArray(null)
        gl.depthMask(true)
        gl.disable(gl.BLEND)
      }
      gl.disable(gl.DEPTH_TEST)
    },
    setPalette(next) {
      palette = next
      frames = 0
    },
    status() {
      const ready = indexCount > 0 && texturesReady === 2
      const phase = clock % CYCLE
      const title = ready
        ? 'Live: K-42, the 600 m target asteroid of K-42 Interceptor, drawn from the game’s own mesh, textures and vent data.'
        : 'Loading the K-42 asteroid from the game’s assets…'
      const titleZh = ready
        ? '实时渲染：K-42 Interceptor 里那颗 600 米的目标小行星，用的是游戏里的模型、贴图和喷口数据。'
        : '正在加载游戏里的 K-42 小行星资产…'
      if (!ready) return { title, detail: '', titleZh, detailZh: '' }
      if (phase < LAUNCH)
        return {
          title,
          detail: 'It tumbles about its principal axis; gas streams from its four vents.',
          titleZh,
          detailZh: '它绕主惯性轴翻滚，四个喷口在喷气。',
        }
      if (phase < IMPACT)
        return {
          title,
          detail: 'An impactor is inbound, aimed off the centre of mass.',
          titleZh,
          detailZh: '撞击器正在接近，瞄准点偏离质心。',
        }
      return {
        title,
        detail: 'Hit. Dotted line: the old path. Coloured line: the deflected one, exaggerated.',
        titleZh,
        detailZh: '命中。虚线是原轨道，彩色线是偏转后的轨道（角度放大了）。',
      }
    },
    settled() {
      return options.reduced && frames > 2
    },
    dispose() {
      disposed = true
      gl.deleteBuffer(vertexBuffer)
      gl.deleteBuffer(indexBuffer)
      gl.deleteBuffer(pointBuffer)
      gl.deleteVertexArray(meshVao)
      gl.deleteVertexArray(pointVao)
      gl.deleteTexture(colorTexture)
      gl.deleteTexture(normalTexture)
      gl.deleteProgram(meshProgram)
      gl.deleteProgram(pointProgram)
    },
  }
}
