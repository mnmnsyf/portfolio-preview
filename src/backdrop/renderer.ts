import { FULLSCREEN_VERT, dropTarget, program, target, type Palette, type Target } from './gl'

/**
 * One WebGL 2 canvas behind the role pages, shared by every project scene.
 *
 * Scenes are loaded on demand the first time their project comes into view
 * and kept until the page closes. Each renders into an offscreen target at a
 * reduced resolution; a composite pass cross-fades the outgoing and incoming
 * scene through a short blur. When nothing changes (no scene, or a settled
 * scene with reduced motion) the loop renders nothing at all.
 */

export interface SceneOptions {
  mobile: boolean
  reduced: boolean
  palette: Palette
  floatTargets: boolean
}

export interface BackdropScene {
  /** Render one frame into `out` (already bound, viewport set). */
  render(out: Target, time: number, dt: number): void
  resize?(width: number, height: number): void
  setPalette(palette: Palette): void
  /** A plain-language caption: what the scene is, then what it is doing right now. */
  status(): SceneStatus
  /** True when another frame would look the same (used with reduced motion). */
  settled?(): boolean
  dispose(): void
}

export interface SceneStatus {
  title: string
  detail: string
  titleZh: string
  detailZh: string
}

export type SceneFactory = (gl: WebGL2RenderingContext, options: SceneOptions) => BackdropScene

export type SceneLoader = () => Promise<{ create: SceneFactory }>

const COMPOSITE_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uMix;
uniform float uBlur;
uniform vec2 uTexel;
uniform vec3 uBg;
uniform float uHasFrom;
uniform float uHasTo;
out vec4 color;
vec3 tap(sampler2D t, float has) {
  if (has < 0.5) return uBg;
  vec2 o = uTexel * uBlur;
  vec3 c = texture(t, vUv).rgb * 0.36;
  c += texture(t, vUv + vec2(o.x, 0.0)).rgb * 0.16;
  c += texture(t, vUv - vec2(o.x, 0.0)).rgb * 0.16;
  c += texture(t, vUv + vec2(0.0, o.y)).rgb * 0.16;
  c += texture(t, vUv - vec2(0.0, o.y)).rgb * 0.16;
  return c;
}
void main() {
  color = vec4(mix(tap(uFrom, uHasFrom), tap(uTo, uHasTo), uMix), 1.0);
}`

const FADE_MS = 900

export class Backdrop {
  private gl: WebGL2RenderingContext
  private composite: WebGLProgram
  private uniforms: Record<string, WebGLUniformLocation | null> = {}
  private targets: Record<string, Target> = {}
  private scenes = new Map<string, BackdropScene>()
  private loading = new Map<string, Promise<BackdropScene | null>>()
  private from: string | null = null
  private to: string | null = null
  private fadeStart = 0
  private raf = 0
  private last = 0
  private running = false
  private width = 0
  private height = 0
  private scale: number
  private slowFrames = 0
  private options: SceneOptions
  private wanted: string | null = null
  private dirty = true
  onStatus?: (status: SceneStatus | null) => void
  private statusAt = 0

  constructor(
    private canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    private loaders: Record<string, SceneLoader>,
    options: Omit<SceneOptions, 'floatTargets'>,
  ) {
    this.gl = gl
    const floatTargets = !!gl.getExtension('EXT_color_buffer_float')
    this.options = { ...options, floatTargets }
    this.scale = options.mobile ? 0.6 : 0.85
    this.composite = program(gl, FULLSCREEN_VERT, COMPOSITE_FRAG)
    for (const name of ['uFrom', 'uTo', 'uMix', 'uBlur', 'uTexel', 'uBg', 'uHasFrom', 'uHasTo'])
      this.uniforms[name] = gl.getUniformLocation(this.composite, name)
    this.resize()
  }

  static create(
    canvas: HTMLCanvasElement,
    loaders: Record<string, SceneLoader>,
    options: Omit<SceneOptions, 'floatTargets'>,
  ) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false })
    if (!gl) return null
    try {
      return new Backdrop(canvas, gl, loaders, options)
    } catch {
      return null
    }
  }

  /** Show the scene for a project, or none; null and unknown ids fade to the page colour. */
  show(id: string | null) {
    const key = id && this.loaders[id] ? id : null
    this.wanted = key
    if (key && !this.scenes.has(key)) {
      void this.load(key).then(() => {
        if (this.wanted === key) this.switchTo(key)
      })
      return
    }
    this.switchTo(key)
  }

  private switchTo(key: string | null) {
    if (key === this.to) return
    this.from = this.to
    this.to = key
    this.fadeStart = performance.now()
    this.dirty = true
    this.kick()
  }

  private load(key: string) {
    let pending = this.loading.get(key)
    if (!pending) {
      pending = this.loaders[key]!()
        .then(({ create }) => {
          const scene = create(this.gl, this.options)
          scene.resize?.(this.width, this.height)
          this.scenes.set(key, scene)
          return scene
        })
        .catch(() => null)
      this.loading.set(key, pending)
    }
    return pending
  }

  setPalette(palette: Palette) {
    this.options.palette = palette
    for (const scene of this.scenes.values()) scene.setPalette(palette)
    this.dirty = true
    this.kick()
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.options.mobile ? 1 : 1.5)
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr * this.scale))
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr * this.scale))
    if (w === this.width && h === this.height) return
    this.width = w
    this.height = h
    this.canvas.width = w
    this.canvas.height = h
    for (const t of Object.values(this.targets)) dropTarget(this.gl, t)
    this.targets = {}
    for (const scene of this.scenes.values()) scene.resize?.(w, h)
    this.dirty = true
    this.kick()
  }

  private out(key: string) {
    this.targets[key] ??= target(this.gl, this.width, this.height, { depth: true })
    return this.targets[key]!
  }

  start() {
    this.running = true
    this.kick()
  }
  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }
  private kick() {
    if (this.running && !this.raf) {
      this.last = 0
      this.raf = requestAnimationFrame(this.tick)
    }
  }

  private tick = (now: number) => {
    this.raf = 0
    if (!this.running) return
    const dt = this.last ? Math.min((now - this.last) / 1000, 1 / 20) : 1 / 60
    this.last = now
    const fading = now - this.fadeStart < FADE_MS
    const active = this.to ? this.scenes.get(this.to) : undefined
    const idle = !fading && !this.dirty && (!active || active.settled?.())
    if (!idle) {
      this.frame(now, dt, fading)
      this.adapt(dt)
    }
    if (now - this.statusAt > 250) {
      this.statusAt = now
      this.onStatus?.(active?.status() ?? null)
    }
    this.raf = requestAnimationFrame(this.tick)
  }

  private frame(now: number, dt: number, fading: boolean) {
    const gl = this.gl
    const time = now / 1000
    const draw = (key: string | null) => {
      const scene = key ? this.scenes.get(key) : undefined
      if (!scene || !key) return null
      const out = this.out(key)
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo)
      gl.viewport(0, 0, out.width, out.height)
      scene.render(out, time, dt)
      return out
    }
    const to = draw(this.to)
    const from = fading ? draw(this.from) : null
    const k = fading ? Math.min(1, (now - this.fadeStart) / FADE_MS) : 1
    const eased = k * k * (3 - 2 * k)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.width, this.height)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.useProgram(this.composite)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, from?.color ?? null)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, to?.color ?? null)
    const u = this.uniforms
    gl.uniform1i(u.uFrom!, 0)
    gl.uniform1i(u.uTo!, 1)
    gl.uniform1f(u.uMix!, eased)
    // The blur peaks halfway through the cross-fade, the same motion as the page's blur swaps.
    gl.uniform1f(u.uBlur!, Math.sin(Math.PI * eased) * 6)
    gl.uniform2f(u.uTexel!, 1 / this.width, 1 / this.height)
    gl.uniform3fv(u.uBg!, this.options.palette.bg)
    gl.uniform1f(u.uHasFrom!, from ? 1 : 0)
    gl.uniform1f(u.uHasTo!, to ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.dirty = false
  }

  /** Lowers the render scale if frames keep running long, so the page stays smooth. */
  private adapt(dt: number) {
    this.slowFrames = dt > 0.028 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1)
    if (this.slowFrames > 90 && this.scale > 0.45) {
      this.scale = Math.max(0.45, this.scale - 0.15)
      this.slowFrames = 0
      this.resize()
    }
  }

  dispose() {
    this.stop()
    for (const scene of this.scenes.values()) scene.dispose()
    for (const t of Object.values(this.targets)) dropTarget(this.gl, t)
    this.gl.deleteProgram(this.composite)
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
