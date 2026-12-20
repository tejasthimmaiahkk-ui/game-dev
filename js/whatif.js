// "What if…?" questions for each topic, keyed by the start of the topic's heading.
export const WHATIF = {
  'The runtime architecture': [
    ['What if gameplay code talked straight to the GPU?', 'It would work on one device and break on the next. Every platform speaks a different graphics language, and the rendering layer exists to translate. Skipping it also makes the code hard to test and to port.'],
    ['What if I tried to build my own engine instead?', 'You would spend months rebuilding loading, rendering, physics and tools before making any game. A custom engine makes sense for studios with very special needs; for a solo mobile game, Godot already gives you all of these layers.'],
    ['What if two systems both need to change the same thing, like physics and animation both moving a character?', 'Engines settle this with a clear order each frame (for example: input, then animation, then physics, then rendering) and by deciding which system owns the value. Bugs like jittering characters often come from two systems fighting over one transform.'],
    ['What if the engine has a bug I can\'t work around?', 'Godot is open source, so the fix can be found, reported and sometimes patched in your own build. More often, the practical answer is a workaround in your game layer, which is one reason the layers are kept separate.']
  ],
  'The asset pipeline': [
    ['What if I load the raw PNG or .blend file directly at runtime?', 'The game would decode and convert it on the player\'s phone every time, using more memory and loading slowly. Importing does this work once, ahead of time, and stores a GPU-ready version.'],
    ['What if I change a model in Blender after it\'s already in the game?', 'Godot notices the file changed and re-imports it, keeping your import settings. Scenes that use the model update automatically, though changes you made inside the imported scene may need an "inherited scene" or re-applying.'],
    ['What if every texture is 4096 px "just to be safe"?', 'Memory and download size balloon, loading slows, and phones may crash or throttle. Most objects never cover enough of the screen to show that detail; size textures to how large things actually appear.'],
    ['What if the game is too big to download over mobile data?', 'Ship a smaller base app and download extra assets after install, or split content into packs. Compression and right-sized textures usually cut size the most.']
  ],
  'Fixed versus variable': [
    ['What if the phone can only manage 20 FPS?', 'With a fixed step, the simulation still runs 60 steps per second, doing three steps per drawn frame, so gameplay speed and physics stay correct; it just looks choppier. With a variable step, things move in big jumps and can pass through walls.'],
    ['What if the simulation itself can\'t keep up, even at a fixed step?', 'Each frame tries to run more catch-up steps, which makes the frame slower, which needs even more steps: the "spiral of death". Engines cap the number of catch-up steps per frame, so the game slows down instead of freezing.'],
    ['What if I put movement in _process instead of _physics_process?', 'Movement then runs once per drawn frame. It works if you multiply by delta, but collisions and physics forces belong in the fixed step, or you get inconsistent results across devices.'],
    ['What if the physics rate were 120 instead of 60?', 'Collisions get more accurate and fast objects tunnel less, but physics costs twice as much CPU. On mobile, 60 is usually the right trade.']
  ],
  'The frame budget': [
    ['What if the CPU and GPU are both over budget?', 'Fix the bigger one first, because the slower side sets the frame rate. After fixing it, measure again; the other one becomes the limit.'],
    ['What if the game runs at 60 FPS for a minute, then drops?', 'That is usually thermal throttling: the phone heats up and lowers its chip speeds. Targets should be met after ten minutes of play, and locking to 30 FPS can keep the phone cooler.'],
    ['What if one frame takes 100 ms but the average is fine?', 'Players feel that single spike as a stutter, even though the average FPS looks good. Look at the worst frames in the profiler; spikes usually come from loading, spawning, garbage collection or shader compilation.'],
    ['What if the screen is 120 Hz?', 'The budget shrinks to about 8.3 ms per frame. Many mobile games cap at 60 or 30 to save battery and heat, even on high refresh screens.']
  ],
  'The pipeline, stage by stage': [
    ['What if a triangle is partly off screen?', 'The GPU clips it at the screen edge, keeping only the visible part. Triangles fully outside are thrown away before any pixels are shaded.'],
    ['What if a triangle is smaller than one pixel?', 'The GPU still processes it, and small triangles are inefficient because GPUs shade pixels in 2×2 blocks. That waste is a big reason LOD exists.'],
    ['What if two surfaces are at exactly the same depth?', 'The depth test can\'t decide which is in front, so they flicker against each other: z-fighting. Fix it by moving one slightly or merging them.'],
    ['What if I want a look the standard pipeline can\'t make, like a toon outline?', 'That\'s what custom shaders and post-processing are for. A toon look usually combines a stepped lighting shader with an outline pass.']
  ],
  'Draw calls, batching': [
    ['What if every object in my scene uses a different material?', 'Each one becomes its own draw call and the GPU has to switch state between them. Sharing materials and using atlases is what lets objects batch.'],
    ['What if instanced objects need to look slightly different?', 'Instancing supports per-copy data like colour or a custom value, so trees can vary in tint and size while still drawing in one call.'],
    ['What if I batch everything in the level into one giant mesh?', 'You get very few draw calls, but culling stops working: the whole mesh is drawn even if you only see a corner of it. Batch by area instead.'],
    ['What if the draw call count is low but the game is still slow?', 'Then the bottleneck is elsewhere: pixels, triangles, shaders or gameplay code. Draw calls are one CPU cost among many; the profiler tells you which one matters.']
  ],
  'Culling: don': [
    ['What if an object is huge, like terrain, and only partly visible?', 'Frustum culling works per object, so a huge mesh is drawn whole whenever any part is in view. Splitting large terrain or levels into chunks lets the off-screen parts be culled.'],
    ['What if the camera is inside a building?', 'Occlusion culling shines here: walls hide almost everything outside. Indoor games often also use portals, which only draw rooms visible through doorways.'],
    ['What if culling itself costs more than drawing?', 'With thousands of tiny objects, checking each one can cost more than it saves. That\'s why tiny repeated things are instanced and culled as groups.'],
    ['What if a shadow comes from an object that\'s off screen?', 'The engine must still draw that object into the shadow map, or the shadow would pop away. Shadow casting has its own culling based on the light\'s view.']
  ],
  'Level of detail': [
    ['What if I never make LODs at all?', 'For small scenes or a top-down camera, it can be fine. In wide views, distant objects push thousands of tiny triangles, which wastes GPU time, especially on phones.'],
    ['What if the LOD switch is clearly visible?', 'Move the switch farther, make the levels closer in shape, or use a fade so one blends into the other. Big silhouette changes are the most noticeable.'],
    ['What if the camera zooms with a sniper scope?', 'A zoomed camera makes distant objects large, so the engine should pick LODs by screen size rather than raw distance. Godot\'s automatic LOD already works by screen size.'],
    ['What if a character is animated?', 'Skinned meshes can have LODs too, and you can also reduce animation work at distance, for example updating far characters at a lower rate.']
  ],
  'Textures, mipmaps': [
    ['What if I use mipmaps on UI or pixel art?', 'They would make it blurry when scaled, and UI is usually drawn at a fixed size anyway. Turn mipmaps off and use nearest filtering for pixel art.'],
    ['What if a texture\'s size isn\'t a power of two?', 'Modern GPUs handle it, but power-of-two sizes (256, 512, 1024) still compress and mipmap most cleanly, so they remain the safe habit.'],
    ['What if compression makes my normal map look blocky?', 'Normal maps are sensitive to compression. Godot\'s import has a normal map mode that uses a better-suited format; use it rather than compressing them like colour textures.'],
    ['What if I need many slightly different versions of one texture?', 'Tint one greyscale texture in the material, or blend a few textures with masks, instead of storing every variation.']
  ],
  'Materials, normal maps': [
    ['What if the normal map looks inverted, with bumps going in?', 'Engines disagree on the green channel direction (OpenGL versus DirectX style). Godot expects the OpenGL style; flip the green channel on import if your baker used the other.'],
    ['What if the silhouette looks too smooth even with a normal map?', 'Normal maps can\'t change the outline, only the lighting inside it. Add geometry where the silhouette matters, such as edges, rims and anything seen against the sky.'],
    ['What if the bake has strange seams or blotches?', 'Usually the low-poly mesh needs hard edges at UV seams, a matching cage, or more padding between UV islands. Checking the baked texture on a plain material makes problems easy to see.'],
    ['What if I use Blender\'s procedural shader nodes?', 'They don\'t export to glTF. Bake them to image textures, or recreate the effect in Godot\'s own shader or material.']
  ],
  'Light and shadow': [
    ['What if every street lamp in my level casts shadows?', 'Each shadowed light renders the scene again into its shadow map, which quickly overwhelms a phone. Keep one shadow-casting light and bake or fake the rest.'],
    ['What if shadows look jagged or flicker as the camera moves?', 'The shadow map is too low resolution for the area it covers. Shorten the shadow distance, add cascades or soften with filtering.'],
    ['What if objects move in a scene with baked lighting?', 'Moving objects can\'t be in the lightmap, so they need dynamic lights or light probes to pick up the baked light around them.'],
    ['What if I want a day and night cycle?', 'Fully baked light can\'t change, so day and night usually mean a dynamic sun with simpler ambient light, or blending between several baked setups.']
  ],
  'Overdraw and fill rate': [
    ['What if I need a lot of smoke for an explosion?', 'Use fewer, larger particles with good textures, fade them quickly, and shrink them as they spread. A short burst reads as more smoke than it is.'],
    ['What if my UI is the cause?', 'Full-screen translucent panels stacked over each other cost real GPU time on phones. Hide UI that isn\'t visible and avoid layered blurs.'],
    ['What if I lower the resolution?', 'Fewer pixels means less shading for everything, which is why resolution scaling is one of the strongest mobile optimizations.'],
    ['What if opaque objects overlap a lot too?', 'Drawing opaque objects front to back lets the depth test reject hidden pixels early, so overlap costs far less than with transparency.']
  ],
  'Collision and spatial': [
    ['What if objects are spread very unevenly?', 'A uniform grid then has a few overloaded cells and many empty ones. Trees like quadtrees and octrees adapt to that unevenness.'],
    ['What if there are only 20 objects?', 'Checking all pairs is only 190 checks, which is nothing. Spatial structures pay off with hundreds or thousands of objects.'],
    ['What if an object is bigger than a grid cell?', 'It gets inserted into every cell it overlaps, or the grid uses a cell size suited to the largest objects. Choosing cell size is the main tuning knob.'],
    ['What if the physics engine already does this?', 'For physics, it does. You only need your own structure for custom queries the engine doesn\'t cover, and Godot\'s shape queries and Area3D often make even that unnecessary.']
  ],
  'Game maths': [
    ['What if the guard\'s view cone should also be limited up and down?', 'Use the same dot product test in 3D, which naturally gives a cone. Some games test horizontal and vertical angles separately for a wider, flatter view.'],
    ['What if I rotate an object with Euler angles and it suddenly flips?', 'That\'s gimbal lock or angle wrapping. Rotate with quaternions or the engine\'s look-at functions instead of adding to angles directly.'],
    ['What if I scale a parent node unevenly?', 'Children inherit the skew, which can distort physics shapes and lighting. Keep scale uniform, and apply scale in Blender before export.'],
    ['What if I lerp by a fixed amount each frame?', 'The motion changes with frame rate. Using delta-time-based smoothing keeps it the same on fast and slow devices.']
  ],
  'Physics bodies': [
    ['What if I move a RigidBody3D by setting its position directly?', 'You fight the simulation, causing jitter and missed collisions. Push it with forces or impulses, or use a kinematic body if code should control it.'],
    ['What if I give a character a mesh collider?', 'Moving mesh colliders are slow and unreliable. A capsule handles stairs, slopes and corners far better.'],
    ['What if bullets hit the shooter?', 'Put bullets on a layer the shooter\'s mask ignores, or exclude the shooter from the raycast.'],
    ['What if thousands of rigid bodies pile up?', 'Physics cost climbs fast. Let resting bodies sleep, remove debris after a while, or fake piles with static meshes.']
  ],
  'Skeletal animation': [
    ['What if two clips have different lengths, like walk and run?', 'Blending them naively makes feet slide. Engines sync the cycles, scaling playback speed so footfalls line up, as the demo does.'],
    ['What if the character\'s feet float on stairs or slopes?', 'Add foot IK, which bends the legs so each foot reaches the actual ground.'],
    ['What if I want to reuse animations on a different character?', 'Retargeting maps bones between skeletons. Godot\'s retargeting works best when both rigs follow a standard humanoid bone layout.'],
    ['What if there are 50 animated characters on screen?', 'Animation costs CPU per bone. Distant characters can update less often, use fewer bones, or switch to simpler animated LODs.']
  ],
  'Memory: object pools': [
    ['What if the pool runs out of bullets?', 'You can grow the pool, reuse the oldest active bullet, or skip spawning. Which is right depends on whether a missing bullet would be noticed.'],
    ['What if a reused enemy still has the last one\'s health or effects?', 'That\'s the classic pooling bug. Every pooled object needs a reset function that returns it to a clean state.'],
    ['What if I pool everything in the game?', 'You reserve memory for things that rarely exist at once. Pool what spawns often and in bursts: bullets, effects, common enemies.'],
    ['What if the game runs out of memory on a phone?', 'The operating system closes the app without warning. Watch total memory in the profiler and test on your lowest-end target device.']
  ],
  'AI: pathfinding': [
    ['What if the level changes, like a door closing?', 'Navigation can be rebaked for that area, or the door can be marked as an obstacle that agents avoid.'],
    ['What if 100 enemies all need paths at once?', 'Spread the requests over several frames, share paths for groups, or use flow fields where one calculation guides everyone to the same target.'],
    ['What if enemies are too smart and always win?', 'Players want fair, readable opponents. Add reaction delays, imperfect aim and clear warnings before attacks.'],
    ['What if the AI gets stuck on corners?', 'Usually the navmesh doesn\'t match the colliders or the agent\'s radius is wrong. Rebake with the right agent size and use avoidance.']
  ],
  'Multiplayer and latency': [
    ['What if two players shoot each other at the same moment?', 'The server decides, using the order it received the shots and lag compensation. Sometimes both die, depending on the game\'s rules.'],
    ['What if a player\'s connection drops for a second?', 'Their character usually keeps moving in its last direction (extrapolation) and snaps back when updates return.'],
    ['What if I trust each client to report its own position?', 'Cheaters can teleport or fly. An authoritative server checks or simulates movement itself.'],
    ['What if my game is single player?', 'You can skip all of this. Multiplayer is one of the biggest jumps in complexity, so add it only if the game truly needs it.']
  ],
  'State machines': [
    ['What if a character needs to shoot while running?', 'Use two state machines in parallel, one for movement and one for the weapon, instead of making states like RunningAndShooting.'],
    ['What if the number of states keeps growing?', 'Group states into parents (hierarchical states), or move to a behaviour tree for complex AI.'],
    ['What if two inputs arrive in the same frame?', 'The first one changes the state, and the second is judged by the new state\'s rules. Defining that order prevents surprising bugs.'],
    ['What if I need to return to the previous state after an interruption?', 'A pushdown automaton keeps a stack of states, so firing or getting hit can return to exactly what came before.']
  ],
  'Command: actions': [
    ['What if an action can\'t be undone, like spending money?', 'Mark it as irreversible, or store enough information to reverse it. Many games simply don\'t allow undo for those.'],
    ['What if a replay plays back differently each time?', 'Replays need determinism: same inputs, same random seed, same fixed time step. Any randomness outside the seed breaks them.'],
    ['What if I want AI to use the same controls as the player?', 'The AI just issues the same commands. This keeps AI honest and reuses all the player\'s movement code.']
  ],
  'Observer and event queue': [
    ['What if a listener is deleted but still subscribed?', 'The event may call something that no longer exists. Godot disconnects signals automatically when nodes are freed, but custom event systems must handle it.'],
    ['What if listeners trigger more events in a loop?', 'You can get an endless chain. A queue breaks the chain by handling new events later.'],
    ['What if the order listeners run in matters?', 'Observers usually don\'t guarantee order. If order matters, make it explicit, for example by having one listener call the next.'],
    ['What if I use signals for everything?', 'It becomes hard to see who talks to whom. Use signals to report that something happened, and direct calls for clear one-to-one commands.']
  ],
  'Components: build': [
    ['What if two components need each other, like Health and a HealthBar?', 'Connect them with a signal (health_changed), so either can exist without the other.'],
    ['What if I have thousands of entities?', 'Node-based components get expensive. Data-oriented approaches (ECS) or servers handle huge counts better.'],
    ['What if inheritance is simpler for my case?', 'A shallow inheritance chain is fine. Problems start when the tree gets deep and features need to mix across branches.']
  ],
  'The rest of the toolkit': [
    ['What if I use every pattern in the book?', 'Code becomes harder to follow for no gain. Patterns solve specific problems; use one when you have its problem.'],
    ['What if my agent overuses singletons or autoloads?', 'Ask it to justify each one. Global state hides dependencies and makes bugs hard to trace.'],
    ['What if I don\'t know which pattern fits?', 'Describe the problem to the agent in plain words and ask it to name the pattern and the trade-offs before coding.']
  ],
  'Games are engines of experience': [
    ['What if the mechanics and the story send different messages?', 'Players feel the mismatch, such as a "peaceful" hero who must kill hundreds. Designers call this ludonarrative dissonance; aligning them strengthens both.'],
    ['What if players find a way to play I never intended?', 'Emergent play can become a game\'s best feature. Decide whether it serves the experience before patching it out.'],
    ['What if my game has no story at all?', 'Players still build stories from what happens. Emergent moments ("I won with one health left") are a kind of story.'],
    ['What if the theme is weak?', 'Elements pull in different directions and the game feels generic. A clear theme helps decide every art, sound and mechanic choice.']
  ],
  'Flow: the channel': [
    ['What if players differ hugely in skill?', 'Offer difficulty options, adaptive difficulty, or elastic challenges with optional harder goals.'],
    ['What if I use adaptive difficulty and players notice?', 'Some feel cheated if the game obviously goes easy on them. Subtle, invisible adjustments work best.'],
    ['What if a game is meant to be relaxing?', 'Flow still applies, with a gentler challenge. Even cosy games give clear goals and immediate feedback.'],
    ['What if players are bored at the start but the game gets good later?', 'Many will leave before the good part. Move a taste of the best moment to the opening.']
  ],
  'Interest curves': [
    ['What if my whole game is constant action?', 'Without rests, intensity stops registering. Quiet moments make the peaks feel bigger.'],
    ['What if different players feel the curve differently?', 'They will. Playtests with several people show the average shape and the spots where many lose interest.'],
    ['What if a mobile session is only three minutes?', 'Each session needs its own small curve: a quick hook, a peak and a satisfying end that invites the next session.']
  ],
  'Game feel and': [
    ['What if I add every juice effect at full strength?', 'It turns into noise and can make players feel sick. Feedback should match the importance of the action.'],
    ['What if a player is sensitive to screen shake?', 'Add a setting to reduce or turn it off. It\'s a common accessibility option.'],
    ['What if the game feels good on PC but not on phone?', 'Touch has no buttons to feel, so visual feedback, haptics and generous aim assist matter even more.'],
    ['What if effects cost too much performance?', 'Pool particle effects, use simple shaders, and scale effects down on low-end devices.']
  ],
  'Forgiveness': [
    ['What if forgiveness makes the game too easy?', 'Good forgiveness only fixes timing the player meant to get right. It shouldn\'t turn failures into successes.'],
    ['What if coyote time is too long?', 'Players notice they can jump from mid-air. Around a tenth of a second feels natural.'],
    ['What if latency on a phone makes inputs feel late?', 'Buffering and slightly earlier reaction windows help. Measure input latency on real devices.']
  ],
  'Touch controls': [
    ['What if players have small hands or large phones?', 'Let them move and resize controls. Many mobile shooters include a layout editor.'],
    ['What if the joystick hides part of the screen?', 'Use a floating stick that only appears while touched, and make it semi-transparent.'],
    ['What if players want gyro aiming?', 'Gyro aiming is precise on phones. Offer it as an option alongside touch aiming.'],
    ['What if I support controllers too?', 'Design input as actions, so touch, controller and keyboard all trigger the same commands.']
  ],
  'Decisions, balance': [
    ['What if one weapon turns out to be overpowered?', 'Players converge on it and the rest go unused. Nerf it, buff others, or give it a clear weakness.'],
    ['What if every option is equally good?', 'Choice becomes meaningless. Options should be different and situationally good, not identical.'],
    ['What if the leader runs away with every match?', 'Add a negative feedback loop: comeback mechanics, bounties on the leader, or catch-up rewards.'],
    ['What if I balance only from spreadsheets?', 'Numbers miss how things feel. Combine data with playtests.']
  ],
  'Motivation, fulfilment': [
    ['What if players play daily but don\'t seem to enjoy it?', 'Compulsion may be driving them rather than fun. That burns out players and can harm a game\'s reputation.'],
    ['What if I remove rewards like loot and XP?', 'Some players will lose direction. Rewards that point toward intrinsic goals, such as new abilities to master, keep motivation healthy.'],
    ['What if monetization pushes too hard?', 'Players feel the game serves the wallet, not the fun, and leave. Fair monetization lasts longer.']
  ],
  'Think with lenses': [
    ['What if two lenses give opposite advice?', 'That\'s expected. Lenses are questions, not rules, and the design decision is yours.'],
    ['What if I use lenses with an AI agent?', 'Ask the agent to review a feature through a chosen lens and list problems. It\'s a useful structured critique.']
  ],
  'How a Godot project': [
    ['What if I put my whole game in one huge scene?', 'It becomes slow to edit and hard to change. Split it into reusable scenes like player, enemy and weapon.'],
    ['What if a resource is shared and I change it in one place?', 'Every user of that resource changes too. Make it unique per instance when each needs its own copy.'],
    ['What if two autoloads depend on each other?', 'Load order and circular dependencies cause bugs. Keep autoloads few and independent.']
  ],
  'Blender to Godot': [
    ['What if my model imports tiny or huge?', 'Scale wasn\'t applied, or units differ. Apply scale in Blender and work at 1 unit = 1 metre.'],
    ['What if the model faces backwards in Godot?', 'Godot\'s forward is −Z. Rotate the model in Blender so it faces the right way, then apply rotation.'],
    ['What if materials look different in Godot than in Blender?', 'Lighting, tone mapping and shaders differ between renderers. Check materials under the game\'s own lighting and adjust in Godot.'],
    ['What if animations don\'t loop smoothly?', 'The first and last frames must match, and the clip needs the -loop suffix or loop setting.']
  ],
  'Import hints': [
    ['What if I forget the suffix?', 'The object imports as a plain mesh. You can add collision later in the import settings or by hand.'],
    ['What if the collision shape is too detailed?', 'Make a simple stand-in object in Blender and name it -colonly.']
  ],
  'Mobile budgets': [
    ['What if my target phone is low-end?', 'Lower everything: 30 FPS, smaller textures, fewer lights, more aggressive LODs. Test on the slowest phone you want to support.'],
    ['What if I don\'t know my numbers?', 'Godot\'s Monitors and Profiler show frame time, draw calls and memory. Record them in a busy scene on your phone.'],
    ['What if I\'m over budget on one item only?', 'Fix that item. Budgets help you find the specific problem rather than optimizing everything.']
  ],
  'From a wish to a testable': [
    ['What if the agent says a criterion is met but it isn\'t?', 'Ask for evidence such as a profiler capture, a screenshot or a recording. Evidence makes claims checkable.'],
    ['What if something can only be judged by feel?', 'Turn it into measurable parts where you can (timings, sizes) and keep the final feel check for your playtest.'],
    ['What if criteria conflict, like more effects and higher FPS?', 'Name the priority. An agent can\'t resolve trade-offs you haven\'t decided.']
  ],
  'Morning review checklist': [
    ['What if the change is too big to review?', 'Ask for smaller, separate commits per feature. Small changes are easier to check and to undo.'],
    ['What if the game broke overnight?', 'Version control lets you go back. Ask the agent which commit caused it and revert that one.']
  ],
  'Technique to Godot': [
    ['What if a Godot feature name changes in a new version?', 'Godot evolves; check the docs for your version. The underlying concepts stay the same.'],
    ['What if I don\'t know where to start optimizing?', 'Measure first. Pick the slowest frame, find the biggest cost, fix one thing, then measure again.']
  ]
};
