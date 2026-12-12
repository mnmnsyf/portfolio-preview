export type IconName = 'mail' | 'github' | 'cv' | 'linkedin' | 'scholar'

export interface NavLink {
  label: string
  href: string
  icon: IconName
}

/** Public identity and recruiting information. */
export const site = {
  name: 'Fiona She',
  roleLine: 'Graphics Engineer · Rendering, Simulation & C++ Engine Systems',
  photo: { src: '/portrait.jpg', alt: 'Fiona She' },

  /**
   * Rendered with v-html so institution and advisor names can carry links, the
   * way an academic homepage bio does. These are authored here as constants —
   * no external or user input reaches this field.
   */
  bio: [
    `I'm a graphics engineer working on rendering, simulation and the real-time C++ systems
     underneath, from Gaussian splatting in CesiumJS and neural denoising in UE5 to a shipped
     real-time strategy game.`,
    `At
     <a href="https://www.digisky.com/" target="_blank" rel="noopener">Chengdu Digital Sky</a>
     (intern to full-time, two-plus years) I owned eight production systems for
     <a href="https://www.digisky.com/product/mo" target="_blank" rel="noopener">Mandate Order</a>,
     now on Steam Early Access: pathfinding for 2,000+ agents, spatial indexing, a data-driven skill
     system, and the input and UI frameworks.`,
    `<strong>Seeking 2027 internships in graphics, rendering and simulation, and game engine
     programming.</strong> M.S. in Computer Science at
     <a href="https://www.usc.edu/" target="_blank" rel="noopener">USC</a>, Dec 2027 (current course:
     CSCI 566 Deep Learning). AI full-stack engineer at
     <a href="https://faishion.ai/" target="_blank" rel="noopener">fAIshion.ai</a>. ICPC medalist; research collaborator at UCLA's
     <a href="https://www.math.ucla.edu/aivc/" target="_blank" rel="noopener">AIVC Lab</a> and co-first author of
     <a href="#/research/articulatearena">ArticulateArena</a>. Recently: an
     <a href="#/engine/angle-graphics-sdk">ANGLE-based .NET graphics SDK</a> and
     <a href="#/graphics/path-tracing-denoising">Ray Repair</a>, neural denoising for path tracing in UE5 and PyTorch.`,
  ],

  lastUpdated: 'November 2026',
}

export const navLinks: NavLink[] = [
  { label: 'Email', href: 'mailto:sheyfff@gmail.com', icon: 'mail' },
  { label: 'GitHub', href: 'https://github.com/mnmnsyf', icon: 'github' },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/yongfei-she/',
    icon: 'linkedin',
  },
]

/** Direct routes to the strongest public evidence. */
export const featuredWork = [
  {
    label: 'Research · Co-first author',
    title: 'ArticulateArena',
    href: '#/research/articulatearena',
    image: '/articulatearena-category.png',
    alt: 'Five joint types covered by ArticulateArena',
  },
  {
    label: 'C++ / C# · SDK & Tools',
    title: 'ANGLE Graphics SDK',
    href: '#/engine/angle-graphics-sdk',
    image: '/angle-sdk-architecture.svg',
    alt: 'ANGLE graphics SDK architecture',
  },
  {
    label: 'WebGL 2 / GLSL · Open source',
    title: 'CesiumJS Gaussian Splats',
    href: '#/graphics/cesium-stochastic-splats',
    image: '/cesium-splats-zoom.jpg',
    alt: 'Stochastic, TAA, progressive and sorted Gaussian splat renders side by side',
  },
]

/** Independent sections in navigation order. `nav` is the short top-bar label. */
export const sections = [
  { id: 'top', label: 'Entry', nav: 'Entry' },
  { id: 'engine', label: 'Engine Development', nav: 'Engine' },
  { id: 'gameplay', label: 'Gameplay Development', nav: 'Gameplay' },
  { id: 'graphics', label: 'Graphics & Simulation', nav: 'Graphics' },
  { id: 'research', label: 'Research', nav: 'Research' },
  { id: 'about', label: 'About', nav: 'About' },
] as const
