<template>
  <footer class="footer">
    <div class="footer-bottom">
      <nav class="link-row footer-links" :aria-label="t('Contact and profiles')">
        <a
          v-for="l in navLinks"
          :key="l.href"
          :href="assetUrl(l.href)"
          :target="l.href.startsWith('mailto:') ? undefined : '_blank'"
          rel="noopener"
        >
          <IconGlyph :name="l.icon" />
          {{ t(l.label) }}
        </a>
      </nav>
      <p class="footer-meta">
        <span
          >{{ locale === 'zh' ? '北京' : 'Los Angeles' }}
          <span class="clock">{{ clock }}</span></span
        >
        <span>{{ t('Last updated') }} {{ t(site.lastUpdated) }}</span>
        <span>Vue · WebGL2 · Canvas</span>
      </p>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { assetUrl } from '@/assetUrl'
import { site, navLinks } from '@/data/site'
import IconGlyph from './IconGlyph.vue'
import { locale, t } from '@/i18n'

const clock = ref('PT')
let timer: ReturnType<typeof setInterval> | undefined

/** Local time where the reader is likely to be: Beijing for Chinese, Los Angeles otherwise. */
const formatters = {
  en: { locale: 'en-US', timeZone: 'America/Los_Angeles', timeZoneName: 'short' as const },
  zh: { locale: 'zh-CN', timeZone: 'Asia/Shanghai', timeZoneName: undefined },
}
function tick() {
  if (typeof Intl === 'undefined') return
  const { locale: tag, ...zone } = formatters[locale.value]
  clock.value = new Intl.DateTimeFormat(tag, {
    ...zone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())
}
watch(locale, tick)
onMounted(() => {
  tick()
  timer = setInterval(tick, 15000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
})
</script>

<style scoped>
.footer {
  margin-top: 120px;
}
.footer-bottom {
  padding: 22px 0 36px;
  border-top: 1px solid var(--rule);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 16px 32px;
}
.footer-links a {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  border: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}
.footer-links a:hover {
  color: var(--text);
}
.footer-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 24px;
  font-family: var(--font-body);
  font-size: var(--text-sm);
  color: var(--text-faint);
}
.clock {
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
</style>
