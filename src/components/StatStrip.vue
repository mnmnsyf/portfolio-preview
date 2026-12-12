<template>
  <dl ref="root" class="stats">
    <div v-for="(stat, index) in stats" :key="stat.label" class="stat">
      <dt>{{ t(stat.label) }}</dt>
      <dd>
        <span class="stat-value" :class="{ rolled }">
          <span class="sr-only">{{ text[index] }}</span>
          <span aria-hidden="true" class="roll-row"
            ><template v-for="(ch, i) in text[index]" :key="i"
              ><span
                v-if="/\d/.test(ch)"
                class="roll"
                :style="{ '--d': ch, '--delay': `${index * 70 + i * 55}ms` }"
                ><span class="roll-strip"
                  ><span v-for="n in 20" :key="n">{{ (n - 1) % 10 }}</span></span
                ></span
              ><span v-else class="roll-sep">{{ ch }}</span></template
            ></span
          ></span
        ><span class="stat-suffix">{{ stat.suffix }}</span>
      </dd>
      <p class="stat-source">{{ t(stat.source) }}</p>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from '@/i18n'

/** Figures quoted from the experience and research entries. */
const stats = [
  {
    value: 8,
    suffix: '',
    label: 'production systems owned in a shipped UE5 game',
    source: 'Mandate Order · Digital Sky',
  },
  {
    value: 2000,
    suffix: '+',
    label: 'concurrent agents on dynamic road-graph routing',
    source: 'Multi-source Dijkstra',
  },
  {
    value: 85,
    suffix: '%',
    label: 'less connectivity time at 2,000 soldiers',
    source: 'Templated KD-tree · union-find',
  },
  {
    value: 2,
    suffix: '+',
    label: 'years of production C++, intern to full-time',
    source: 'Chengdu Digital Sky',
  },
]

const format = new Intl.NumberFormat('en-US')
const text = stats.map((stat) => format.format(stat.value))
/**
 * Each digit is a strip of 0-9 (twice) that rolls to its value when the strip first
 * scrolls into view. Server render, no-JS and reduced motion show final values.
 */
const rolled = ref(true)
const root = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !root.value) return
  rolled.value = false
  observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      observer?.disconnect()
      requestAnimationFrame(() => (rolled.value = true))
    },
    { threshold: 0.3 },
  )
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>
