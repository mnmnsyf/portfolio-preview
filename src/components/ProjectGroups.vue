<template>
  <ProjectBackdrop :project="current" :veil="veil" />
  <div class="projects-layout">
    <nav class="project-rail" :aria-label="t('Project index')">
      <p class="rail-count">{{ entries.length }} {{ t('projects') }}</p>
      <div class="rail-group">
        <a
          v-for="entry in entries"
          :key="entry.project.id"
          :href="`#/${section}/${entry.project.id}`"
          class="rail-link"
          :class="{ current: current === entry.project.id }"
          :aria-current="current === entry.project.id ? 'true' : undefined"
        >
          <span class="rail-title">{{ t(entry.project.title) }}</span>
        </a>
      </div>
    </nav>

    <div class="project-stage">
      <nav ref="chips" class="project-chips" :aria-label="t('Project index (compact)')">
        <a
          v-for="entry in entries"
          :key="entry.project.id"
          :href="`#/${section}/${entry.project.id}`"
          class="chip"
          :class="{ current: current === entry.project.id }"
          :aria-current="current === entry.project.id ? 'true' : undefined"
          >{{ t(entry.project.title) }}</a
        >
      </nav>

      <div ref="list" class="project-list">
        <ProjectEntry
          v-for="entry in entries"
          :key="entry.project.id"
          :project="entry.project"
          :index="entry.index"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ProjectGroup } from '@/data/types'
import ProjectEntry from './ProjectEntry.vue'
import ProjectBackdrop from './ProjectBackdrop.vue'
import { t } from '@/i18n'

/**
 * Every project of a role page in one continuous scroll. The index follows
 * the project being read, and the address bar keeps that project's link so
 * it can be shared, without adding history entries.
 */
const props = defineProps<{ group: ProjectGroup; section: string; target?: string | null }>()

const entries = props.group.projects.map((project, i) => ({ project, index: i + 1 }))
const current = ref(
  entries.find((entry) => entry.project.id === props.target)?.project.id ?? entries[0]!.project.id,
)
watch(
  () => props.target,
  (id) => {
    if (id && entries.some((entry) => entry.project.id === id)) current.value = id
  },
)
watch(current, () => void nextTick(centerChip))

const veil = ref(0.45)
const chips = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
function centerChip() {
  const strip = chips.value
  const chip = strip?.querySelector<HTMLElement>('.chip.current')
  if (!strip || !chip) return
  strip.scrollTo({
    left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2,
    behavior: 'smooth',
  })
}

/** The project whose top has most recently passed the reading line is the current one. */
function spy() {
  const articles = list.value?.querySelectorAll<HTMLElement>(':scope > article')
  if (!articles?.length) return
  const line = window.innerHeight * 0.35
  let id = articles[0]!.id
  let top = articles[0]!.getBoundingClientRect().top
  for (const article of articles) {
    const rect = article.getBoundingClientRect()
    if (rect.top <= line) {
      id = article.id
      top = rect.top
    }
  }
  // The scene shows through around a project's title and quiets as the reader moves into the text.
  const depth = Math.min(Math.max((line - top) / (window.innerHeight * 0.8), 0), 1)
  veil.value = 0.45 + 0.42 * depth * depth * (3 - 2 * depth)
  if (id === current.value) return
  current.value = id
  const hash = `#/${props.section}/${id}`
  if (window.location.hash !== hash) history.replaceState(history.state, '', hash)
}
let frame = 0
function onScroll() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(spy)
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  centerChip()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  cancelAnimationFrame(frame)
})
</script>

<style scoped>
.project-list {
  display: grid;
  gap: 120px;
}

.projects-layout {
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  gap: 64px;
  align-items: start;
}

/* Index rail */
.project-rail {
  position: sticky;
  top: calc(var(--header-h) + 28px);
  max-height: calc(100dvh - var(--header-h) - 56px);
  overflow-y: auto;
  scrollbar-width: none;
  display: grid;
  gap: 22px;
  /* Room for the current item's highlight, which bleeds left of the text column. */
  padding: 0 4px 0 12px;
  margin-left: -12px;
}
.rail-count {
  font-family: var(--font-body);
  font-size: var(--text-sm);
  color: var(--text-faint);
  padding-bottom: 14px;
  border-bottom: 1px solid var(--text);
}
.rail-group {
  display: grid;
  gap: 2px;
}
.rail-link {
  display: grid;
  padding: 8px 12px;
  margin-left: -12px;
  border-radius: 8px;
  font-size: var(--text-sm);
  line-height: 1.35;
  color: var(--text-muted);
  transition:
    background-color 240ms,
    color 240ms;
}
.rail-link:hover {
  color: var(--text);
  background: var(--bg-inset);
  text-decoration: none;
}
.rail-link.current {
  color: var(--bg);
  background: var(--text);
}
/* Compact index for narrow screens */
.project-chips {
  display: none;
}

@media (max-width: 1100px) {
  /* Deep links land below the sticky project chips as well as the top bar. */
  .project-list > :deep(article) {
    scroll-margin-top: calc(var(--header-h) + 72px);
  }
  .projects-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .project-rail {
    display: none;
  }
  .project-chips {
    position: sticky;
    top: var(--header-h);
    z-index: 5;
    display: flex;
    gap: 6px;
    overflow-x: auto;
    scrollbar-width: none;
    margin: -12px calc(var(--gutter) * -1) 28px;
    padding: 10px var(--gutter);
    background: color-mix(in srgb, var(--bg) 88%, transparent);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--rule);
  }
  .project-chips::-webkit-scrollbar {
    display: none;
  }
  .chip {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 12px;
    border: 1px solid var(--rule-strong);
    border-radius: 999px;
    font-size: var(--text-sm);
    color: var(--text-muted);
    white-space: nowrap;
  }
  .chip:hover {
    text-decoration: none;
    color: var(--text);
  }
  .chip.current {
    background: var(--text);
    border-color: var(--text);
    color: var(--bg);
  }
}
</style>
