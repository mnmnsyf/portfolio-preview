/**
 * The site is organized by the roles the author is applying for. Each module
 * states what the author can do in that role, lists the skills behind it, and
 * points at the evidence: Mandate Order systems shown in full (by their index
 * in that project's modules) and the projects of the matching project group.
 */
export interface SkillModule {
  id: 'engine' | 'gameplay' | 'graphics'
  title: string
  /** One sentence a recruiter can repeat back. */
  claim: string
  skills: string[]
  /** Mandate Order systems shown in full, as indices into its modules. */
  systems: number[]
  /** Further Mandate Order systems shown as one-line cards. */
  briefSystems?: number[]
  /** The project group whose projects are shown as evidence cards. */
  projectGroup: string
}

export const skillModules: SkillModule[] = [
  {
    id: 'engine',
    title: 'Engine Development',
    claim:
      'Large-scale real-time systems in C++: multithreaded simulation, spatial data structures, graph algorithms and engine tooling that hold up at thousands of units.',
    skills: [
      'C++',
      'Multithreading',
      'Unreal Mass (ECS)',
      'KD-tree',
      'Union-find',
      'Graph algorithms',
      'Performance Optimization',
      'Unreal Insights',
      'Code Generation',
      'Hot Reload',
    ],
    systems: [0, 1],
    briefSystems: [2, 3, 4],
    projectGroup: 'engine-development',
  },
  {
    id: 'gameplay',
    title: 'Gameplay Development',
    claim:
      'Gameplay systems in Unreal Engine 5: data-driven abilities, input and UI frameworks, and AI behavior, shipped in a commercial strategy game.',
    skills: [
      'Data-driven design',
      'Unreal Enhanced Input',
      'CommonUI',
      'Behavior trees',
      'Post-process materials',
      'Editor & Debug Tools',
    ],
    systems: [7, 5, 6],
    projectGroup: 'gameplay-development',
  },
  {
    id: 'graphics',
    title: 'Graphics & Simulation',
    claim:
      'Rendering and physics built from first principles: a software rasterizer, deep-learning denoising for path tracing, inverse kinematics with skinning, and soft-body simulation with live demos.',
    skills: [
      'DirectX 11 / HLSL',
      'OpenGL / OpenGL ES',
      'Post-process shaders',
      'Kinematics',
      'Physics Simulation',
      'Animation Systems',
      'PyTorch',
    ],
    systems: [],
    projectGroup: 'graphics-simulation',
  },
]
