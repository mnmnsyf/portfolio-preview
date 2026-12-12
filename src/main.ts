import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import { reveal } from './directives/reveal'
import { blurWords } from './directives/blurWords'
import { initLocale } from './i18n'

// After a redeploy, a cached page can request chunks that no longer exist.
// Reload to pick up the current build, at most once per 30 seconds.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('chunk-reload') ?? 0)
    if (Date.now() - last < 30_000) return
    sessionStorage.setItem('chunk-reload', String(Date.now()))
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

/** 1% of the layout width without the scrollbar, for full-bleed sections. */
function measureViewport() {
  document.documentElement.style.setProperty(
    '--vw',
    `${document.documentElement.clientWidth / 100}px`,
  )
}
measureViewport()
window.addEventListener('resize', measureViewport)

initLocale()
createApp(App).directive('reveal', reveal).directive('blur-words', blurWords).mount('#app')
