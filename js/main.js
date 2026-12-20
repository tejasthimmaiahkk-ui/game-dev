import { start, $, $$ } from './core.js';

// ---------- engine layers ----------
const LAYERS = [
  ['l4', [['game', 'Game-specific systems', 'Your actual game: the player controller, weapons, enemies, cameras, UI flows and rules. Everything below exists so this layer can be small and focused on fun.', 'Godot: your scenes and scripts.']]],
  ['l3', [['gameplay', 'Gameplay foundations', 'The game object model (what an "entity" is), scripting, events and messaging, level loading, and how objects find each other. This is where the code patterns in Part 5 live.', 'Godot: the node and scene tree, signals, GDScript.'],
    ['anim', 'Animation', 'Skeletons, clips, blending and state machines that drive characters.', 'Godot: AnimationPlayer, AnimationTree.'],
    ['ai', 'AI', 'Pathfinding, navigation meshes, decision making (state machines, behaviour trees).', 'Godot: NavigationServer, NavigationAgent3D.']]],
  ['l2', [['render', 'Rendering engine', 'Low-level renderer (talks to the GPU), scene management and culling, materials and shaders, visual effects, and the front end (HUD and menus).', 'Godot: the RenderingServer with Forward+, Mobile and Compatibility renderers.'],
    ['physics', 'Collision & physics', 'Rigid bodies, collision shapes, raycasts, triggers. Runs on its own fixed time step.', 'Godot: PhysicsServer3D (Godot Physics or Jolt).'],
    ['audio', 'Audio', 'Mixing, 3D positional sound, buses and effects.', 'Godot: AudioServer and buses.'],
    ['net', 'Online / multiplayer', 'Connecting players, synchronising state, matchmaking.', 'Godot: the high-level multiplayer API.'],
    ['input', 'Input (HID)', 'Touch, gamepad, keyboard, gyro, mapped to abstract actions.', 'Godot: Input and the Input Map.']]],
  ['l1', [['res', 'Resources & assets', 'Loads every mesh, texture, sound and level once, shares it, tracks who uses it and frees it later. Streams big worlds in chunks.', 'Godot: ResourceLoader and .import files.'],
    ['core', 'Core systems', 'Memory allocators, math library (vectors, matrices, quaternions), containers, strings, logging, assertions, the job system for multiple CPU cores.', 'Godot: the core module, Vector3, Transform3D, WorkerThreadPool.'],
    ['debug', 'Profiling & debug', 'Timers, stats overlays, debug drawing, in-game consoles. Not optional on a real project.', 'Godot: Profiler, Monitors, Visual Profiler.']]],
  ['l0', [['plat', 'Platform layer', 'Hides the differences between Android, iOS, Windows and consoles: files, threads, timers, windows, networking sockets.', 'Godot: the OS and DisplayServer classes.'],
    ['sdk', 'Third-party SDKs', 'Graphics APIs (Vulkan, Metal, OpenGL ES), physics libraries, audio middleware, platform stores.', 'Godot: Vulkan for Forward+/Mobile, OpenGL ES 3 for Compatibility.'],
    ['hw', 'OS, drivers & hardware', 'The phone\'s CPU, GPU, memory and the drivers that talk to them. Mobile GPUs are tile-based, which is why overdraw and bandwidth matter so much there.', 'Your device.']]]
];
{
  const root = $('#layers'), info = $('#layerInfo');
  root.innerHTML = LAYERS.map(([cls, items]) => `<div class="layer ${cls}" style="--n:${items.length}">${items.map(([id, name]) => `<button data-id="${id}">${name}</button>`).join('')}</div>`).join('');
  const all = Object.fromEntries(LAYERS.flatMap(([, it]) => it.map(x => [x[0], x])));
  const show = id => { const [, n, d, g] = all[id]; info.innerHTML = `<h4>${n}</h4><p>${d}</p><p class="caption">${g}</p>`; $$('button', root).forEach(b => b.classList.toggle('on', b.dataset.id === id)); };
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.id); });
  show('render');
}

// ---------- frame budget ----------
{
  const items = [
    ['cpu', 'Gameplay & scripts', 4, '#6fd6c8'], ['cpu', 'Physics', 3, '#8fe3d8'], ['cpu', 'Animation', 2, '#b5efe6'], ['cpu', 'Building draw calls', 4, '#ffc857'],
    ['gpu', 'Vertices & triangles', 4, '#6aa7ff'], ['gpu', 'Pixel shading & overdraw', 6, '#ff9f87'], ['gpu', 'Post effects', 2, '#ff6c4f']
  ];
  let target = 16.67;
  const box = $('#budgetSliders');
  box.innerHTML = items.map(([w, n, v], i) => `<label class="caption" style="display:grid;gap:2px">${w.toUpperCase()} · ${n} <input type="range" min="0" max="14" step="0.5" value="${v}" data-i="${i}" aria-label="${n} milliseconds"></label>`).join('');
  const draw = () => {
    const cpu = items.filter(x => x[0] === 'cpu'), gpu = items.filter(x => x[0] === 'gpu');
    const sum = a => a.reduce((s, x) => s + x[2], 0); const c = sum(cpu), g = sum(gpu);
    const scale = Math.max(target * 1.5, c, g);
    const bar = (el, arr) => { el.innerHTML = arr.map(x => `<span style="width:${x[2] / scale * 100}%;background:${x[3]}" title="${x[1]}: ${x[2]} ms">${x[2] >= 2.5 ? x[2] + 'ms' : ''}</span>`).join('') + `<i class="lim" style="left:${target / scale * 100}%"></i>`; };
    bar($('#cpuBar'), cpu); bar($('#gpuBar'), gpu);
    const worst = Math.max(c, g), cap = 1000 / target;
    const fps = Math.min(cap, 1000 / Math.max(worst, 0.1));
    $('#budgetTitle').textContent = worst <= target ? `${Math.round(cap)} FPS: within budget (CPU ${c.toFixed(1)} ms, GPU ${g.toFixed(1)} ms)` : `Drops to about ${Math.round(fps)} FPS: ${c > g ? 'CPU-bound' : 'GPU-bound'} (CPU ${c.toFixed(1)} ms, GPU ${g.toFixed(1)} ms)`;
  };
  box.addEventListener('input', e => { const i = e.target.dataset.i; if (i != null) { items[i][2] = +e.target.value; draw(); } });
  $('#budgetTarget').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; target = +b.dataset.t; $$('#budgetTarget button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  draw();
}

// ---------- tetrad ----------
{
  const T = {
    Aesthetics: [200, 40, 'How it looks, sounds and feels. The element closest to the player\'s senses, and the one they notice first.'],
    Mechanics: [60, 165, 'The rules: goals, actions, spaces, objects, chance, and what happens when the player acts. What makes it a game rather than a film.'],
    Story: [340, 165, 'The sequence of events, written by you or emerging from play. It gives mechanics meaning: "collect coins" becomes "rebuild the village".'],
    Technology: [200, 290, 'The materials that make the game possible: engine, platform, input devices. Least visible to players, yet it decides what the other three can be.']
  };
  const svg = $('#tetrad');
  const pairs = [['Aesthetics', 'Mechanics'], ['Aesthetics', 'Story'], ['Mechanics', 'Technology'], ['Story', 'Technology'], ['Mechanics', 'Story'], ['Aesthetics', 'Technology']];
  svg.innerHTML = pairs.map(([a, b]) => `<line x1="${T[a][0]}" y1="${T[a][1]}" x2="${T[b][0]}" y2="${T[b][1]}" stroke="currentColor" opacity=".25" stroke-width="2"/>`).join('') +
    '<text x="200" y="170" text-anchor="middle" font-family="Archivo" font-weight="700" font-size="14" fill="currentColor" opacity=".6">Theme</text>' +
    Object.entries(T).map(([k, [x, y]]) => `<g class="node" data-k="${k}" tabindex="0" role="button"><rect x="${x - 62}" y="${y - 22}" width="124" height="44" rx="22"/><text x="${x}" y="${y + 6}">${k}</text></g>`).join('');
  svg.style.color = 'var(--ink)';
  const show = k => { $$('.node', svg).forEach(n => n.classList.toggle('on', n.dataset.k === k)); $('#tetInfo').innerHTML = `<h4>${k}</h4><p>${T[k][2]}</p><p class="caption">Visibility to the player: ${['Aesthetics', 'Story', 'Mechanics', 'Technology'].indexOf(k) < 1 ? 'most visible' : k === 'Technology' ? 'least visible' : 'in between'}. All four must reinforce one theme.</p>`; };
  svg.addEventListener('click', e => { const g = e.target.closest('.node'); if (g) show(g.dataset.k); });
  svg.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.node')) { e.preventDefault(); show(e.target.closest('.node').dataset.k); } });
  show('Mechanics');
}

// ---------- lenses (short paraphrases) ----------
{
  const L = [
    ['Essential Experience', 'What experience do I want the player to have? What parts of it does my game capture, and how can it capture more?'],
    ['Emotion', 'What emotions should the player feel, and what are they feeling now? How can I close the gap?'],
    ['Surprise', 'What will surprise players? Do the rules, the story or the world let players surprise each other, or themselves?'],
    ['Fun', 'Which parts are fun, and why? Which parts need to be more fun?'],
    ['Curiosity', 'What questions does the game put in the player\'s mind, and what makes them care about the answers?'],
    ['Flow', 'Does the game give clear goals and enough challenge without overwhelming? Are there distractions that break focus?'],
    ['Meaningful Choices', 'Which choices am I asking players to make? Are they meaningful? Is there a dominant strategy?'],
    ['Feedback', 'What does the player need to know at each moment, and what do they want to know? Is the response to every action immediate and clear?'],
    ['Juiciness', 'Is the interface giving the player a continuous, generous stream of feedback that feels good?'],
    ['The Toy', 'If my game had no goal, would it still be fun to play with? Would people want to touch it?'],
    ['Elegance', 'What are the elements of my game? What purpose does each serve? Can any be removed or merged?'],
    ['Skill vs. Chance', 'Should this lean toward skill or luck? Where does randomness add tension and where does it feel unfair?'],
    ['Reward', 'What rewards does the game give, and are they the ones players want? Do they arrive often and generously enough, and do they grow?'],
    ['Punishment', 'What does failure cost? Does it create interest and tension, or just frustration?'],
    ['Interest Curve', 'Is there a strong hook? Does interest build with rests in between, toward a climax near the end?'],
    ['Visible Progress', 'Can the player see that they are getting somewhere? What shows them?'],
    ['The Player', 'Who is my player? What do they like, dislike and expect from a game like this?'],
    ['Accessibility', 'Will players understand how to start? What makes it look easy to approach?']
  ];
  let i = Math.floor(Math.random() * L.length);
  const show = () => { const [n, q] = L[i]; $('#lensCard').innerHTML = `<div class="n">Lens ${i + 1} of ${L.length} in this deck</div><h4>The Lens of ${n}</h4><p>${q}</p>`; };
  $('#lensNext').addEventListener('click', () => { i = (i + 1 + Math.floor(Math.random() * (L.length - 1))) % L.length; show(); });
  show();
}

// ---------- pattern cards ----------
{
  const P = [
    ['Decoupling input', 'Command', 'Wrap each action as an object so it can be remapped, replayed, sent over a network or undone.', 'Input Map actions'],
    ['Saving memory', 'Flyweight', 'Thousands of trees share one mesh and texture; each tree only stores its own position. The idea behind instancing.', 'Shared Resources, MultiMesh'],
    ['Reacting to events', 'Observer', 'Objects announce events; listeners react without the sender knowing who they are.', 'Signals'],
    ['Making copies', 'Prototype', 'Make new objects by cloning a configured example, such as spawning enemies from a template.', 'PackedScene.instantiate()'],
    ['Global access', 'Singleton', 'One instance reachable from anywhere. Convenient but easy to overuse, since it hides who depends on what.', 'Autoloads (use sparingly)'],
    ['Behaviour by mode', 'State', 'An object behaves differently in each state and only allows valid transitions.', 'AnimationTree state machine'],
    ['Smooth frames', 'Double buffer', 'Draw into a hidden buffer and swap it in all at once, so players never see a half-drawn frame (tearing).', 'Handled by the renderer and V-Sync'],
    ['Timing', 'Game loop', 'Process input, update, render, repeat, while decoupling game speed from device speed.', '_process and _physics_process'],
    ['Timing', 'Update method', 'Every object gets an update() call each frame to advance its own behaviour.', '_process(delta) on nodes'],
    ['Data-driven behaviour', 'Bytecode', 'Behaviour written as data for a tiny virtual machine, so designers or modders can change it safely without rebuilding.', 'GDScript itself; custom spell or dialogue scripts'],
    ['Data-driven behaviour', 'Subclass sandbox', 'A base class offers a safe toolbox of operations (play sound, spawn effect) that many small subclasses combine.', 'A base "Ability" script'],
    ['Data-driven behaviour', 'Type object', 'Define kinds of things (monster breeds, weapon types) as data, not code, so you can add a hundred breeds without a hundred classes.', 'Custom Resource files'],
    ['Decoupling', 'Component', 'Build entities from reusable parts instead of deep inheritance.', 'Child nodes as components'],
    ['Decoupling', 'Event queue', 'Queue events to handle later, spreading work out and decoupling when something is sent from when it\'s handled.', 'call_deferred, deferred signals'],
    ['Decoupling', 'Service locator', 'Find services (audio, saving) through one registry that can be swapped, for example a silent audio service in tests.', 'Autoload registry'],
    ['Speed', 'Data locality', 'Keep data the CPU needs next to each other in memory. Cache misses can cost more than the maths itself.', 'Servers and MultiMesh under the hood'],
    ['Speed', 'Dirty flag', 'Only recompute derived data (like world positions in a hierarchy) when its inputs actually changed.', 'Transform propagation in the scene tree'],
    ['Speed', 'Object pool', 'Reuse a fixed set of objects instead of creating and destroying them.', 'Manual node pools; GPUParticles'],
    ['Speed', 'Spatial partition', 'Organise objects by location so "what\'s near me?" is fast.', 'Physics server, Area3D queries']
  ];
  $('#patternCards').innerHTML = P.map(([k, n, d, g]) => `<div class="card"><div class="k">${k}</div><h4>${n}</h4><p>${d}</p><div class="g">In Godot: ${g}</div></div>`).join('');
}

// ---------- diagnosis ----------
{
  const D = [
    ['High CPU time (many objects on screen)', [['Draw calls', 'Too many separate objects. Batch static props, instance repeated ones, share materials via texture atlases.', '#rendering'], ['Object pooling', 'Spawning and freeing during play adds CPU spikes. Pool them.', '#systems'], ['Spatial partitioning', 'Custom "find nearby" code that loops over everything grows with the square of the object count.', '#systems']]],
    ['High GPU time up close (foliage, particles, UI)', [['Overdraw', 'Stacked transparent layers. Fewer and smaller particles, tight foliage cutouts, fewer full-screen UI panels.', '#rendering'], ['Shader complexity', 'Simplify fragment shaders, or move maths into the vertex stage.', '#rendering']]],
    ['High GPU time in wide views (open worlds)', [['LOD', 'Distant meshes are too detailed. Add LODs and impostors.', '#rendering'], ['Culling', 'Things hidden behind terrain still render. Add occlusion and distance culling.', '#rendering'], ['Baked lighting', 'Bake static lights into lightmaps instead of computing them every frame.', '#rendering']]],
    ['Stutters every few seconds', [['Garbage collection', 'Allocations inside per-frame code. Reuse arrays, avoid building strings every frame, pool objects.', '#systems'], ['Asset loading', 'Loading resources mid-game on the main thread. Preload or load in the background.', '#engine']]],
    ['High memory or big app size', [['Texture compression', 'Use ASTC or ETC2 (VRAM compressed) instead of raw images.', '#rendering'], ['Channel packing', 'Pack AO, roughness and metallic into one ORM texture.', '#rendering'], ['Right-sized mipmaps', 'Don\'t ship 4K textures for objects that never fill the screen.', '#rendering']]],
    ['Physics feels inconsistent or things pass through walls', [['Fixed time step', 'Keep physics on a fixed step; use continuous collision detection for fast objects.', '#loop'], ['Interpolation', 'Turn on physics interpolation so motion stays smooth at any frame rate.', '#loop']]]
  ];
  const opts = $('#diagOpts'), fix = $('#diagFix');
  opts.innerHTML = D.map(([s], i) => `<button data-i="${i}">${s}</button>`).join('');
  const show = i => { $$('button', opts).forEach(b => b.classList.toggle('on', +b.dataset.i === i)); fix.innerHTML = D[i][1].map(([n, d, h]) => `<div><b>${n}</b> · ${d} <a href="${h}">See demo</a></div>`).join(''); };
  opts.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  show(0);
}

// ---------- Godot table ----------
{
  const G = [
    ['GPU instancing', 'CPU draw calls', 'MultiMeshInstance3D', 'Copies can\'t be culled one by one'],
    ['Static batching', 'CPU draw calls', 'Merge meshes in Blender or with a tool', 'More memory'],
    ['Texture atlas', 'Material switches', 'Shared materials, atlas textures', 'UV work, mip bleeding'],
    ['Frustum culling', 'GPU work off-screen', 'Automatic', 'Keep object bounds accurate'],
    ['Occlusion culling', 'GPU work behind walls', 'OccluderInstance3D + project setting', 'Bake time, slight pop-in'],
    ['Distance culling', 'Far small props', 'GeometryInstance3D visibility range', 'Pop-in without fade'],
    ['LOD', 'Far triangle counts', 'Automatic mesh LOD on import; visibility ranges', 'Popping, extra memory'],
    ['Impostors', 'Far objects', 'Sprite3D or a baked card with a visibility range', 'Flat from steep angles'],
    ['Mipmaps', 'Shimmer, bandwidth', 'Texture import: Mipmaps on', '+33% texture memory'],
    ['VRAM compression', 'Memory, bandwidth', 'Import mode: VRAM Compressed (ETC2 / ASTC)', 'Slight blockiness'],
    ['Baked lighting', 'Per-frame lighting', 'LightmapGI', 'Static objects only'],
    ['Object pooling', 'Spawn stutter, GC', 'Reuse nodes (hide and reset)', 'Reserved memory, reset bugs'],
    ['Spatial partition', 'Neighbour searches', 'Physics server, Area3D, shape queries', 'Upkeep for many movers']
  ];
  $('#godotTable').innerHTML = G.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
}

// ---------- nav highlight ----------
{
  const links = $$('#navlinks a'); const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }, { rootMargin: '-40% 0px -55% 0px' });
  $$('section.part').forEach(s => io.observe(s));
}

// demos load after the text so the page reads instantly
Promise.all([import('./d3.js'), import('./d2.js')]).then(start, e => { console.error(e); start(); });
