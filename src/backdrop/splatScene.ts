import type { BackdropScene, SceneOptions } from './renderer'
import { assetUrl } from '@/assetUrl'
import {
  FULLSCREEN_VERT,
  dropTarget,
  lookAt,
  multiply,
  perspective,
  program,
  target,
  type Palette,
  type Rgb,
  type Target,
} from './gl'

/**
 * The tower tileset from the CesiumJS test data (286,868 Gaussians, the scene
 * every number in the progressive-accumulation PR was measured on), drawn the
 * way that work draws it: unsorted, with stochastic transparency. Each
 * fragment of each Gaussian survives with probability equal to its alpha and
 * then depth-tests as if opaque, so a single frame is noisy. While the camera
 * moves, history is blended with a fixed weight, as TAA does; once it holds
 * still, frames go into a plain 1/N running average and the image converges
 * to what sorted blending would give.
 *
 * public/backdrop/cesium-tower.bin keeps the 180k most visible splats, most
 * important first (so a prefix is a fair subset on phones): a 32-byte header
 * (magic, count, bbox min, bbox max) and 16 bytes per splat: position as
 * unorm16 in the bbox, RGB + opacity as unorm8, log scale as SPZ bytes, and
 * the rotation quaternion's xyz as unorm8 (w >= 0).
 */

const DATA_URL = '/backdrop/cesium-tower.bin'
const TOTAL_SPLATS = 286868

const SPLAT_VERT = `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec3 aPos;
layout(location = 2) in vec4 aColor;
layout(location = 3) in vec3 aScale;
layout(location = 4) in vec3 aRot;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec3 uMin;
uniform vec3 uMax;
uniform vec2 uViewport;
uniform vec2 uFocal;
out vec4 vColor;
out vec2 vOffset;
out vec3 vConic;
flat out int vId;
void main() {
  // Tileset space is z-up; the scene is y-up.
  vec3 p = mix(uMin, uMax, aPos);
  vec3 world = vec3(p.x, p.z, -p.y);
  vec3 s = exp(aScale * 255.0 / 16.0 - 10.0);
  vec3 q3 = aRot * 2.0 - 1.0;
  vec4 q = vec4(q3, sqrt(max(0.0, 1.0 - dot(q3, q3))));
  float x = q.x, y = q.y, z = q.z, w = q.w;
  mat3 R = mat3(
    1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y),
    2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x),
    2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y));
  mat3 M = R * mat3(s.x, 0.0, 0.0, 0.0, s.y, 0.0, 0.0, 0.0, s.z);
  mat3 swap = mat3(1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0, 1.0, 0.0);
  mat3 W = mat3(uView) * swap;
  mat3 cov = W * M * transpose(M) * transpose(W);
  vec4 view = uView * vec4(world, 1.0);
  vId = gl_InstanceID;
  if (view.z > -0.2 || aColor.a < 0.02) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec3 t = view.xyz;
  float lim = 1.3;
  float txz = clamp(t.x / t.z, -lim, lim) * t.z;
  float tyz = clamp(t.y / t.z, -lim, lim) * t.z;
  mat3 J = mat3(
    uFocal.x / t.z, 0.0, 0.0,
    0.0, uFocal.y / t.z, 0.0,
    -uFocal.x * txz / (t.z * t.z), -uFocal.y * tyz / (t.z * t.z), 0.0);
  mat3 c2 = J * cov * transpose(J);
  float a = c2[0][0] + 0.3, b = c2[0][1], d = c2[1][1] + 0.3;
  float det = a * d - b * b;
  if (det <= 0.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float mid = 0.5 * (a + d);
  float lambda = mid + sqrt(max(0.1, mid * mid - det));
  float radius = min(ceil(3.0 * sqrt(lambda)), 256.0);
  vConic = vec3(d, -b, a) / det;
  vOffset = aCorner * radius;
  vColor = aColor;
  vec4 clip = uProj * view;
  clip.xy += vOffset / uViewport * 2.0 * clip.w;
  gl_Position = clip;
}`

const SPLAT_FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vOffset;
in vec3 vConic;
flat in int vId;
uniform uint uFrame;
out vec4 color;
uint hash(uint x) {
  x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16;
  return x;
}
void main() {
  vec2 d = vOffset;
  float power = -0.5 * (vConic.x * d.x * d.x + vConic.z * d.y * d.y) - vConic.y * d.x * d.y;
  if (power > 0.0) discard;
  float alpha = min(0.99, vColor.a * exp(power));
  if (alpha < 1.0 / 255.0) discard;
  uvec2 p = uvec2(gl_FragCoord.xy);
  uint h = hash(p.x * 1973u ^ p.y * 9277u ^ hash(uint(vId) + uFrame * 104729u));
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
  const splatProgram = program(gl, SPLAT_VERT, SPLAT_FRAG)
  const accumProgram = program(gl, FULLSCREEN_VERT, ACCUM_FRAG)
  const copyProgram = program(gl, FULLSCREEN_VERT, COPY_FRAG)
  const loc = (name: string) => gl.getUniformLocation(splatProgram, name)
  const u = {
    view: loc('uView'),
    proj: loc('uProj'),
    min: loc('uMin'),
    max: loc('uMax'),
    viewport: loc('uViewport'),
    focal: loc('uFocal'),
    frame: loc('uFrame'),
    accFrame: gl.getUniformLocation(accumProgram, 'uFrame'),
    accHistory: gl.getUniformLocation(accumProgram, 'uHistory'),
    accWeight: gl.getUniformLocation(accumProgram, 'uWeight'),
    copySource: gl.getUniformLocation(copyProgram, 'uSource'),
  }

  const vao = gl.createVertexArray()!
  const cornerBuffer = gl.createBuffer()!
  const splatBuffer = gl.createBuffer()!
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  let count = 0
  let disposed = false
  const bboxMin: Rgb = [0, 0, 0]
  const bboxMax: Rgb = [0, 0, 0]
  void fetch(assetUrl(DATA_URL)!)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((data) => {
      if (disposed) return
      const head = new DataView(data, 0, 32)
      const stored = head.getUint32(4, true)
      for (let k = 0; k < 3; k++) {
        bboxMin[k] = head.getFloat32(8 + k * 4, true)
        bboxMax[k] = head.getFloat32(20 + k * 4, true)
      }
      count = Math.min(stored, options.mobile ? 60000 : stored)
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, splatBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data, 32, count * 16), gl.STATIC_DRAW)
      const attr = (index: number, size: number, type: number, offset: number) => {
        gl.enableVertexAttribArray(index)
        gl.vertexAttribPointer(index, size, type, true, 16, offset)
        gl.vertexAttribDivisor(index, 1)
      }
      attr(1, 3, gl.UNSIGNED_SHORT, 0)
      attr(2, 4, gl.UNSIGNED_BYTE, 6)
      attr(3, 3, gl.UNSIGNED_BYTE, 10)
      attr(4, 3, gl.UNSIGNED_BYTE, 13)
      gl.bindVertexArray(null)
      accumulated = 0
      still = 0
    })
    .catch(() => {
      count = 0
    })

  let palette: Palette = options.palette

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
  const FOV = 0.62

  return {
    render(out, _time, dt) {
      ensureTargets(out.width, out.height)
      if (!options.reduced && count > 0) clock += dt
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
      const azimuth = 0.9 + (cycles + eased) * 0.9
      const radius = 118
      const eye: Rgb = [
        Math.cos(azimuth) * radius,
        -6 + Math.sin(azimuth * 0.5) * 8,
        Math.sin(azimuth) * radius,
      ]
      const aspect = width / height
      const wide = !options.mobile && aspect >= 1
      const proj = perspective(FOV, aspect, 1, 400, wide ? -0.5 : 0, wide ? 0 : -0.25)
      const view = lookAt(eye, [0, 2, 0])
      const fy = height / 2 / Math.tan(FOV / 2)

      // 1. One stochastic frame.
      const fb = frameTarget!
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fbo)
      gl.viewport(0, 0, width, height)
      gl.clearColor(palette.bg[0], palette.bg[1], palette.bg[2], 1)
      gl.clearDepth(1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      if (count > 0) {
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LESS)
        gl.disable(gl.BLEND)
        gl.useProgram(splatProgram)
        gl.uniformMatrix4fv(u.view, false, view)
        gl.uniformMatrix4fv(u.proj, false, proj)
        gl.uniform3fv(u.min, bboxMin)
        gl.uniform3fv(u.max, bboxMax)
        gl.uniform2f(u.viewport, width, height)
        gl.uniform2f(u.focal, fy, fy)
        gl.uniform1ui(u.frame, frameIndex++)
        gl.bindVertexArray(vao)
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
        gl.bindVertexArray(null)
        gl.disable(gl.DEPTH_TEST)
      }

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
      accumulated = 0
      still = 0
    },
    status() {
      const shown = count.toLocaleString('en-US')
      const total = TOTAL_SPLATS.toLocaleString('en-US')
      const frames = Math.min(still, maxFrames)
      if (count === 0)
        return {
          title: 'Loading the CesiumJS tower capture…',
          detail: '',
          titleZh: '正在加载 CesiumJS 塔的扫描数据…',
          detailZh: '',
        }
      return {
        title: `Live in your browser: the CesiumJS tower scan, ${shown} of its ${total} Gaussian splats, drawn unsorted.`,
        detail: moving
          ? 'Camera moving: single frames are noisy, so they are blended the way TAA does.'
          : `Camera still: every frame counts equally. ${frames} frames averaged, converging to the sorted image.`,
        titleZh: `浏览器里实时渲染的 CesiumJS 塔扫描：${total} 个 Gaussian splat 中的 ${shown} 个，不排序。`,
        detailZh: moving
          ? '相机移动中：单帧有噪点，按 TAA 的方式混合。'
          : `相机静止：每帧等权平均，已累积 ${frames} 帧，正在收敛到排序渲染的画面。`,
      }
    },
    settled() {
      return options.reduced && count > 0 && still >= maxFrames
    },
    dispose() {
      disposed = true
      dropTarget(gl, frameTarget)
      dropTarget(gl, history[0])
      dropTarget(gl, history[1])
      gl.deleteBuffer(cornerBuffer)
      gl.deleteBuffer(splatBuffer)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(splatProgram)
      gl.deleteProgram(accumProgram)
      gl.deleteProgram(copyProgram)
    },
  }
}
