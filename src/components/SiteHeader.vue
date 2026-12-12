<template>
  <div id="top" class="entry">
    <header ref="viewport" class="viewport" :data-scene="scene" :data-hero="variant">
      <div class="scene-layer">
        <Transition name="scene" mode="out-in">
          <VoronoiField v-if="scene === 'voronoi'" ref="sceneRef" />
          <JelloPlayground v-else-if="scene === 'soft'" ref="sceneRef" />
          <SplatScene v-else ref="sceneRef" />
        </Transition>
      </div>
      <div class="viewport-shade" aria-hidden="true"></div>
      <SplatTitle
        v-if="variant === 'overdrive'"
        :host="viewport"
        @ready="(ok) => (splatTitle = ok)"
      />

      <div class="viewport-inner">
        <Transition name="swap" mode="out-in">
          <a
            v-if="variant === 'bolder'"
            :key="scene"
            class="text-link scene-proof"
            :href="current.proofHref"
          >
            {{ t(current.proof) }} <span aria-hidden="true">→</span>
          </a>
        </Transition>
        <div class="stage-copy" :class="{ 'is-splat': splatTitle }">
          <h1 class="hero-title">{{ t(site.name) }}</h1>
          <p v-if="locale === 'zh'" v-blur-words="80" class="hero-role">
            图形与游戏开发：<em>渲染</em>、<em>物理仿真</em>、高性能 <em>C++ 引擎系统</em>。
          </p>
          <p v-else v-blur-words="80" class="hero-role">
            Graphics engineer building <em>rendering</em>, <em>simulation</em>{{ ' ' }} &amp;
            <span class="nowrap">real-time</span> <em>C++ engine systems</em>.
          </p>
          <dl class="hero-facts">
            <div v-for="fact in facts" :key="fact.label">
              <dt>{{ t(fact.label) }}</dt>
              <dd>{{ t(fact.text) }}</dd>
            </div>
          </dl>
          <div class="hero-actions">
            <button type="button" class="button button-primary" @click="toFlagship">
              {{ t('Explore flagship work') }} <span aria-hidden="true">→</span>
            </button>
            <a class="button" :href="email">{{ t('Get in touch') }}</a>
            <Transition name="swap" mode="out-in">
              <p v-if="variant !== 'bolder'" :key="scene" class="hero-hint">
                {{ t(current.hint) }}
              </p>
            </Transition>
          </div>
        </div>

        <div class="dock" data-no-site>
          <div
            ref="segmented"
            class="segmented"
            role="radiogroup"
            :aria-label="t('Viewport scene')"
          >
            <span class="segmented-thumb" aria-hidden="true" :style="thumbStyle"></span>
            <button
              v-for="item in scenes"
              :key="item.id"
              type="button"
              role="radio"
              :aria-checked="scene === item.id"
              @click="scene = item.id"
            >
              {{ t(item.label) }}
            </button>
          </div>
          <button type="button" class="dock-reset" @click="resetScene">
            <Transition name="swap" mode="out-in">
              <span :key="scene">{{ t(current.reset) }}</span>
            </Transition>
          </button>
          <Transition name="swap" mode="out-in">
            <p v-if="variant === 'bolder'" :key="scene" class="hero-hint dock-hint">
              {{ t(current.hint) }}
            </p>
          </Transition>
        </div>
      </div>
    </header>

    <section id="flagship" class="chapter flagship" aria-labelledby="flagship-heading">
      <div class="flagship-head">
        <p class="meta-line">{{ t('Digital Sky · Steam Early Access · Aug 2026') }}</p>
        <h2 id="flagship-heading" class="display-title">Mandate Order</h2>
        <p class="flagship-text">
          {{
            t(
              'A Warring States war city-builder with real-time battles of thousands of soldiers. I built production C++ systems for it in Unreal Engine 5: threat-aware routing, spatial grouping, command relay, Voronoi land plots, the battle frontline, the skill system, and the input and UI layers.',
            )
          }}
        </p>
      </div>
      <div class="flagship-grid">
        <ScreenshotCarousel
          :slides="mandateOrderScreenshots"
          label="Mandate Order featured screenshots"
          class="shipped-carousel"
        />
        <aside class="systems">
          <h3 class="systems-title">{{ t('Systems I owned') }}</h3>
          <ul>
            <li v-for="title in systems" :key="title">{{ t(title) }}</li>
          </ul>
          <a class="text-link" href="#/engine/project-mo"
            >{{ t('Inside the systems') }} <span aria-hidden="true">→</span></a
          >
        </aside>
      </div>
      <StatStrip />
    </section>

    <section class="chapter" aria-labelledby="work-heading">
      <h2 id="work-heading" class="chapter-title">{{ t('Selected work') }}</h2>
      <WorkIndex />
    </section>

    <section class="chapter closing" aria-labelledby="about-heading">
      <div class="closing-grid">
        <h2 id="about-heading" class="chapter-title">{{ t('About') }}</h2>
        <div class="about-copy prose">
          <!-- Authored HTML constants in src/data/site.ts; no external input is rendered. -->
          <p v-for="(paragraph, index) in site.bio" :key="index" v-html="t(paragraph)" />
          <a class="text-link" href="#/about"
            >{{ t('Experience, education and awards') }} <span aria-hidden="true">→</span></a
          >
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import { navLinks, site } from '@/data/site'
import { projectGroups } from '@/data/projects'
import { locale, t } from '@/i18n'
import { telemetry, type SceneId } from '@/viewport'
import { mandateOrderScreenshots } from '@/data/mandateOrderScreenshots'
import ScreenshotCarousel from './ScreenshotCarousel.vue'
import StatStrip from './StatStrip.vue'
import WorkIndex from './WorkIndex.vue'
import VoronoiField from './demos/VoronoiField.vue'
import SplatTitle from './demos/SplatTitle.vue'

// Scene chunks load on demand; a failed chunk leaves the viewport empty, not broken.
const JelloPlayground = defineAsyncComponent({
  loader: () => import('./demos/JelloPlayground.vue'),
  onError: (_error, _retry, fail) => fail(),
})
const SplatScene = defineAsyncComponent({
  loader: () => import('./demos/SplatScene.vue'),
  onError: (_error, _retry, fail) => fail(),
})

/**
 * Hero variants under review, picked with ?hero=bolder or ?hero=overdrive.
 * Without the parameter the page shows the current hero.
 */
type HeroVariant = 'current' | 'bolder' | 'overdrive'
const requested =
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('hero')
const variant: HeroVariant =
  requested === 'bolder' || requested === 'overdrive' ? requested : 'current'
const splatTitle = ref(false)

const scenes: {
  id: SceneId
  label: string
  reset: string
  hint: string
  proof: string
  proofHref: string
}[] = [
  {
    id: 'voronoi',
    label: 'Voronoi field',
    reset: 'Reset field',
    hint: 'Move the pointer to push the cells; click or tap to add a site.',
    proof: 'Voronoi land partitioning, shipped in Mandate Order',
    proofHref: '#/engine/project-mo',
  },
  {
    id: 'soft',
    label: 'Soft body 2D',
    reset: 'Drop again',
    hint: 'Grab a jello and throw it; click empty space to drop another.',
    proof: 'Mass-spring soft bodies, from my jello simulation',
    proofHref: '#/graphics/jello-simulation',
  },
  {
    id: 'splat',
    label: 'Gaussian splats',
    reset: 'Reset camera',
    hint: 'Drag to orbit the splat cloud.',
    proof: 'Gaussian splatting, the subject of my CesiumJS work',
    proofHref: '#/graphics/cesium-stochastic-splats',
  },
]

const facts = [
  { label: 'Now', text: 'fAIshion.ai · UCLA AIVC Lab' },
  { label: 'Study', text: 'M.S. CS · USC, Dec 2027' },
  { label: 'Algorithms', text: 'ICPC silver medalist' },
  { label: 'Open to', text: '2027 internships · graphics & engine' },
]
const email = navLinks.find((link) => link.icon === 'mail')?.href ?? ''

const scene = ref<SceneId>('voronoi')

/** A single thumb slides under the selected scene instead of each button repainting. */
const segmented = ref<HTMLElement | null>(null)
const thumbStyle = ref<Record<string, string>>({ opacity: '0' })
function placeThumb() {
  const box = segmented.value
  const active = box?.querySelector<HTMLElement>('[aria-checked="true"]')
  if (!box || !active) return
  thumbStyle.value = {
    width: `${active.offsetWidth}px`,
    height: `${active.offsetHeight}px`,
    transform: `translate(${active.offsetLeft}px, ${active.offsetTop}px)`,
  }
}
const current = computed(() => scenes.find((item) => item.id === scene.value)!)
const sceneRef = ref<{ reset?: () => void; drop?: () => void } | null>(null)
const viewport = ref<HTMLElement | null>(null)

/** Every Mandate Order system, across the role pages that each show a subset. */
const systems = [
  ...new Set(
    projectGroups
      .flatMap((group) => group.projects)
      .filter((project) => project.id === 'project-mo')
      .flatMap((project) => project.modules ?? [])
      .map((module) => module.title),
  ),
]

function resetScene() {
  sceneRef.value?.reset?.()
  sceneRef.value?.drop?.()
}

function toFlagship() {
  const target = document.getElementById('flagship')
  if (!target) return
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant', block: 'start' })
}

watch(scene, (id) => (telemetry.scene = id), { immediate: true })
watch([scene, locale], () => nextTick(placeThumb))

let observer: IntersectionObserver | undefined
onMounted(() => {
  placeThumb()
  document.fonts?.ready.then(placeThumb)
  window.addEventListener('resize', placeThumb)
  if (!viewport.value) return
  observer = new IntersectionObserver(([entry]) => {
    telemetry.live = entry?.isIntersecting ?? false
  })
  observer.observe(viewport.value)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', placeThumb)
  observer?.disconnect()
  telemetry.live = false
})
</script>
