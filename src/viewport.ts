import { reactive } from 'vue'

export type SceneId = 'voronoi' | 'soft' | 'splat'

/**
 * Live readouts from the hero viewport. The active scene writes them; the top
 * bar shows them while the viewport is on screen.
 */
export const telemetry = reactive({
  live: false,
  scene: 'voronoi' as SceneId,
  fps: 0,
  /** Short scene-specific readout, already in the reader's language. */
  detail: '',
})

/** Frames-per-second meter that reports about twice a second. */
export function fpsMeter() {
  let frames = 0
  let since = 0
  return (now: number) => {
    if (!since) since = now
    frames++
    if (now - since >= 500) {
      telemetry.fps = Math.round((frames * 1000) / (now - since))
      frames = 0
      since = now
    }
  }
}
