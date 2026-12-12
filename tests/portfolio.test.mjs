import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSSRApp } from 'vue'
import { renderToString } from '@vue/server-renderer'

const server = await createServer({
  base: process.env.VITE_BASE_PATH || '/',
  configFile: false,
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { middlewareMode: true },
  appType: 'custom',
})
after(() => server.close())
const { projectGroups } = await server.ssrLoadModule('/src/data/projects.ts')
const { experience } = await server.ssrLoadModule('/src/data/experience.ts')
const { articulateArena } = await server.ssrLoadModule('/src/data/publications.ts')
const { default: App } = await server.ssrLoadModule('/src/App.vue')
const { sections } = await server.ssrLoadModule('/src/data/site.ts')
const { resolveRoute, sectionHref, projectHref } = await server.ssrLoadModule('/src/navigation.ts')
const { skillModules } = await server.ssrLoadModule('/src/data/modules.ts')
async function renderPage(initialHash) {
  const app = createSSRApp(App, { initialHash })
  app.directive('reveal', { getSSRProps: () => ({}) })
  app.directive('blur-words', { getSSRProps: () => ({}) })
  return renderToString(app)
}
const pages = new Map(
  await Promise.all(
    sections.map(async (section) => [section.id, await renderPage(sectionHref(section.id))]),
  ),
)
const html = [...pages.values()].join('')
// Each role page shows its group's projects one at a time, so each has its own route.
const roleProjects = skillModules.flatMap((module) =>
  projectGroups
    .find((group) => group.id === module.projectGroup)
    .projects.map((project) => ({ section: module.id, project })),
)
const allProjects = [...new Map(roleProjects.map(({ project }) => [project.id, project])).values()]
const projectPages = new Map(
  await Promise.all(
    roleProjects.map(async ({ section, project }) => [
      `#/${section}/${project.id}`,
      await renderPage(`#/${section}/${project.id}`),
    ]),
  ),
)
const projectHtml = [...projectPages.values()].join('')
const projectPage = (id) => projectPages.get(projectHref(id))
const routeCache = new Map()
async function renderRoute(hash) {
  if (!routeCache.has(hash)) routeCache.set(hash, await renderPage(hash))
  return routeCache.get(hash)
}

test('every project has an accurately labelled usable resource', () => {
  for (const project of [...projectGroups.flatMap((group) => group.projects), articulateArena]) {
    assert.ok(project.links?.length, `${project.title} needs a resource link`)
    const source = html + projectHtml
    const start = source.indexOf(`<article id="${project.id}"`)
    assert.ok(start >= 0, `${project.title} must render`)
    const article = source.slice(start, source.indexOf('</article>', start))
    for (const link of project.links) {
      assert.ok(link.label.trim())
      assert.match(link.href, /^(https:\/\/|\/(?!\/))/)
      assert.ok(
        article.includes(link.href.replaceAll('&', '&amp;')),
        `${project.title} must display ${link.label}`,
      )
    }
  }
})

test('each experience includes an organization or project resource', () => {
  const rows = [...html.matchAll(/<nav class="link-row experience-links"[^>]*>(.*?)<\/nav>/g)]
  assert.equal(rows.length, experience.length)
  for (const [index, item] of experience.entries()) {
    assert.ok(item.links?.length, `${item.role} at ${item.org} needs a resource link`)
    for (const link of item.links)
      assert.ok(rows[index][1].includes(link.href.replaceAll('&', '&amp;')))
  }
})

test('all section and project links resolve to independently rendered destinations', async () => {
  for (const [section, pageHtml] of [...pages, ...projectPages]) {
    const ids = [...pageHtml.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
    assert.equal(new Set(ids).size, ids.length, `duplicate anchor in ${section}`)
    for (const [, target] of pageHtml.matchAll(/href="#([^"]+)"/g)) {
      if (target === 'main-content') {
        assert.ok(ids.includes(target))
        continue
      }
      const route = resolveRoute(`#${target}`)
      assert.ok(pages.has(route.section), `missing section for ${target}`)
      const destination = route.target ? await renderRoute(`#${target}`) : pages.get(route.section)
      if (route.target)
        assert.ok(destination.includes(`id="${route.target}"`), `missing target ${target}`)
      assert.ok(target === '/' || route.section !== 'top', `unrecognized route ${target}`)
    }
  }
})

test('portfolio renders a keyboard skip link and one main landmark', () => {
  for (const [section, pageHtml] of pages) {
    assert.match(pageHtml, /href="#main-content"/)
    assert.equal([...pageHtml.matchAll(/<main\b/g)].length, 1)
    assert.equal([...pageHtml.matchAll(/<h1\b/g)].length, 1)
    const activeLink = [...pageHtml.matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)]
    assert.equal(activeLink.length, 1)
    assert.ok(activeLink[0][0].includes(`href="${sectionHref(section)}"`))
  }
})

test('Mandate Order replaces static previews with screenshot carousels', () => {
  // The entry page, and Mandate Order on the Engine and Gameplay pages.
  assert.equal([...html.matchAll(/aria-roledescription="carousel"/g)].length, 3)
  assert.ok(html.includes('Next screenshot'))
  assert.ok(html.includes('Pause slideshow'))
  for (let index = 1; index <= 4; index++) {
    assert.ok(html.includes(`/mandate-order-steam-${index}.jpg`))
  }
})

test('carousel navigation wraps and pauses automatic changes for interaction and reduced motion', async () => {
  const { createCarouselState } = await server.ssrLoadModule('/src/components/carouselState.ts')
  const state = createCarouselState(4)
  state.previous()
  assert.equal(state.active.value, 3)
  state.next()
  assert.equal(state.active.value, 0)
  state.select(2)
  assert.equal(state.active.value, 2)
  state.advance({ visible: true, interacting: false, reducedMotion: true })
  assert.equal(state.active.value, 2)
  state.advance({ visible: true, interacting: true, reducedMotion: false })
  assert.equal(state.active.value, 2)
  state.advance({ visible: false, interacting: false, reducedMotion: false })
  assert.equal(state.active.value, 2)
  state.togglePause()
  state.advance({ visible: true, interacting: false, reducedMotion: false })
  assert.equal(state.active.value, 2)
  state.togglePause()
  state.advance({ visible: true, interacting: false, reducedMotion: false })
  assert.equal(state.active.value, 3)
})

test('Entry and role pages render as separate sections, with no separate Projects page', async () => {
  const entryHtml = pages.get('top')
  assert.ok(entryHtml.includes('class="hero-title">Fiona She</h1>'))
  assert.ok(
    entryHtml.includes('Graphics engineer building <em>rendering</em>, <em>simulation</em>'),
  )
  assert.ok(!entryHtml.includes('<article id="project-mo"'))
  assert.ok(!sections.some((section) => section.id === 'projects'))
  for (const role of ['engine', 'gameplay']) {
    const roleHtml = pages.get(role)
    assert.ok(roleHtml.includes('<article id="project-mo"'), `${role} opens on Mandate Order`)
    assert.ok(!roleHtml.includes('class="hero-title"'))
    assert.ok(!roleHtml.includes('id="experience"'))
  }
  assert.ok(pages.get('graphics').includes('<article id="cesium-stochastic-splats"'))
  // Mandate Order shows only the systems that make each role's case.
  assert.ok(pages.get('engine').includes('KD-tree connectivity for squad hulls'))
  assert.ok(!pages.get('engine').includes('Data-driven skill system'))
  assert.ok(pages.get('gameplay').includes('Data-driven skill system'))
  assert.ok(!pages.get('gameplay').includes('KD-tree connectivity for squad hulls'))
  for (const section of sections) {
    assert.equal([...pages.get(section.id).matchAll(/data-section="[^"]+"/g)].length, 1)
  }
})

test('navigation resolves section URLs and legacy project anchors', async () => {
  assert.deepEqual(resolveRoute('#/projects/project-mo'), {
    section: 'engine',
    target: 'project-mo',
  })
  assert.deepEqual(resolveRoute('#/projects/ik-skinning'), {
    section: 'graphics',
    target: 'ik-skinning',
  })
  assert.deepEqual(resolveRoute('#/projects'), { section: 'engine', target: null })
  assert.deepEqual(resolveRoute('#/projects/animation-simulation'), {
    section: 'graphics',
    target: null,
  })
  assert.deepEqual(resolveRoute('#/gameplay/project-mo'), {
    section: 'gameplay',
    target: 'project-mo',
  })
  assert.deepEqual(resolveRoute('#/graphics/project-mo'), { section: 'graphics', target: null })
  assert.deepEqual(resolveRoute('#project-mo'), { section: 'engine', target: 'project-mo' })
  assert.deepEqual(resolveRoute('#articulatearena'), {
    section: 'research',
    target: 'articulatearena',
  })
  assert.deepEqual(resolveRoute('#/experience'), { section: 'about', target: 'experience' })
  assert.deepEqual(resolveRoute('#news'), { section: 'about', target: 'news' })
  assert.deepEqual(resolveRoute('#/skills'), { section: 'engine', target: null })
  assert.deepEqual(resolveRoute('#/about/awards'), { section: 'about', target: 'awards' })
  assert.deepEqual(resolveRoute('#/'), { section: 'top', target: null })
  assert.deepEqual(resolveRoute('#/research/project-mo'), { section: 'research', target: null })
  assert.deepEqual(resolveRoute('#%malformed'), { section: 'top', target: null })
  const legacy = await renderPage('#project-mo')
  assert.ok(legacy.includes('data-section="engine"'))
  assert.ok(legacy.includes('<article id="project-mo"'))
})

test('asset URLs respect preview subdirectories without changing external or section links', async () => {
  const { assetUrl } = await server.ssrLoadModule('/src/assetUrl.ts')
  assert.equal(assetUrl('/portrait.jpg', '/portfolio-preview/'), '/portfolio-preview/portrait.jpg')
  assert.equal(assetUrl('/portrait.jpg', '/'), '/portrait.jpg')
  assert.equal(
    assetUrl('https://example.com/demo.mp4', '/portfolio-preview/'),
    'https://example.com/demo.mp4',
  )
  assert.equal(assetUrl('#/projects/project-mo', '/portfolio-preview/'), '#/projects/project-mo')
  assert.equal(assetUrl(undefined, '/portfolio-preview/'), undefined)
  for (const pageHtml of pages.values()) {
    for (const [, path] of pageHtml.matchAll(/(?:src|poster|href)="(\/[^\/"]+)"/g)) {
      assert.ok(path.startsWith(server.config.base), `asset outside build base: ${path}`)
    }
  }
})

test('website uses Fiona without Chinese profile text and states the 2027 internship search', () => {
  const entry = pages.get('top')
  assert.ok(entry.includes('Fiona She'))
  for (const pageHtml of pages.values()) {
    // The language switch is the one Chinese label on the English site.
    const text = pageHtml
      .replace(/<button[^>]*class="lang-switch"[^>]*>.*?<\/button>/s, '')
      .replace(/<[^>]*>/g, '')
    assert.ok(!text.includes('Yongfei'))
    assert.ok(!/[\u3400-\u9fff]/u.test(text))
  }
  assert.ok(entry.includes('Seeking 2027 internships in graphics'))
  assert.ok(entry.includes('Dec 2027'))
  assert.ok(entry.includes('CSCI 566'))
  assert.ok(entry.includes('neural denoising'))
  assert.ok(entry.includes('PyTorch'))
})

test('interactive layer: live demos, hero field and on-demand command palette', () => {
  for (const id of ['jello-simulation', 'ik-skinning']) {
    const projectsHtml = projectPage(id)
    const start = projectsHtml.indexOf(`<article id="${id}"`)
    const article = projectsHtml.slice(start, projectsHtml.indexOf('</article>', start))
    assert.match(article, /<canvas[^>]*role="img"/, `${id} needs its live demo`)
    assert.ok(article.includes('not the original C++ code'), `${id} demo must be labelled`)
  }
  const entry = pages.get('top')
  assert.ok(entry.includes('class="voronoi-field'))
  assert.ok(entry.includes('years of production C++'))
  for (const pageHtml of pages.values()) {
    assert.match(pageHtml, /class="lang-switch"[^>]*aria-checked="false"/)
    assert.ok(pageHtml.includes('aria-label="Open command palette"'))
    assert.ok(!pageHtml.includes('role="dialog"'), 'palette renders only when opened')
  }
})

test('project notes toggle sits beside resources and highlights come from authored text', async () => {
  const { metricFigure, splitLead, projectHighlights } =
    await server.ssrLoadModule('/src/projectText.ts')
  assert.equal(metricFigure('Connected-component computation cut to ~25% of original time'), '~25%')
  assert.equal(metricFigure('ArticulateArena-20K: 19,977 articulated objects'), '19,977')
  assert.equal(metricFigure('Released on Steam Early Access, 12 Aug 2026'), null)
  assert.deepEqual(splitLead('First sentence is here. Second one follows.'), {
    lead: 'First sentence is here.',
    rest: 'Second one follows.',
  })
  for (const { section, project } of roleProjects) {
    const projectsHtml = projectPages.get(`#/${section}/${project.id}`)
    const start = projectsHtml.indexOf(`<article id="${project.id}"`)
    const article = projectsHtml.slice(start, projectsHtml.indexOf('</article>', start))
    const actions = article.slice(
      article.indexOf('class="p-actions"'),
      article.indexOf('</header>'),
    )
    if (project.body?.length || project.modules?.length) {
      assert.ok(actions.includes('project-links'), `${project.title} resources`)
      assert.ok(actions.includes(`aria-controls="${project.id}-notes"`), `${project.title} toggle`)
      assert.ok(actions.includes('aria-expanded="true"'), `${project.title} notes start expanded`)
      const notes = article.slice(article.indexOf(`id="${project.id}-notes"`))
      assert.ok(!/^[^>]*\binert\b/.test(notes), `${project.title} notes are not inert`)
      for (const highlight of projectHighlights(project))
        assert.ok(article.includes(`id="${highlight.target}"`), `${highlight.target} target`)
    }
  }
})

test('role pages scroll through every project, with the index following along', async () => {
  const countArticles = (page) => [...page.matchAll(/<article id="/g)].length
  for (const module of skillModules) {
    const group = projectGroups.find((g) => g.id === module.projectGroup)
    assert.equal(
      countArticles(pages.get(module.id)),
      group.projects.length,
      `${module.id} lists all`,
    )
  }
  for (const { section, project } of roleProjects) {
    const href = `#/${section}/${project.id}`
    const page = projectPages.get(href)
    assert.ok(page.includes(`<article id="${project.id}"`))
    const currentLinks = [...page.matchAll(/<a\b[^>]*\brail-link\b[^>]*aria-current="true"/g)]
    assert.equal(currentLinks.length, 1, `${href} highlights one index entry`)
    assert.ok(currentLinks[0][0].includes(`href="${href}"`))
    assert.ok(!page.includes('Next project'), `${href} has no next-project pager`)
    assert.ok(!page.includes('Previous project'), `${href} has no previous-project pager`)
  }
  assert.ok(!html.includes('href="#/projects'), 'no links to the retired Projects page')
})

test('no page links a resume, since it differs by role', async () => {
  for (const [section, pageHtml] of pages) {
    assert.ok(!/Fiona_She_Resume|Résumé/.test(pageHtml), `${section} has no resume link`)
  }
})

test('the top bar keeps an Entry link home', async () => {
  for (const [section, pageHtml] of pages) {
    const nav = pageHtml.slice(
      pageHtml.indexOf('class="section-nav"'),
      pageHtml.indexOf('</nav>', pageHtml.indexOf('class="section-nav"')),
    )
    assert.ok(nav.includes('href="#/"') && nav.includes('Entry'), `${section} nav has Entry`)
  }
})

test('Chinese version translates the site and presents Fiona as a game developer', async () => {
  const { locale } = await server.ssrLoadModule('/src/i18n.ts')
  locale.value = 'zh'
  try {
    const zhPages = new Map()
    for (const section of sections)
      zhPages.set(section.id, await renderPage(sectionHref(section.id)))
    const zhProjects = new Map()
    for (const { section, project } of roleProjects)
      zhProjects.set(`${section}/${project.id}`, await renderPage(`#/${section}/${project.id}`))
    const entry = zhPages.get('top')
    assert.ok(
      entry.includes(
        '图形与游戏开发：<em>渲染</em>、<em>物理仿真</em>、高性能 <em>C++ 引擎系统</em>。',
      ),
    )
    assert.ok(entry.includes('佘泳霏'))
    assert.ok(entry.includes('游戏开发'))
    assert.match(entry, /class="lang-switch"[^>]*aria-checked="true"/)
    // The big contact block is gone from the shared footer.
    assert.ok(!entry.includes('游戏开发、软件工程、图形学'))
    assert.ok(!entry.includes('欢迎来聊'))
    const all = [...zhPages.values(), ...zhProjects.values()].join('')
    const text = all.replace(/<[^>]*>/g, '')
    for (const phrase of ['软件工程师', 'Software engineer', 'Software Engineer', 'Yongfei'])
      assert.ok(!text.includes(phrase), `Chinese site must not say ${phrase}`)
    // Translation never touches links: every project and experience resource still renders.
    for (const project of [...allProjects, articulateArena])
      for (const link of project.links)
        assert.ok(all.includes(link.href.replaceAll('&', '&amp;')), `${project.id} link`)
    for (const item of experience)
      for (const link of item.links) assert.ok(all.includes(link.href.replaceAll('&', '&amp;')))
  } finally {
    locale.value = 'en'
  }
})

test('every English sentence has a Chinese translation and no translation is stale', async () => {
  const { hasTranslation } = await server.ssrLoadModule('/src/i18n.ts')
  const { zh } = await server.ssrLoadModule('/src/data/zh.ts')
  const modules = [
    'news',
    'modules',
    'awards',
    'education',
    'highlights',
    'mandateOrderScreenshots',
  ]
  const content = [projectGroups, experience, articulateArena, sections]
  for (const name of modules) content.push(await server.ssrLoadModule(`/src/data/${name}.ts`))
  const { site } = await server.ssrLoadModule('/src/data/site.ts')
  content.push(site.bio, site.lastUpdated, site.roleLine)
  // Proper names, paper titles and product names stay in English on purpose.
  const keepEnglish = new Set([
    'ArticulateArena: A Metric for Articulated Kinematics',
    'Unreal Engine 5',
    'DLSS Ray Reconstruction',
    'DirectX 11 / HLSL',
    'Jumping Party',
    'Tavern & Adventure',
    'Tavern and Adventure',
    'Little Adventurer',
    'Little Adventure',
    'ECS (Unreal Mass)',
    'Unreal Mass (ECS)',
    'Mandate Order',
    'O(n log n)',
    'Sight Tour',
    'OpenGL ES',
    'DirectX 11',
    'Unreal Engine',
    'Visual Studio',
    'Unreal Insights',
    'Khronos XML',
    'Unreal Enhanced Input',
    'C# / .NET',
    'OpenGL / OpenGL ES',
  ])
  const rawKeys = new Set(['id', 'href', 'src', 'poster', 'image', 'kind', 'icon', 'target'])
  const missing = []
  const visit = (value, key) => {
    if (typeof value === 'string') {
      if (rawKeys.has(key) || keepEnglish.has(value)) return
      if (
        /[a-z]{2,}/.test(value) &&
        value.trim().split(/\s+/).length >= 2 &&
        !hasTranslation(value)
      )
        missing.push(value)
    } else if (Array.isArray(value)) value.forEach((item) => visit(item, key))
    else if (value && typeof value === 'object')
      for (const [k, v] of Object.entries(value)) visit(v, k)
  }
  content.forEach((value) => visit(value, ''))
  assert.deepEqual([...new Set(missing)], [], 'untranslated English text')

  const { readdirSync, readFileSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const root = fileURLToPath(new URL('../src', import.meta.url))
  const files = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (/\.(ts|vue)$/.test(name) && !path.endsWith('zh.ts')) files.push(path)
    }
  }
  walk(root)
  const normalize = (text) => text.replace(/\s+/g, ' ')
  const source = normalize(files.map((path) => readFileSync(path, 'utf8')).join('\n'))
    .replaceAll('\\u2013', '–')
    .replaceAll('\\u2019', '’')
    .replaceAll('\\u00b2', '²')
    .replaceAll('\\u00b3', '³')
    .replaceAll("\\'", "'")
  const stale = Object.keys(zh).filter((en) => !source.includes(normalize(en).trim()))
  assert.deepEqual(stale, [], 'translations whose English no longer exists')
})
