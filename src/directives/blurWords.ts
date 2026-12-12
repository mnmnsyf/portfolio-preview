import type { Directive } from 'vue'

/**
 * Brings a line of text in word by word: each word starts blurred, a little
 * low and transparent, then settles, with a short stagger along the line.
 *
 * The words are wrapped here, after mount, so the server render and a page
 * without scripts show the plain text. Only static copy should use this: the
 * wrapped words are no longer the text nodes Vue rendered.
 */
export const blurWords: Directive<HTMLElement, number | undefined> = {
  mounted(el, binding) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const start = binding.value ?? 0
    const nodes: Text[] = []
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)

    let index = 0
    for (const node of nodes) {
      const parts = (node.textContent ?? '').split(/(\s+)/)
      if (!parts.some((part) => part.trim())) continue
      const fragment = document.createDocumentFragment()
      for (const part of parts) {
        if (!part) continue
        if (!part.trim()) {
          fragment.append(part)
          continue
        }
        const word = document.createElement('span')
        word.className = 'blur-word'
        word.style.animationDelay = `${start + index * 45}ms`
        word.textContent = part
        fragment.append(word)
        index += 1
      }
      node.replaceWith(fragment)
    }
  },
}
