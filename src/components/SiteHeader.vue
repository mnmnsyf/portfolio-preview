<template>
  <div id="top" class="entry">
    <header class="hero">
      <VoronoiField />
      <div class="hero-scrim" aria-hidden="true"></div>
      <div class="hero-inner">
        <h1 v-if="locale === 'zh'" class="hero-title">
          游戏开发、高性能 C++ 系统、图形学与物理仿真。
        </h1>
        <h1 v-else class="hero-title">
          I build <span class="nowrap">real-time</span> C++ systems for games, graphics and
          simulation.
        </h1>
        <div class="hero-foot">
          <p v-if="locale === 'zh'" class="hero-role">
            {{ t(site.name) }}。在 Steam 已上线的 Mandate Order 中负责 8 个生产系统；USC
            计算机科学硕士在读，寻找 2027 年全职机会。
          </p>
          <p v-else class="hero-role">
            {{ site.name }}. Eight production systems shipped in Mandate Order on Steam; M.S. CS at
            USC, open to 2027 full-time roles.
          </p>
          <a class="button button-primary" href="#/engine"
            >{{ t('Selected work') }} <span aria-hidden="true">→</span></a
          >
        </div>
      </div>
      <p class="hero-hint" data-no-site>
        {{ t('Voronoi partitions also ran') }}
        <a href="#/engine/project-mo">{{ t('land ownership in Mandate Order →') }}</a>
      </p>
    </header>

    <section class="chapter flagship" aria-labelledby="flagship-heading">
      <div class="flagship-grid">
        <div class="flagship-copy">
          <p class="meta-line">{{ t('Digital Sky · Steam Early Access · Aug 2026') }}</p>
          <h2 id="flagship-heading" class="display-title">Mandate Order</h2>
          <p class="flagship-text">
            {{
              t(
                'A Warring States war city-builder with real-time battles of thousands of soldiers. I built production C++ systems for it in Unreal Engine 5: threat-aware routing, spatial grouping, command relay, Voronoi land plots, the battle frontline, the skill system, and the input and UI layers.',
              )
            }}
          </p>
          <a class="text-link" href="#/engine/project-mo"
            >{{ t('Inside the systems') }} <span aria-hidden="true">→</span></a
          >
        </div>
        <ScreenshotCarousel
          :slides="mandateOrderScreenshots"
          label="Mandate Order featured screenshots"
          class="shipped-carousel"
        />
      </div>

      <div class="stage">
        <div class="stage-inner">
          <div class="stage-copy">
            <h2 id="stage-heading">{{ t('A soft body, running live') }}</h2>
            <p>
              {{
                t(
                  'Grab a node and throw it at the sphere. Toggle pressure and springs, and watch the solver state update every frame.',
                )
              }}
            </p>
            <a class="text-link" href="#/graphics/jello-simulation"
              >{{ t('The full simulation project') }} <span aria-hidden="true">→</span></a
            >
          </div>
          <SpringLattice class="stage-demo" />
        </div>
      </div>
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
      <StatStrip />
    </section>
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from 'vue'
import { site } from '@/data/site'
import { locale, t } from '@/i18n'
import { mandateOrderScreenshots } from '@/data/mandateOrderScreenshots'
import ScreenshotCarousel from './ScreenshotCarousel.vue'
import StatStrip from './StatStrip.vue'
import WorkIndex from './WorkIndex.vue'
import VoronoiField from './demos/VoronoiField.vue'

// The demo chunk loads on its own; if it fails, the rest of the page is unaffected.
const SpringLattice = defineAsyncComponent({
  loader: () => import('./demos/SpringLattice.vue'),
  onError: (_error, _retry, fail) => fail(),
})
</script>
