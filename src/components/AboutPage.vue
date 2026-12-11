<template>
  <div class="about-page">
    <dl class="about-facts">
      <div v-for="fact in facts" :key="fact.label">
        <dt>{{ t(fact.label) }}</dt>
        <dd>{{ t(fact.text) }}</dd>
      </div>
    </dl>
    <section v-for="part in parts" :id="part.id" :key="part.id" class="about-part">
      <h2 class="about-label">{{ t(part.title) }}</h2>
      <component :is="part.component" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { aboutParts } from '@/navigation'
import AwardList from './AwardList.vue'
import EducationList from './EducationList.vue'
import ExperienceList from './ExperienceList.vue'
import NewsList from './NewsList.vue'

const components = {
  experience: ExperienceList,
  education: EducationList,
  awards: AwardList,
  news: NewsList,
}
/** At-a-glance facts, also shown under the name on the home page. */
const facts = [
  { label: 'Now', text: 'fAIshion.ai · UCLA AIVC Lab' },
  { label: 'Study', text: 'M.S. CS · USC, Dec 2027' },
  { label: 'Algorithms', text: 'ICPC silver medalist' },
  { label: 'Open to', text: '2027 internships · graphics & engine' },
]
const parts = aboutParts.map((part) => ({ ...part, component: components[part.id] }))
</script>

<style scoped>
.about-facts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
  margin-bottom: 96px;
  padding-top: 24px;
  border-top: 1px solid var(--text);
}
.about-facts dt {
  font-size: var(--text-sm);
  color: var(--text-faint);
}
.about-facts dd {
  margin-top: 6px;
  font-size: var(--text-body);
  font-weight: 500;
}
@media (max-width: 760px) {
  .about-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.about-part {
  scroll-margin-top: calc(var(--header-h) + 24px);
}
.about-part + .about-part {
  margin-top: 96px;
}
.about-label {
  font-family: var(--font-display);
  font-weight: 600;
  font-size: var(--text-heading);
  line-height: 1.1;
  margin-bottom: 24px;
}
</style>
