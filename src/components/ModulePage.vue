<template>
  <div class="module-page">
    <p v-reveal class="claim">{{ t(module.claim) }}</p>

    <section class="block" :aria-labelledby="`${module.id}-skills`">
      <h2 :id="`${module.id}-skills`" class="block-label">{{ t('Skills') }}</h2>
      <p class="skill-line">
        <template v-for="(skill, i) in module.skills" :key="skill"
          ><span class="skill"
            >{{ t(skill)
            }}<span v-if="i < module.skills.length - 1" class="sep" aria-hidden="true">
              ·
            </span></span
          >
        </template>
      </p>
    </section>

    <section class="block" :aria-labelledby="`${module.id}-projects`">
      <h2 :id="`${module.id}-projects`" class="block-label">{{ t('Projects') }}</h2>
      <ProjectGroups :group="group" :section="module.id" :target="target" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { SkillModule } from '@/data/modules'
import { projectGroups } from '@/data/projects'
import { t } from '@/i18n'
import ProjectGroups from './ProjectGroups.vue'

const props = defineProps<{ module: SkillModule; target?: string | null }>()

const group = computed(() => projectGroups.find((g) => g.id === props.module.projectGroup)!)
</script>

<style scoped>
.claim {
  max-width: 40ch;
  font-family: var(--font-display);
  font-weight: 500;
  font-size: var(--text-heading);
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: var(--text);
}
.block {
  margin-top: 56px;
}
.block-label {
  font-size: var(--text-heading);
  margin-bottom: 16px;
  scroll-margin-top: calc(var(--header-h) + 24px);
}
.skill-line {
  max-width: var(--measure);
  font-size: var(--text-body);
  line-height: 1.8;
  color: var(--text-muted);
}
.skill {
  /* Inline blocks give the line a break point between skills. */
  display: inline-block;
  white-space: nowrap;
}
.sep {
  margin: 0 0.4em 0 0.3em;
  color: var(--accent);
}
@media (max-width: 860px) {
  .block {
    margin-top: 44px;
  }
}
</style>
