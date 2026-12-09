<template>
  <ul class="work-matrix">
    <li v-for="item in items" :key="item.href" :class="['work-card', item.size]">
      <a :href="item.href" class="work-link">
        <span class="work-media" :class="{ diagram: item.image.endsWith('.svg') }">
          <img :src="assetUrl(item.image)" alt="" loading="lazy" decoding="async" />
        </span>
        <span class="work-body">
          <span class="work-meta">
            <span>{{ t(item.kind) }}</span>
            <span class="tabular">{{ item.year }}</span>
          </span>
          <span class="work-title"
            >{{ t(item.title) }} <span class="work-arrow" aria-hidden="true">→</span></span
          >
          <span class="work-summary">{{ t(item.summary) }}</span>
        </span>
      </a>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { assetUrl } from '@/assetUrl'
import { t } from '@/i18n'

/** The matrix below the flagship; `wide` cards span two columns. */
const items = [
  {
    title: 'CesiumJS Gaussian Splats',
    summary: 'Progressive accumulation that brings stochastic splats to sorted quality',
    kind: 'Open source · WebGL 2 / GLSL',
    year: '2026',
    href: '#/graphics/cesium-stochastic-splats',
    image: '/cesium-splats-zoom.jpg',
    size: 'wide',
  },
  {
    title: 'ArticulateArena',
    summary: 'Evaluating articulated objects by the motions their joints induce',
    kind: 'Research · co-first author',
    year: '2026',
    href: '#/research/articulatearena',
    image: '/articulatearena-category.png',
    size: '',
  },
  {
    title: 'K-42 Interceptor',
    summary: 'Build a rocket, fly it by hand, and steer a DART-style probe into an asteroid',
    kind: 'Game jam · Project lead',
    year: '2026',
    href: '#/gameplay/k42-interceptor',
    image: '/k42-liftoff-poster.jpg',
    size: '',
  },
  {
    title: 'ANGLE Graphics SDK',
    summary: 'Native C++ EGL bridge to managed OpenGL ES APIs for .NET',
    kind: 'C++ / C# · EGL · GLES',
    year: '2026',
    href: '#/engine/angle-graphics-sdk',
    image: '/angle-sdk-architecture.svg',
    size: '',
  },
  {
    title: 'Path Tracing Denoising',
    summary: 'UE5 training data and a PyTorch denoiser for low-sample path tracing',
    kind: 'UE5 · PyTorch · ongoing',
    year: '2026',
    href: '#/graphics/path-tracing-denoising',
    image: '/denoising-workflow.svg',
    size: '',
  },
  {
    title: 'Inverse Kinematics & Skinning',
    summary: 'Jacobian IK through automatic differentiation, with mesh skinning',
    kind: 'Animation · live demo',
    year: '2026',
    href: '#/graphics/ik-skinning',
    image: '/ik-lbs-vs-dqs.jpg',
    size: '',
  },
  {
    title: 'Mass-Spring Soft Body',
    summary: 'Spring lattice with constraint-based collisions, Euler and RK4',
    kind: 'Simulation · live demo',
    year: '2026',
    href: '#/graphics/jello-simulation',
    image: '/jello-scene.jpg',
    size: 'wide',
  },
]
</script>

<style scoped>
.work-matrix {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}
.work-card.wide {
  grid-column: span 2;
}
.work-link {
  display: flex;
  flex-direction: column;
  height: 100%;
  border: 1px solid var(--rule);
  border-radius: 4px;
  background: var(--bg-inset);
  color: var(--text);
  overflow: hidden;
  transition: border-color var(--dur) var(--ease-out);
}
.work-link:hover,
.work-link:focus-visible {
  text-decoration: none;
  color: var(--text);
  border-color: var(--accent);
}
.work-media {
  position: relative;
  display: block;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: #0b0b0b;
}
.wide .work-media {
  aspect-ratio: auto;
  flex: 1;
  min-height: 260px;
}
.work-media img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--dur-slow) var(--ease-out);
}
.work-media.diagram {
  background: var(--bg-raised);
}
.work-media.diagram img {
  object-fit: contain;
  padding: 22px;
}
:root:not([data-theme='light']) .work-media.diagram img {
  /* The diagrams are drawn for paper; invert them into the darkroom palette. */
  filter: invert(0.92) hue-rotate(180deg);
}
.work-link:hover .work-media img {
  transform: scale(1.03);
}
.work-body {
  display: grid;
  gap: 8px;
  padding: 20px 22px 22px;
}
.work-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: var(--text-sm);
  color: var(--text-muted);
}
.work-title {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: var(--text-heading);
  line-height: 1.15;
  letter-spacing: var(--heading-tracking);
}
.work-arrow {
  display: inline-block;
  color: var(--accent);
  transition: transform var(--dur) var(--ease-out);
}
.work-link:hover .work-arrow {
  transform: translateX(6px);
}
.work-summary {
  font-size: var(--text-sm);
  line-height: 1.55;
  color: var(--text-muted);
}
@media (max-width: 960px) {
  .work-matrix {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .work-matrix {
    grid-template-columns: minmax(0, 1fr);
  }
  .work-card.wide {
    grid-column: auto;
  }
  .wide .work-media {
    aspect-ratio: 16 / 10;
    min-height: 0;
  }
}
</style>
