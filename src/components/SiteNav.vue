<template>
  <header class="topbar" :class="{ flush }">
    <div class="topbar-inner">
      <div class="brand-block">
        <a
          href="#/"
          class="brand"
          :aria-label="`${t(site.name)} — ${t('back to introduction')}`"
          :aria-current="active === 'top' ? 'page' : undefined"
        >
          <span class="brand-name">{{ t(site.name) }}</span>
        </a>
        <span v-if="active === 'top' && telemetry.live" class="nav-telemetry" aria-hidden="true"
          ><span class="fps">{{ telemetry.fps }} fps</span> · {{ t(sceneNames[telemetry.scene]) }} ·
          {{ telemetry.detail }}</span
        >
      </div>
      <nav ref="nav" class="section-nav" :aria-label="t('Main navigation')">
        <a
          v-for="(section, index) in navSections"
          :key="section.id"
          :ref="(el) => (links[index] = el as HTMLElement | null)"
          :href="sectionHref(section.id)"
          :class="{ active: active === section.id }"
          :aria-current="active === section.id ? 'page' : undefined"
        >
          {{ t(section.nav) }}
        </a>
        <span class="nav-indicator" :style="indicator" aria-hidden="true"></span>
      </nav>
      <div class="topbar-actions">
        <a class="resume-link" :href="assetUrl(resumeHref)" target="_blank" rel="noopener">{{
          t('Résumé')
        }}</a>
        <button
          type="button"
          class="lang-switch"
          role="switch"
          :aria-checked="locale === 'zh'"
          aria-label="中文 / English"
          @click="toggleLocale"
        >
          <span class="lang-thumb" aria-hidden="true"></span>
          <span class="lang-option" :class="{ on: locale === 'en' }" lang="en">EN</span>
          <span class="lang-option" :class="{ on: locale === 'zh' }" lang="zh-CN">中</span>
        </button>
        <button
          type="button"
          class="search-trigger"
          :aria-label="t('Open command palette')"
          aria-keyshortcuts="Control+K Meta+K"
          @click="$emit('open-palette')"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4" />
            <path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.4" />
          </svg>
          <kbd>{{ shortcut }}</kbd>
        </button>
        <button
          type="button"
          class="theme-toggle"
          :aria-label="t(theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')"
          @click="onToggle"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" :class="theme">
            <mask id="theme-mask">
              <rect width="20" height="20" fill="#fff" />
              <circle class="moon-cut" cx="15" cy="5" r="5" fill="#000" />
            </mask>
            <circle class="sun-core" cx="10" cy="10" r="4.5" mask="url(#theme-mask)" />
            <g class="sun-rays" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
              <path
                d="M10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6 16 16M4 16l1.4-1.4M14.6 5.4 16 4"
              />
            </g>
          </svg>
        </button>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { assetUrl } from '@/assetUrl'
import { resumeHref, site, sections } from '@/data/site'
import { sectionHref, type SectionId } from '@/navigation'
import { useTheme } from '@/theme'
import { locale, t, toggleLocale } from '@/i18n'
import { telemetry } from '@/viewport'

const props = defineProps<{ active: SectionId }>()
/** The brand returns to the entry page, so the bar lists only the other sections. */
const navSections = sections.filter((section) => section.id !== 'top')
const sceneNames = { voronoi: 'voronoi', soft: 'soft body', splat: 'gaussian splat' } as const
defineEmits<{ 'open-palette': [] }>()

const { theme, toggle } = useTheme()
const nav = ref<HTMLElement | null>(null)
const links = ref<(HTMLElement | null)[]>([])
const indicator = ref<Record<string, string>>({ opacity: '0' })
const shortcut = ref('Ctrl K')
/** Flush with the live viewport until the page scrolls past it. */
const scrolled = ref(false)
const flush = computed(() => props.active === 'top' && !scrolled.value)
const onScroll = () => {
  const header = document.querySelector('.topbar')?.clientHeight ?? 64
  scrolled.value = window.scrollY > window.innerHeight - header - 8
}

/** A single underline slides between links instead of each link owning one. */
function placeIndicator() {
  const index = navSections.findIndex((section) => section.id === props.active)
  const link = links.value[index]
  if (!link) {
    indicator.value = { opacity: '0' }
    return
  }
  const pad = Number.parseFloat(getComputedStyle(link).paddingLeft) || 0
  indicator.value = {
    opacity: '1',
    transform: `translateX(${link.offsetLeft + pad}px) scaleX(${Math.max(link.offsetWidth - 2 * pad, 1)})`,
  }
  link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
}

function onToggle(event: MouseEvent) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  toggle(rect.left + rect.width / 2, rect.top + rect.height / 2)
}

let resizeObserver: ResizeObserver | undefined
watch(
  () => [props.active, locale.value],
  () => void nextTick(placeIndicator),
)
onMounted(() => {
  if (/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.value = '⌘K'
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  resizeObserver = new ResizeObserver(placeIndicator)
  if (nav.value) resizeObserver.observe(nav.value)
  void document.fonts?.ready.then(placeIndicator)
  placeIndicator()
})
onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('scroll', onScroll)
})
</script>
