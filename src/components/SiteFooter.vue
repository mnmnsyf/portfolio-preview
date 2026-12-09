<template>
  <footer class="footer">
    <div class="footer-cta">
      <template v-if="locale === 'zh'">
        <p class="footer-line">游戏开发、软件工程、图形学</p>
      </template>
      <template v-else>
        <p class="footer-line">Systems, graphics, simulation. Let’s talk.</p>
      </template>
      <div class="footer-email">
        <a :href="`mailto:${email}`">{{ email }}</a>
        <button type="button" class="copy" @click="copy">
          <span aria-live="polite">{{ t(copied ? 'Copied' : 'Copy') }}</span>
        </button>
      </div>
    </div>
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

const email = navLinks.find((l) => l.href.startsWith('mailto:'))!.href.slice('mailto:'.length)
const copied = ref(false)
const clock = ref('PT')
let timer: ReturnType<typeof setInterval> | undefined
let reset: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    await navigator.clipboard.writeText(email)
    copied.value = true
    clearTimeout(reset)
    reset = setTimeout(() => (copied.value = false), 1800)
  } catch {
    window.location.href = `mailto:${email}`
  }
}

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
  clearTimeout(reset)
})
</script>

<style scoped>
.footer {
  margin-top: 160px;
  border-top: 1px solid var(--text);
  padding-top: 64px;
}
.footer-line {
  margin: 14px 0 28px;
  font-family: var(--font-display);
  font-weight: 600;
  font-size: clamp(2.5rem, 6vw, 5rem);
  line-height: 0.96;
  letter-spacing: var(--display-tracking);
  max-width: 18ch;
}
.footer-email {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}
.footer-email a {
  font-size: var(--text-heading);
  color: var(--text);
  border-bottom: 1px solid var(--text);
}
.footer-email a:hover {
  color: var(--accent);
  border-color: var(--accent);
  text-decoration: none;
}
.copy {
  font-family: var(--font-body);
  font-size: var(--text-sm);
  padding: 5px 12px;
  border: 1px solid var(--rule-strong);
  border-radius: 999px;
  color: var(--text-muted);
  min-width: 72px;
}
.copy:hover {
  color: var(--text);
  border-color: var(--text-muted);
}
.footer-bottom {
  margin-top: 72px;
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
.footer-email a {
  text-decoration: none;
}
</style>
