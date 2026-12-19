import type { BackdropScene, SceneOptions } from './renderer'
import { lookAt, mix, multiply, perspective, program, rng, type Palette, type Rgb } from './gl'

/**
 * A simplified map in the spirit of the Mandate Order systems, not game
 * assets: Voronoi land plots owned by two sides, a frontline that drifts
 * between them, and squads of agents that march to the front. Agents keep
 * apart through a uniform spatial hash, and the hash cells they occupy are
 * drawn on the ground, so the data structure is visible under the crowd.
 */

const MESH_VERT = `#version 300 es
in vec3 aPos;
in vec3 aNormal;
in vec3 iOffset;
in vec3 iColor;
in float iHeading;
uniform mat4 uViewProj;
uniform vec3 uScale;
out vec3 vNormal;
out vec3 vColor;
void main() {
  float c = cos(iHeading), s = sin(iHeading);
  vec3 p = aPos * uScale;
  p = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
  vNormal = vec3(c * aNormal.x - s * aNormal.z, aNormal.y, s * aNormal.x + c * aNormal.z);
  vColor = iColor;
  gl_Position = uViewProj * vec4(p + iOffset, 1.0);
}`

const MESH_FRAG = `#version 300 es
precision mediump float;
in vec3 vNormal;
in vec3 vColor;
out vec4 color;
void main() {
  float light = 0.55 + 0.45 * max(dot(normalize(vNormal), normalize(vec3(0.4, 1.0, 0.3))), 0.0);
  color = vec4(vColor * light, 1.0);
}`

const GROUND_VERT = `#version 300 es
in vec2 aPos;
uniform mat4 uViewProj;
uniform vec2 uHalf;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = uViewProj * vec4(aPos.x * uHalf.x, 0.0, aPos.y * uHalf.y, 1.0);
}`

const GROUND_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec3 uBg;
out vec4 color;
void main() {
  vec3 c = texture(uMap, vUv).rgb;
  // Fade the map's edges into the page colour so the plane has no hard border.
  vec2 e = smoothstep(vec2(0.0), vec2(0.12), vUv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - vUv);
  color = vec4(mix(uBg, c, e.x * e.y), 1.0);
}`

const CELL_VERT = `#version 300 es
in vec2 aPos;
in vec3 iCell;
uniform mat4 uViewProj;
uniform float uCell;
out float vAlpha;
void main() {
  vAlpha = iCell.z;
  vec2 p = (iCell.xy + aPos * 0.46) * uCell;
  gl_Position = uViewProj * vec4(p.x, 0.012, p.y, 1.0);
}`

const CELL_FRAG = `#version 300 es
precision mediump float;
in float vAlpha;
uniform vec3 uColor;
out vec4 color;
void main() { color = vec4(uColor * vAlpha, vAlpha); }`

const HALF_X = 10
const HALF_Z = 6
const SITES = 30
const HASH = 0.6
const CELL = 1
const MAP_W = 400
const MAP_H = 240

export function create(gl: WebGL2RenderingContext, options: SceneOptions): BackdropScene {
  const count = options.mobile ? 520 : 1600
  const random = rng(8123)
  const meshProgram = program(gl, MESH_VERT, MESH_FRAG)
  const groundProgram = program(gl, GROUND_VERT, GROUND_FRAG)
  const cellProgram = program(gl, CELL_VERT, CELL_FRAG)
  const loc = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n)

  // Plots: jittered sites across the map.
  const sites: { x: number; z: number; owner: number }[] = []
  for (let i = 0; i < SITES; i++) {
    const col = i % 6
    const row = Math.floor(i / 6)
    sites.push({
      x: -HALF_X + (col + 0.5 + (random() - 0.5) * 0.8) * ((HALF_X * 2) / 6),
      z: -HALF_Z + (row + 0.5 + (random() - 0.5) * 0.8) * ((HALF_Z * 2) / 5),
      owner: 0,
    })
  }
  const nearest = new Uint8Array(MAP_W * MAP_H)
  for (let py = 0; py < MAP_H; py++) {
    for (let px = 0; px < MAP_W; px++) {
      const x = (px / MAP_W) * 2 * HALF_X - HALF_X
      const z = (py / MAP_H) * 2 * HALF_Z - HALF_Z
      let best = 0
      let bestD = Infinity
      for (let s = 0; s < SITES; s++) {
        const d = (sites[s]!.x - x) ** 2 + (sites[s]!.z - z) ** 2
        if (d < bestD) {
          bestD = d
          best = s
        }
      }
      nearest[py * MAP_W + px] = best
    }
  }

  const mapTexture = gl.createTexture()!
  const mapPixels = new Uint8Array(MAP_W * MAP_H * 4)
  let palette = options.palette
  function paintMap() {
    const base = mix(palette.bg, palette.ink, 0.04)
    const fills: Rgb[] = [mix(base, palette.accent, 0.1), mix(base, palette.ink, 0.07)]
    const edge = mix(palette.bg, palette.ink, 0.22)
    for (let py = 0; py < MAP_H; py++) {
      for (let px = 0; px < MAP_W; px++) {
        const i = py * MAP_W + px
        const s = nearest[i]!
        const border = (px > 0 && nearest[i - 1] !== s) || (py > 0 && nearest[i - MAP_W] !== s)
        const c = border ? edge : fills[sites[s]!.owner]!
        mapPixels.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], i * 4)
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, mapTexture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, MAP_W, MAP_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, mapPixels)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }

  let front = 0
  function assignOwners(force = false) {
    let changed = force
    for (const site of sites) {
      const owner = site.x < front ? 0 : 1
      if (owner !== site.owner) {
        site.owner = owner
        changed = true
      }
    }
    if (changed) paintMap()
  }
  assignOwners(true)

  // Agents, in squads of 32; each squad marches to a plot near the front on its own side.
  const px = new Float32Array(count)
  const pz = new Float32Array(count)
  const vx = new Float32Array(count)
  const vz = new Float32Array(count)
  const side = new Uint8Array(count)
  const squad = new Uint16Array(count)
  const squads = Math.ceil(count / 32)
  const goal = new Float32Array(squads * 2)
  const squadSide = new Uint8Array(squads)
  for (let s = 0; s < squads; s++) squadSide[s] = s % 2
  function retarget(s: number) {
    const mine = squadSide[s]!
    const candidates = sites.filter((site) => site.owner === mine)
    candidates.sort((a, b) => Math.abs(a.x - front) - Math.abs(b.x - front))
    const site = candidates[Math.floor(random() * Math.min(5, candidates.length))] ?? sites[0]!
    goal[s * 2] = site.x + (random() - 0.5) * 1.2
    goal[s * 2 + 1] = site.z + (random() - 0.5) * 1.2
  }
  for (let s = 0; s < squads; s++) retarget(s)
  for (let i = 0; i < count; i++) {
    const s = Math.floor(i / 32)
    squad[i] = s
    side[i] = squadSide[s]!
    const rear = side[i] === 0 ? -HALF_X + 1 : HALF_X - 1
    px[i] = rear + (random() - 0.5) * 3
    pz[i] = (random() * 2 - 1) * (HALF_Z - 1)
  }

  // Cube mesh for agents.
  const cube: number[] = []
  const faces: [Rgb, Rgb, Rgb][] = [
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ],
    [
      [0, -1, 0],
      [0, 0, -1],
      [1, 0, 0],
    ],
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, -1],
      [-1, 0, 0],
      [0, 1, 0],
    ],
  ]
  for (const [n, a, b] of faces) {
    const corner = (sa: number, sb: number) => [
      n[0] * 0.5 + a[0] * sa * 0.5 + b[0] * sb * 0.5,
      n[1] * 0.5 + a[1] * sa * 0.5 + b[1] * sb * 0.5 + 0.5,
      n[2] * 0.5 + a[2] * sa * 0.5 + b[2] * sb * 0.5,
      ...n,
    ]
    for (const [sa, sb] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ])
      cube.push(...corner(sa!, sb!))
  }

  const meshVao = gl.createVertexArray()!
  gl.bindVertexArray(meshVao)
  const cubeBuffer = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW)
  const attr = (p: WebGLProgram, name: string) => gl.getAttribLocation(p, name)
  gl.enableVertexAttribArray(attr(meshProgram, 'aPos'))
  gl.vertexAttribPointer(attr(meshProgram, 'aPos'), 3, gl.FLOAT, false, 24, 0)
  gl.enableVertexAttribArray(attr(meshProgram, 'aNormal'))
  gl.vertexAttribPointer(attr(meshProgram, 'aNormal'), 3, gl.FLOAT, false, 24, 12)
  const instanceData = new Float32Array(count * 7)
  const instanceBuffer = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, instanceData, gl.DYNAMIC_DRAW)
  for (const [name, size, offset] of [
    ['iOffset', 3, 0],
    ['iColor', 3, 12],
    ['iHeading', 1, 24],
  ] as const) {
    const l = attr(meshProgram, name)
    gl.enableVertexAttribArray(l)
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, 28, offset)
    gl.vertexAttribDivisor(l, 1)
  }
  gl.bindVertexArray(null)

  const quad = new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1])
  const groundVao = gl.createVertexArray()!
  gl.bindVertexArray(groundVao)
  const quadBuffer = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(attr(groundProgram, 'aPos'))
  gl.vertexAttribPointer(attr(groundProgram, 'aPos'), 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  const cellsX = (HALF_X * 2) / CELL
  const cellsZ = (HALF_Z * 2) / CELL
  const cellData = new Float32Array(cellsX * cellsZ * 3)
  const cellCounts = new Uint16Array(cellsX * cellsZ)
  const cellVao = gl.createVertexArray()!
  gl.bindVertexArray(cellVao)
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer)
  gl.enableVertexAttribArray(attr(cellProgram, 'aPos'))
  gl.vertexAttribPointer(attr(cellProgram, 'aPos'), 2, gl.FLOAT, false, 0, 0)
  const cellBuffer = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, cellBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, cellData, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(attr(cellProgram, 'iCell'))
  gl.vertexAttribPointer(attr(cellProgram, 'iCell'), 3, gl.FLOAT, false, 0, 0)
  gl.vertexAttribDivisor(attr(cellProgram, 'iCell'), 1)
  gl.bindVertexArray(null)

  // Uniform hash for separation: cell → first agent, agent → next agent in cell.
  const hashX = Math.ceil((HALF_X * 2) / HASH) + 2
  const hashZ = Math.ceil((HALF_Z * 2) / HASH) + 2
  const head = new Int32Array(hashX * hashZ)
  const next = new Int32Array(count)
  const hashOf = (x: number, z: number) => {
    const cx = Math.min(hashX - 1, Math.max(0, Math.floor((x + HALF_X) / HASH) + 1))
    const cz = Math.min(hashZ - 1, Math.max(0, Math.floor((z + HALF_Z) / HASH) + 1))
    return cz * hashX + cx
  }

  let clock = 0
  let lastOwners = 0
  function step(dt: number) {
    clock += dt
    front = Math.sin(clock * 0.07) * 3.2
    if (clock - lastOwners > 2) {
      lastOwners = clock
      assignOwners()
      for (let s = 0; s < squads; s++) {
        const gx = goal[s * 2]!
        const owner = gx < front ? 0 : 1
        if (owner !== squadSide[s]) retarget(s)
      }
    }
    head.fill(-1)
    for (let i = 0; i < count; i++) {
      const h = hashOf(px[i]!, pz[i]!)
      next[i] = head[h]!
      head[h] = i
    }
    const r = 0.16
    for (let i = 0; i < count; i++) {
      const s = squad[i]!
      let dx = goal[s * 2]! - px[i]!
      let dz = goal[s * 2 + 1]! - pz[i]!
      const dist = Math.hypot(dx, dz)
      let ax = 0
      let az = 0
      if (dist > 0.8) {
        ax += (dx / dist) * 0.9 - vx[i]!
        az += (dz / dist) * 0.9 - vz[i]!
      } else {
        ax -= vx[i]! * 2
        az -= vz[i]! * 2
        if (random() < 0.002) retarget(s)
      }
      const cx = Math.floor((px[i]! + HALF_X) / HASH) + 1
      const cz = Math.floor((pz[i]! + HALF_Z) / HASH) + 1
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          const hx = cx + ox
          const hz = cz + oz
          if (hx < 0 || hz < 0 || hx >= hashX || hz >= hashZ) continue
          for (let j = head[hz * hashX + hx]!; j >= 0; j = next[j]!) {
            if (j === i) continue
            dx = px[i]! - px[j]!
            dz = pz[i]! - pz[j]!
            const d2 = dx * dx + dz * dz
            if (d2 < r * r && d2 > 1e-6) {
              const d = Math.sqrt(d2)
              ax += (dx / d) * (r - d) * 30
              az += (dz / d) * (r - d) * 30
            }
          }
        }
      }
      vx[i] = vx[i]! + ax * dt * 2
      vz[i] = vz[i]! + az * dt * 2
      px[i] = Math.min(HALF_X - 0.3, Math.max(-HALF_X + 0.3, px[i]! + vx[i]! * dt))
      pz[i] = Math.min(HALF_Z - 0.3, Math.max(-HALF_Z + 0.3, pz[i]! + vz[i]! * dt))
    }
  }

  function upload() {
    const colorsBySide: Rgb[] = [palette.accent, mix(palette.ink, palette.bg, 0.15)]
    cellCounts.fill(0)
    for (let i = 0; i < count; i++) {
      const o = i * 7
      const c = colorsBySide[side[i]!]!
      instanceData[o] = px[i]!
      instanceData[o + 1] = 0
      instanceData[o + 2] = pz[i]!
      instanceData[o + 3] = c[0]
      instanceData[o + 4] = c[1]
      instanceData[o + 5] = c[2]
      instanceData[o + 6] = Math.atan2(vz[i]!, vx[i]!)
      const gx = Math.min(cellsX - 1, Math.max(0, Math.floor((px[i]! + HALF_X) / CELL)))
      const gz = Math.min(cellsZ - 1, Math.max(0, Math.floor((pz[i]! + HALF_Z) / CELL)))
      cellCounts[gz * cellsX + gx]!++
    }
    for (let z = 0; z < cellsZ; z++)
      for (let x = 0; x < cellsX; x++) {
        const o = (z * cellsX + x) * 3
        cellData[o] = x + 0.5 - HALF_X / CELL
        cellData[o + 1] = z + 0.5 - HALF_Z / CELL
        cellData[o + 2] = Math.min(cellCounts[z * cellsX + x]! / 10, 1) * 0.22
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instanceData)
    gl.bindBuffer(gl.ARRAY_BUFFER, cellBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cellData)
  }

  // Let the crowd settle into formation before the first frame is seen.
  for (let i = 0; i < 240; i++) step(1 / 30)
  let frames = 0

  return {
    render(out, time, dt) {
      if (!options.reduced) step(Math.min(dt, 1 / 30))
      upload()
      frames++
      const aspect = out.width / out.height
      const wide = !options.mobile && aspect >= 1
      const drift = options.reduced ? 0 : time * 0.04
      const eye: Rgb = [Math.sin(drift) * 3, 21, 15 + Math.cos(drift) * 1.5]
      const viewProj = multiply(
        perspective(0.75, aspect, 0.1, 90, wide ? -0.55 : 0, wide ? -0.3 : -0.35),
        lookAt(eye, [0, 0, 0.8]),
      )
      gl.clearColor(palette.bg[0], palette.bg[1], palette.bg[2], 1)
      gl.clearDepth(1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)

      gl.useProgram(groundProgram)
      gl.uniformMatrix4fv(loc(groundProgram, 'uViewProj'), false, viewProj)
      gl.uniform2f(loc(groundProgram, 'uHalf'), HALF_X, HALF_Z)
      gl.uniform3fv(loc(groundProgram, 'uBg'), palette.bg)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, mapTexture)
      gl.uniform1i(loc(groundProgram, 'uMap'), 0)
      gl.bindVertexArray(groundVao)
      gl.drawArrays(gl.TRIANGLES, 0, 6)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.useProgram(cellProgram)
      gl.uniformMatrix4fv(loc(cellProgram, 'uViewProj'), false, viewProj)
      gl.uniform1f(loc(cellProgram, 'uCell'), CELL)
      gl.uniform3fv(loc(cellProgram, 'uColor'), palette.accent)
      gl.bindVertexArray(cellVao)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, cellsX * cellsZ)
      gl.disable(gl.BLEND)

      gl.enable(gl.DEPTH_TEST)
      gl.useProgram(meshProgram)
      gl.uniformMatrix4fv(loc(meshProgram, 'uViewProj'), false, viewProj)
      gl.uniform3f(loc(meshProgram, 'uScale'), 0.11, 0.13, 0.07)
      gl.bindVertexArray(meshVao)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, count)
      gl.bindVertexArray(null)
      gl.disable(gl.DEPTH_TEST)
    },
    setPalette(next) {
      palette = next
      paintMap()
    },
    status() {
      const n = count.toLocaleString('en-US')
      return {
        title: `Simulated live: ${n} soldiers in squads of 32 fighting over ${SITES} Voronoi plots.`,
        detail: `Each squad heads for a plot on the moving front line; a ${HASH} m spatial hash keeps soldiers apart. Tinted cells are occupied.`,
        titleZh: `实时模拟：${n} 名士兵，每 32 人一队，争夺 ${SITES} 块 Voronoi 地块。`,
        detailZh: `每队奔向移动前线上的地块，${HASH} 米的空间哈希让士兵互相避开，着色格子表示有人占据。`,
      }
    },
    settled() {
      return options.reduced && frames > 2
    },
    dispose() {
      for (const b of [cubeBuffer, instanceBuffer, quadBuffer, cellBuffer]) gl.deleteBuffer(b)
      for (const v of [meshVao, groundVao, cellVao]) gl.deleteVertexArray(v)
      for (const p of [meshProgram, groundProgram, cellProgram]) gl.deleteProgram(p)
      gl.deleteTexture(mapTexture)
    },
  }
}
