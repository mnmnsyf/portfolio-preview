import type { Project, ProjectGroup } from './types'

const engineRendering: Project[] = [
  {
    id: 'angle-graphics-sdk',
    title: 'ANGLE Graphics SDK & Developer Tools',
    tech: ['C++', 'C#', '.NET', 'EGL', 'OpenGL ES', 'ANGLE'],
    summary:
      'A .NET graphics SDK built on ANGLE, connecting a native C++ EGL bridge to managed OpenGL ES APIs and developer tools.',
    metrics: [
      'GLES 3.0 bindings generated from Khronos XML, with idempotency tests',
      'Deterministic rendering comparisons across native C++ and managed C# demos',
    ],
    body: [
      'Built a native EGL bridge and dynamically loaded GLES entry points for offscreen rendering with pixel readback and window-surface presentation. The managed SDK exposes context-bound GPU resources with explicit disposal and thread-access checks.',
      'Generated GLES 3.0 bindings from Khronos XML, preserving existing signatures and testing generator idempotency. Native C++ and managed C# demos produce images for deterministic rendering comparisons.',
      'Added a WinForms demo host with renderer/plugin hot reload, shader recompilation with last-working-shader fallback, and rendering benchmarks to make iteration and validation easier.',
    ],
    links: [
      { label: 'Source code & documentation', href: 'https://github.com/mnmnsyf/angle-dotnet' },
    ],
    note: 'Built on the upstream ANGLE project; my work is the native bridge, managed SDK, validation, and developer tooling. Windows / .NET 9.',
    mediaColumns: 1,
    media: [
      {
        kind: 'image',
        src: '/angle-sdk-architecture.svg',
        alt: 'Managed C# SDK connected through a native C++ EGL bridge to ANGLE and the GPU',
        caption: 'SDK architecture: managed resources and API bindings over a native EGL bridge.',
      },
    ],
  },
  {
    id: 'path-tracing-denoising',
    links: [{ label: 'Pipeline overview', href: '/denoising-workflow.svg' }],
    title: 'Ray Repair: Neural Denoising for Path-Traced Rendering',
    role: 'USC CSCI 566 · Team project',
    period: 'Fall 2026',
    tech: ['C++', 'Unreal Engine 5', 'Deep Learning', 'PyTorch', 'SVGF', 'DLSS Ray Reconstruction'],
    summary:
      'Neural denoisers for low-sample path tracing, trained in PyTorch and compared live against SVGF inside Unreal Engine 5.',
    metrics: [
      '+2.25 dB PSNR over SVGF on held-out Imidera frames (18.05 vs. 15.80 dB)',
      'Mean UE5 frame time cut from 107.3 to 48.4 ms at 1080p by running nb-Direct at 640 × 360',
    ],
    body: [
      'Built RT_Demo, a UE5 plugin that switches denoisers live, replays a fixed camera path and compares each output with a high-sample reference. It also captures the UE5 renders used for fine-tuning.',
      'Implemented an SVGF denoising baseline and integrated NVIDIA DLSS Ray Reconstruction into a comparative benchmarking pipeline.',
      'The team trained neural denoisers on NoiseBase and fine-tuned them on UE5 renders. On held-out Imidera frames our nb-Direct model beat SVGF by 2.25 dB PSNR, and in the 1080p Room benchmark, running it at 640 × 360 brought mean frame time from 107.3 to 48.4 ms, rendering included, compared with full-resolution inference.',
    ],
    note: 'Team project for USC CSCI 566, Fall 2026. I built the RT_Demo plugin and the SVGF baseline; the model results are the team’s.',
    mediaColumns: 1,
    media: [
      {
        kind: 'image',
        src: '/denoising-workflow.svg',
        alt: 'UE5 rendering data feeding baseline comparison and neural denoiser training, evaluated for quality and temporal stability',
        caption: 'Project workflow: UE5 renders feed the baseline comparison and neural denoiser training.',
      },
    ],
  },
  {
    id: 'cesium-stochastic-splats',
    title: 'Progressive Accumulation for Stochastic Gaussian Splats in CesiumJS',
    role: 'Open-source contribution',
    period: 'Nov 2026',
    tech: ['JavaScript', 'WebGL 2', 'GLSL', 'Gaussian Splatting', 'Temporal Accumulation'],
    summary:
      'An opt-in rendering mode for CesiumJS that lets unsorted, stochastic Gaussian splats converge to the quality of sorted rendering whenever the camera stops moving.',
    metrics: [
      'Error against a sorted reference: 11.5 RMSE with the existing TAA, 2.4 after 512 frames',
      '39 dB PSNR and 0.97 SSIM at 256 frames on a 287K-splat tileset',
    ],
    body: [
      'Stochastic transparency draws Gaussian splats without sorting them, but the image is noisy, and an earlier attempt in CesiumJS was closed for that reason. The existing TAA blends history with a fixed weight and clamps it to the neighborhood, so its error stopped falling at about 11.5 RMSE against a sorted reference.',
      'I added a progressive mode to the TAA stage. While the camera is still, each new frame goes into a 1/N running average without clamping, and any camera movement resets it to normal TAA. I also moved the history buffer to 32-bit float: with half-float history, the 1/N increments were rounded away after about 128 frames and the image drifted brighter.',
      'On the tower tileset (287K splats, 1080p) the error kept falling to 2.4 RMSE at 512 frames and matched an offline float64 average of the same frames, which confirms the accumulation is correct. The change was merged into the stochastic splat feature branch and is part of the pull request toward CesiumJS main.',
    ],
    links: [
      { label: 'My pull request', href: 'https://github.com/CesiumGS/cesium/pull/14041' },
      {
        label: 'Pull request to CesiumJS main',
        href: 'https://github.com/CesiumGS/cesium/pull/14047',
      },
    ],
    note: 'Built with an engineer on the Cesium team, on top of his stochastic splat branch. My part is the progressive mode, the float history and the quality measurements.',
    mediaColumns: 1,
    media: [
      {
        kind: 'image',
        src: '/cesium-splats-zoom.jpg',
        alt: 'Close-up of a fence rendered with one stochastic frame, TAA, progressive accumulation and sorted splats',
        caption:
          'One stochastic frame, TAA and progressive after 256 frames, and the sorted reference.',
      },
      {
        kind: 'image',
        src: '/cesium-splats-comparison.jpg',
        alt: 'Grid comparing TAA and progressive accumulation at 16, 64 and 256 frames against a sorted reference',
        caption: 'TAA levels off while progressive keeps converging (early 400×300 test).',
      },
    ],
  },
  {
    id: 'engine-subsystems',
    title: 'AI-Assisted Developer Tool & Multithreaded ECS Real-Time Engine',
    period: 'Jan \u2013 May 2026',
    tech: ['C++', 'Multithreading', 'ECS', 'DirectX 11 / HLSL', 'Python', 'Lua'],
    summary:
      'A real-time engine extended with multithreaded ECS simulation, skeletal animation and GPU culling, plus an AI-assisted shader authoring tool that hot-swaps HLSL into the running engine with a safe fallback. Built on the course-provided PrimeEngine framework.',
    metrics: [
      'Shader changes applied live, with no engine restart',
      'Failed compiles fall back to the last working shader',
    ],
    body: [
      'An external authoring tool connects to a live engine session. Manual controls, presets and natural-language prompts generate editable parameters or HLSL snippets inside fixed templates, which keeps AI output constrained and reviewable.',
      'Applying a change hot-reloads the shader without restarting the engine. A failed compile keeps the last working shader and reports the error, so a bad edit never takes down the running session.',
      'On the engine side I added multithreaded ECS physics with independent update cycles, layered skeletal animation, and GPU instance culling through the Rendering Hardware Interface.',
    ],
    links: [
      { label: 'Live shader demo', href: 'https://mnmnsyf.github.io/engine-shader-live.mp4' },
      { label: 'Course repository', href: 'https://github.com/mnmnsyf/csci522-peworkspace' },
    ],
    note: 'PrimeEngine is the course framework; the subsystems and tooling described here are my own work.',
    mediaColumns: 1,
    media: [
      {
        kind: 'video',
        src: '/engine-shader-live.mp4',
        poster: '/engine-shader-live-poster.jpg',
        alt: 'The boss aura changing from orange fireballs to cyan orbs after applying a generated effect',
        caption:
          'Before, prompt, after: the boss aura goes from orange fireballs to cyan orbs on Apply, with the engine still running. Tool on the right, live session on the left.',
      },
      {
        kind: 'image',
        src: '/engine-authoring-tool.jpg',
        alt: 'Shader authoring tool interface',
        caption: 'The authoring tool: presets, manual parameters, and natural-language input',
      },
    ],
  },
  {
    id: 'software-rasterizer',
    title: 'C++ Software Rasterizer',
    period: 'Nov – Dec 2025',
    tech: ['C++'],
    summary:
      'A CPU software rasterizer written in C++, with a programmable shader pipeline and textured OBJ rendering.',
    metrics: ['5M+ fragments/sec', 'Renders meshes of 10,000+ vertices'],
    mediaColumns: 1,
    body: [
      'Implemented rasterization, Z-buffering and a programmable shader pipeline from first principles, with no external graphics API.',
      'Added perspective-correct interpolation and Blinn–Phong lighting; compared flat, Gouraud and Phong shading on the same geometry.',
    ],
    links: [{ label: 'Source code', href: 'https://github.com/mnmnsyf/SoftRendererDemo' }],
    media: [
      {
        kind: 'image',
        src: '/raster-shading.jpg',
        alt: 'Flat, Gouraud and Phong shading compared',
        caption: 'Flat, Gouraud and Phong shading, same geometry and light',
      },
      {
        kind: 'image',
        src: '/raster-obj.jpg',
        alt: 'Textured character mesh rendered by the software rasterizer',
        caption: 'Textured OBJ mesh, rasterized and shaded on the CPU',
      },
    ],
  },
]

const animationSimulation: Project[] = [
  {
    id: 'mocap-interpolation',
    title: 'Motion Capture Interpolation & Analysis',
    period: 'Spring 2026',
    tech: ['C++', 'OpenGL'],
    summary:
      'ASF/AMC motion reconstruction across four interpolation schemes, with tooling built to see and measure the difference between them.',
    metrics: [
      'Bezier quaternion interpolation costs 21x linear Euler — 1108 ms against 52 ms, averaged over 1000 runs',
    ],
    body: [
      'Reconstructed motion capture frames using linear Euler, Bezier Euler, SLERP quaternion, and Bezier SLERP quaternion interpolation.',
      'Built the analysis and visualization tooling alongside it: overlapping playback against the input motion, ghosting trails, motion paths, gimbal lock detection, and benchmarks comparing each scheme on visual quality against runtime cost.',
      'The comparison quantified what the theory predicts. On root rotation the input peaks near -105 degrees; SLERP tracks it to -117 while linear Euler overshoots past -135, and the cost table shows what that accuracy is worth in milliseconds.',
    ],
    mediaColumns: 2,
    links: [{ label: 'Source code', href: 'https://github.com/mnmnsyf/csci520-mocap' }],
    media: [
      {
        kind: 'image',
        src: '/mocap-euler-vs-slerp.png',
        alt: 'Input, linear Euler and SLERP quaternion angle curves compared',
        caption: 'Root Z rotation: linear Euler overshoots where SLERP tracks the input',
      },
      {
        kind: 'image',
        src: '/mocap-benchmark.png',
        alt: 'Computation time per interpolation scheme',
        caption: 'Average time per run over 1000 repeats',
      },
      {
        kind: 'video',
        src: '/mocap-slerp-comparison.mp4',
        poster: '/mocap-slerp-poster.jpg',
        alt: 'Input motion played back against SLERP quaternion reconstruction',
        caption: 'Input motion overlaid with the SLERP quaternion reconstruction',
      },
    ],
  },
  {
    id: 'ik-skinning',
    title: 'Inverse Kinematics with Skinning',
    period: 'Spring 2026',
    tech: ['C++', 'OpenGL', 'ADOL-C', 'Eigen'],
    summary:
      'An interactive IK system where dragging a handle solves for joint angles and the mesh deforms in real time — with the Jacobian obtained by automatically differentiating the forward kinematics.',
    body: [
      'Forward kinematics composes global joint transforms from local Euler angles under Maya conventions (M = T · JO · R) with configurable rotation orders; linear blend skinning drives the mesh from the resulting transforms.',
      'IK solves (JᵀJ + αI)Δθ = JᵀΔb with Tikhonov regularisation, using ADOL-C to differentiate the forward kinematics into the Jacobian and Eigen’s LDLT to solve it. A pseudoinverse solver built on SVD is available at runtime as an alternative, since it degrades more gracefully on rank-deficient configurations.',
      'Dual quaternion skinning can be toggled against LBS, which removes the candy-wrapper volume loss that shows up at the armadillo’s shoulders under large joint rotations.',
      'Handles can also be placed at mesh vertices rather than joints. There the ADOL-C tape records the entire pipeline — forward kinematics, skinning transforms, blend — so the Jacobian maps joint angles directly to vertex positions.',
      'Large drags are subdivided into up to three intermediate solves with the per-joint angle change clamped, which converges more reliably than one long step. A scripted stair climb drives four handles at once, with parabolic foot arcs and the root translating to track the body.',
    ],
    mediaColumns: 1,
    links: [{ label: 'Source code', href: 'https://github.com/mnmnsyf/csci520-ik' }],
    media: [
      {
        kind: 'image',
        src: '/ik-lbs-vs-dqs.jpg',
        alt: 'Linear blend skinning compared with dual quaternion skinning',
        caption: 'Linear blend skinning, left; dual quaternion skinning, right',
      },
      {
        kind: 'video',
        src: '/ik-demo.mp4',
        poster: '/ik-demo-poster.jpg',
        alt: 'IK and skinning demo across armadillo, dragon and hand models',
        caption: 'Automated pass over three rigs: IK solvers, skinning modes, vertex handles',
      },
    ],
  },
  {
    id: 'jello-simulation',
    title: 'Mass-Spring Deformable Simulation',
    period: 'Spring 2026',
    tech: ['C++', 'OpenGL'],
    links: [{ label: 'Source code', href: 'https://github.com/mnmnsyf/csci520-jello' }],
    summary:
      'An 8×8×8 mass-spring lattice with structural, shear and bend springs, integrated with Euler or RK4 and colliding against analytic geometry.',
    body: [
      'Collision response is constraint-based rather than penalty-based. A penalty spring injects energy on fast impacts and eventually explodes; resolving positions against the constraint instead stays stable.',
      'A volume-conservation pressure force keeps the lattice from collapsing or inverting during high-speed collisions and fast mouse drags. That one force is what made the simulation robust enough to be worth playing with.',
      'Past the box walls, the cube collides against inclined planes, spheres and cones, and against a second cube through node-to-node repulsion. Force fields are sampled by trilinear interpolation.',
      'A travelling sine wave field with buoyancy and Stokes drift carries the cube along like water. Dragging works both globally, with the force aligned to the camera so the cube moves the way the mouse does, and per-node through a spring anchor that pulls neighbouring points along smoothly.',
    ],
    media: [
      {
        kind: 'image',
        src: '/jello-scene.jpg',
        alt: 'Deformable cube in a scene with helix, sphere, cone and inclined planes',
        caption: 'Collision geometry: helix, sphere, cone and inclined planes',
      },
      {
        kind: 'video',
        src: '/jello-demo.mp4',
        poster: '/jello-demo-poster.jpg',
        alt: 'Mass-spring cube simulation',
        caption: 'Constraint-based collision response with volume conservation',
      },
    ],
  },
]

const gameplayEngineering: Project[] = [
  {
    id: 'project-mo',
    title: 'Mandate Order',
    role: 'Software Engineer (C++)',
    period: 'Sep 2023 – Dec 2025',
    tech: [
      'C++',
      'Unreal Engine 5',
      'Algorithms & Data Structures',
      'Multithreading',
      'System Design',
    ],
    summary:
      'Production C++ on a shipped Unreal Engine 5 4X strategy game, intern to full-time over two-plus years. I owned eight systems across graph algorithms, spatial indexing, data-driven gameplay, and input and UI frameworks.',
    metrics: [
      '~85% less connectivity time at 2,000 soldiers with a templated KD-tree',
      '2,000+ concurrent agents served by the pathfinding system',
      '8 production systems owned, from algorithms to frameworks',
      'Shipped on Steam Early Access, 12 Aug 2026',
    ],
    body: [
      'A Warring States 4X strategy game by Chengdu Digital Sky with real-time battles of thousands of units. The engine architecture (a multithreaded ECS with GPU instancing at 10,000+ entities) belonged to the project; the systems below are the ones I designed and owned on top of it.',
    ],
    links: [
      { label: 'Steam', href: 'https://store.steampowered.com/app/1733690' },
      { label: 'Official Site', href: 'https://www.digisky.com/product/mo' },
    ],
    note: 'Content here complies with the project confidentiality agreement.',
    media: [
      { kind: 'image', src: '/project-mo-chariot.png', alt: 'Ancient chariot' },
      { kind: 'image', src: '/project-mo-character.png', alt: 'Character portrait' },
      { kind: 'image', src: '/project-mo-siege.png', alt: 'Siege weapon' },
    ],
    modules: [
      {
        title: 'Threat-aware pathfinding service',
        illustration: {
          src: '/illustrations/mo-routing.webp',
          alt: 'A road map where a blue route bends around a hatched danger zone while the dashed shortest path cuts through it',
          caption: 'Routes bend around danger, for 2,000+ concurrent agents.',
        },
        tags: ['Graph algorithms', 'Dijkstra', 'Priority queue', 'Multithreading', 'Message queue'],
        body: [
          'Heap-based multi-source Dijkstra over a road graph that changes at runtime. Edge weights combine distance, road type, ownership and nearby threats, serving 2,000+ concurrent agents.',
          'Road updates are batched into commands and handed to the AI thread through a queue instead of sharing state across threads.',
        ],
      },
      {
        title: 'KD-tree connectivity for squad hulls',
        tags: ['KD-tree', 'Quickselect', 'Union-find', 'C++ templates', 'Optick profiling'],
        body: [
          'Every squad\u2019s convex hull drives selection, enemy search, marching on the road network and formation logic. The hull is built from the squad\u2019s largest connected group: soldiers linked by a chain of neighbors within a set distance. Soldiers keep moving, so the groups are recomputed every few ticks on the AI thread.',
          'The old code ran a DFS that compared each soldier with every other one, which is O(n\u00b2). It was fine for small squads, but in Optick the hull update for large squads was dominated by those pairwise distance checks.',
          'I wrote a templated k-dimensional KD-tree. Each level splits at the median of one axis, so the tree stays balanced for lines, wedges and rings alike, where a quadtree\u2019s even split leaves cells lopsided. Unreal had no nth-element by axis for our vector arrays, so I wrote a quickselect, which keeps the build at O(n log n) instead of O(n log\u00b2 n) with sorting.',
          'The radius query skips any subtree whose bounds are out of range and takes a subtree whole when its bounds fall inside. Union-find merges groups during the query itself, so no neighbor lists are stored and there is no second pass.',
          'I measured it A/B against the old algorithm in the same scene, squad size and formation (Optick, i7-13700KF, the project\u2019s UE 5.3 engine branch). The gain grows with squad size. The tree is generic over dimension and point type, so other spatial queries such as nearest neighbors and squads in range can share it.',
        ],
        results: [
          { value: '~55%', label: 'less time at 200 soldiers' },
          { value: '~85%', label: 'less time at 2,000 soldiers' },
          { value: 'O(n log n)', label: 'tree build, with quickselect median splits' },
        ],
        mediaColumns: 2,
        media: [
          {
            kind: 'video',
            src: '/connected-component-optimization.mp4',
            poster: '/connected-component-poster.png',
            alt: 'KD-tree splits drawn over four squads in square, ring, wedge and loose formations',
            caption: 'Median splits adapt to each formation: square, ring, wedge and loose crowd.',
          },
          {
            kind: 'image',
            src: '/kdtree-optick-2000.png',
            alt: 'Optick profiler capture of the squad hull update on the AI thread, broken down into near-point queries',
            caption:
              'Optick capture from the A/B runs: the hull update on the AI thread with a 2,000-soldier squad.',
          },
          {
            kind: 'image',
            src: '/kdtree-links.jpg',
            alt: 'Debug lines linking soldiers in a squad to the neighbors the radius query found',
            caption: 'Debug draw of the neighbor links found by the radius query.',
          },
          {
            kind: 'image',
            src: '/kdtree-hulls.jpg',
            alt: 'Hull outlines drawn around the connected groups of a moving archer squad',
            caption: 'Hulls built from the connected groups of a moving squad.',
          },
        ],
      },
      {
        title: 'Command relay routing',
        illustration: {
          src: '/illustrations/mo-command-relay.webp',
          alt: 'Beacon towers on hills linked into a network; a blue signal hops along the shortest chain from a command tent to distant soldiers',
          caption: 'Orders hop tower to tower along the shortest chain.',
        },
        tags: ['Floyd\u2013Warshall', 'Caching', 'Complexity trade-offs'],
        body: [
          'All-pairs shortest paths and next hops per beacon network, cached and rebuilt only when the network changes: an O(V\u00b3) rebuild buys constant-time lookups for every order.',
        ],
        media: [
          {
            kind: 'video',
            src: '/flag-command.mp4',
            poster: '/flag-command-poster.png',
            alt: 'Command relay through signal beacons',
          },
        ],
      },
      {
        title: 'Voronoi land partitioning',
        tags: ['Computational geometry', 'Grid spatial index', 'Graph traversal', 'Heap'],
        body: [
          'Imports SVG Voronoi cells as land plots. Because plots have deliberate gaps, adjacency is approximated on a bounded grid (16\u201364 cells per axis), trading precision for speed.',
          'Construction expands outward from a central building, taking the next plot from a heap ordered by occupancy and distance.',
        ],
        media: [
          {
            kind: 'video',
            src: '/voronoi-tile-management.mp4',
            poster: '/voronoi-tile-management-poster.png',
            alt: 'Voronoi-based plot management',
          },
        ],
      },
      {
        title: 'Dynamic frontline extraction',
        tags: ['Grid algorithms', 'Boundary extraction', 'Real-time updates'],
        body: [
          'Tracks faction ownership per grid cell, collects the edges between opposing cells into continuous border segments, and smooths them with sine offsets.',
        ],
        media: [
          {
            kind: 'image',
            src: '/dynamic-battle-frontline-1.png',
            alt: 'Dynamic battle frontline',
          },
          {
            kind: 'image',
            src: '/dynamic-battle-frontline-2.png',
            alt: 'Dynamic battle frontline',
          },
        ],
      },
      {
        title: 'Input framework and command handling',
        tags: [
          'Framework design',
          'API design',
          'Reference counting',
          'State machine',
          'Debug tooling',
        ],
        body: [
          'Reusable input APIs on Unreal Enhanced Input: prioritized mapping contexts, reference-counted action monitoring and action allow/deny lists, shared across game modes.',
          'A configuration-driven instruction manager for selection and command gestures, plus an in-game debug view of firing actions.',
        ],
      },
      {
        title: 'UI layer stack and settings system',
        tags: [
          'UI architecture',
          'Stack-based navigation',
          'Registry pattern',
          'Reusable components',
        ],
        body: [
          'A CommonUI manager with per-player root layouts and tagged layer stacks for predictable screen navigation, and a settings system built on a registry with reusable controls.',
        ],
      },
      {
        title: 'Data-driven skill system',
        tags: [
          'Data-driven design',
          'Event-driven architecture',
          'Decoupling',
          'ECS (Unreal Mass)',
        ],
        body: [
          'Configuration-driven system for 100+ abilities across commanders and AI units, with triggers decoupled from execution so abilities are added and tuned in configuration rather than code.',
          'Projectiles run as Mass ECS entities through processors I wrote for initialization, movement, collision and hits.',
        ],
      },
    ],
  },
  {
    id: 'sight-tour',
    links: [{ label: 'Source code', href: 'https://github.com/mnmnsyf/SightTour' }],
    title: 'Sight Tour',
    period: '2023',
    tech: ['Unreal Engine 5', 'C++', 'Post-Process Materials', 'Stereo Rendering'],
    summary:
      'Amblyopia rehabilitation built on custom stereo rendering — channel-isolated content and a hand-written anaglyph post-process material that puts a therapeutic target in front of one eye at a time.',
    body: [
      'A first-person game supporting vision rehabilitation for children with amblyopia. It is not really a shooter: the weapon solves arithmetic problems, and objects carry grating textures chosen to stimulate the weaker eye. The rendering work is what makes the therapy possible.',
    ],
    media: [
      {
        kind: 'image',
        src: '/sight-tour-arena.png',
        alt: 'Shape recognition challenge',
        caption: 'Collect shape-matching spheres and strike the corresponding target',
      },
      {
        kind: 'image',
        src: '/sight-tour-anaglyph.png',
        alt: 'Anaglyph 3D effect',
        caption: 'Red-cyan stereoscopic view with arithmetic challenges',
      },
    ],
    modules: [
      {
        title: 'Fine vision training',
        body: [
          'Objects that demand fine visual attention are drawn in the red channel only (255, 0, 0) — the floating answer above each ball, for instance. Behind red-cyan glasses, only the red lens resolves that text. Placing the amblyopic eye behind the red lens forces it to do the reading, so both eyes stay engaged while the weaker one carries the detail work.',
        ],
        variants: [
          { label: 'Normal view', src: '/fine-vision-main.png', alt: 'Normal view' },
          {
            label: 'Blue lens',
            src: '/fine-vision-blue-glasses.png',
            alt: 'Through the blue lens',
          },
          { label: 'Red lens', src: '/fine-vision-red-glasses.png', alt: 'Through the red lens' },
        ],
      },
      {
        title: 'Stereoscopic training',
        body: [
          'The stereo effect is produced by a custom post-process material rather than engine stereo support: it shifts each object’s red channel slightly left and the cyan channels (green and blue) slightly right. With the offsets tuned, red-cyan glasses resolve a genuine sense of depth.',
          'Not every child with amblyopia has impaired depth perception, so the effect is a settings-menu toggle rather than always-on.',
        ],
        media: [
          {
            kind: 'image',
            src: '/stereoscopic-training.png',
            alt: 'Anaglyph stereoscopic effect',
          },
        ],
      },
      {
        title: 'Raster vision training',
        body: [
          'Quick time events put a rotating black-and-white grating at the centre of the screen with a key prompt in its middle, drawn so that only the red lens resolves it. The amblyopic eye has to focus and respond under time pressure, which turns a standard QTE into targeted training.',
        ],
        media: [
          {
            kind: 'image',
            src: '/raster-vision-training.png',
            alt: 'QTE with red key prompt over a rotating grating',
          },
        ],
      },
    ],
  },
  {
    id: 'orca',
    links: [{ label: 'Source code', href: 'https://github.com/mnmnsyf/ORCA_UE5' }],
    title: 'ORCA Collision Avoidance in UE5',
    tech: ['Unreal Engine 5', 'C++', 'Multi-Agent Navigation'],
    summary:
      'Unreal’s built-in RVO avoidance degrades as agent count climbs, so I implemented ORCA inside the engine as a reusable subsystem.',
    metrics: ['Stable avoidance for hundreds of simultaneous agents'],
    body: [
      'ORCA (Optimal Reciprocal Collision Avoidance) gives more predictable and stable behaviour than RVO at scale. I implemented optimal velocity computation and reciprocal velocity obstacles as a custom navigation layer, available across projects rather than bolted onto one.',
    ],
    media: [
      {
        kind: 'video',
        src: '/orca-algorithm.mp4',
        poster: '/orca-poster.png',
        alt: 'ORCA collision avoidance',
      },
    ],
  },
  {
    id: 'k42-interceptor',
    title: 'K-42 Interceptor',
    role: 'Game jam · Project lead',
    period: 'Nov 2026',
    tech: ['Unreal Engine 5', 'C++', 'Game Design', 'UI Design', 'Blender'],
    summary:
      'A game jam entry about planetary defense: build a rocket, fly it by hand, and steer a DART-style spacecraft into an asteroid to push it off course.',
    body: [
      'I led the project and worked on every part of it: game design, UI and art, gameplay code, and the launch commentary.',
      'The loop is build, launch, upgrade. Every flight pays, even a failed one, so the player climbs a little higher each time, past real landmarks at their real heights (clouds, the Kármán line, the ISS, the Moon), until the rocket reaches escape speed. Each part carries its own delta-v budget, so staging and boosters matter for real reasons.',
      'The last act follows NASA’s DART mission. An early hit moves the asteroid further by the flyby than a harder late one, and every hit adds to the last, so the physics is also the scoring. An announcer calls the countdown and the climb, timed to a real Atlas V launch; the voice lines were generated with ElevenLabs.',
    ],
    links: [{ label: 'Play on itch.io', href: 'https://fionashe.itch.io/k42defence' }],
    media: [
      {
        kind: 'video',
        src: '/k42-liftoff.mp4',
        poster: '/k42-liftoff-poster.jpg',
        alt: 'Rocket lifting off while the player keeps it upright, with speed and altitude readouts',
        caption: 'Liftoff: keep the rocket upright against the wind.',
      },
      {
        kind: 'image',
        src: '/k42-assembly.jpg',
        alt: 'Assembly building screen with rocket parts, budget and upgrade options',
        caption: 'Assembly building: pick and upgrade parts between flights.',
      },
      {
        kind: 'image',
        src: '/k42-mission-log.jpg',
        alt: 'Mission log after a flight showing max altitude, landmarks reached and earnings',
        caption: 'Mission log: every flight pays, even a short one.',
      },
    ],
  },
  {
    id: 'others',
    links: [
      { label: 'Jumping Party', href: 'https://github.com/mnmnsyf/JumpingParty' },
      { label: 'Tavern & Adventure', href: 'https://github.com/mnmnsyf/TavernAndAdventure' },
      { label: 'Little Adventurer', href: 'https://github.com/mnmnsyf/LittleAdventurer' },
    ],
    title: 'Smaller Projects',
    tech: ['Unreal Engine 5', 'C++'],
    summary: 'Prototypes exploring different gameplay mechanics and visual styles.',
    media: [
      {
        kind: 'image',
        src: '/jumping-party.png',
        alt: 'Jumping Party',
        caption: 'Jumping Party',
      },
      {
        kind: 'image',
        src: '/tavern-adventure.png',
        alt: 'Tavern and Adventure',
        caption: 'Tavern and Adventure',
      },
      {
        kind: 'image',
        src: '/little-adventure.png',
        alt: 'Little Adventure',
        caption: 'Little Adventure',
      },
    ],
  },
]

const allProjects = [...engineRendering, ...animationSimulation, ...gameplayEngineering]
const pick = (...ids: string[]) =>
  ids.map((id) => {
    const project = allProjects.find((candidate) => candidate.id === id)
    if (!project) throw new Error(`Unknown project: ${id}`)
    return project
  })

/** Mandate Order spans two roles, so each role page shows only the systems that make its case. */
const mandateOrder = pick('project-mo')[0]!
const mandateOrderFor = (...systems: number[]): Project => ({
  ...mandateOrder,
  modules: systems.map((index) => mandateOrder.modules![index]!),
})

/**
 * Projects are listed under the role they make the case for, in the same order
 * as the role pages in the navigation. Only Mandate Order appears under two.
 */
export const projectGroups: ProjectGroup[] = [
  {
    id: 'engine-development',
    title: 'Engine Development',
    blurb: 'Production C++ systems, engine subsystems and native graphics SDKs.',
    projects: [mandateOrderFor(0, 1, 2, 3, 4), ...pick('engine-subsystems', 'angle-graphics-sdk')],
  },
  {
    id: 'gameplay-development',
    title: 'Gameplay Development',
    blurb:
      'Gameplay systems in a shipped strategy game, crowd navigation, rehab gameplay and prototypes.',
    projects: [
      mandateOrderFor(7, 5, 6),
      ...pick('k42-interceptor', 'orca', 'sight-tour', 'others'),
    ],
  },
  {
    id: 'graphics-simulation',
    title: 'Graphics & Simulation',
    blurb: 'Rendering, animation and physics built from first principles.',
    projects: pick(
      'cesium-stochastic-splats',
      'software-rasterizer',
      'path-tracing-denoising',
      'ik-skinning',
      'jello-simulation',
      'mocap-interpolation',
    ),
  },
]
