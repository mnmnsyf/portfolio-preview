import type { NewsItem } from './types'

/** Reverse-chronological. Keep the newest three or four meaningful; prune below that. */
export const news: NewsItem[] = [
  {
    date: 'Nov 2026',
    text: 'Contributed a progressive accumulation mode for stochastic Gaussian splat rendering to CesiumJS. It converges to near-sorted quality while the camera is still, and is now part of an open pull request toward CesiumJS main.',
    links: [{ label: 'Pull request', href: 'https://github.com/CesiumGS/cesium/pull/14047' }],
  },
  {
    date: 'Nov 2026',
    text: 'Led K-42 Interceptor, a game jam entry, and worked on everything from design and art to code and commentary. Build a rocket, fly it, and knock an asteroid off course the way NASA’s DART did.',
    links: [{ label: 'itch.io', href: 'https://fionashe.itch.io/k42defence' }],
  },
  {
    date: 'Oct 2026',
    text: 'Joined fAIshion.ai as an AI full-stack engineer, leading the pose-control overhaul of its fashion image pipeline.',
    links: [{ label: 'fAIshion.ai', href: 'https://faishion.ai/' }],
  },
  {
    date: 'Sep 2026',
    text: 'ArticulateArena: A Metric for Articulated Kinematics is on arXiv. Co-first author; contributions to joint-motion metric development and multi-model evaluation.',
    links: [
      { label: 'Paper', href: 'https://arxiv.org/abs/2609.33931' },
      { label: 'Project & demos', href: 'https://heyumeng.com/ArticulateArena-web/' },
    ],
  },
  {
    date: 'Aug 2026',
    text: 'Mandate Order — the game I worked on as a C++ software engineer — launched in Steam Early Access on August 12.',
    links: [{ label: 'Steam', href: 'https://store.steampowered.com/app/1733690' }],
  },
  {
    date: 'Jun 2026',
    text: 'Joined the Artificial Intelligence & Visual Computing Lab at UCLA as a research collaborator, advised by Prof. Chenfanfu Jiang, working on joint-motion metrics and evaluation for articulated 3D assets.',
    links: [{ label: 'AIVC Lab', href: 'https://www.math.ucla.edu/aivc/' }],
  },
  {
    date: 'May 2026',
    text: 'Finished the spring semester at USC: engine subsystems and a natural-language shader authoring tool in PrimeEngine, plus motion capture interpolation, inverse kinematics with skinning, and a mass-spring simulation.',
  },
  {
    date: 'Jan 2026',
    text: 'Started the M.S. in Computer Science at USC, on the graphics track.',
  },
  {
    date: 'Dec 2025',
    text: 'Completed over two years at Chengdu Digital Sky, from intern to full-time C++ software engineer, building production systems for Mandate Order, a commercial strategy game.',
    links: [{ label: 'Steam', href: 'https://store.steampowered.com/app/1733690' }],
  },
]
