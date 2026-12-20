import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { register, hud, seg, toggle, $, $$ } from './core.js';

const BG = 0x081a1d;
const COL = { coral: 0xff6c4f, sun: 0xffc857, aqua: 0x6fd6c8, blue: 0x6aa7ff, grey: 0x5d7775, sand: 0xf2ead9 };

// ---------- shared helpers ----------
const loader = new GLTFLoader();
const cache = {};
// models ship as base64 modules (the page host serves only web file types)
function gltf(url) {
  return cache[url] || (cache[url] = import(url).then(m => {
    const bin = atob(m.default), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return loader.parseAsync(buf.buffer, '');
  }));
}

function stage(el, o = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, o.maxDpr || 2));
  renderer.setClearColor(o.bg ?? BG, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  if (o.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  el.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(o.fov || 40, 1, o.near || 0.1, o.far || 500);
  camera.position.set(...(o.pos || [0, 2, 8]));
  const target = new THREE.Vector3(...(o.target || [0, 1, 0]));
  camera.lookAt(target);
  let controls = null;
  if (o.orbit) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target); controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = !!o.zoom;
    controls.minPolarAngle = 0.2; controls.maxPolarAngle = 1.45; controls.update();
  }
  if (o.lights !== false) {
    scene.add(new THREE.HemisphereLight(0xcfeee8, 0x20302c, 1.6));
    const d = new THREE.DirectionalLight(0xfff1dc, 2.4); d.position.set(4, 8, 5);
    if (o.shadows) { d.castShadow = true; d.shadow.mapSize.set(1024, 1024); const s = d.shadow.camera; s.left = s.bottom = -5; s.right = s.top = 5; s.far = 30; d.shadow.radius = 4; }
    scene.add(d); scene.userData.sun = d;
  }
  const S = { renderer, scene, camera, controls, w: 1, h: 1, extra: [] };
  const fit = () => {
    const r = el.getBoundingClientRect(); S.w = Math.max(1, r.width); S.h = Math.max(1, r.height);
    renderer.setSize(S.w, S.h, false); camera.aspect = S.w / S.h; camera.updateProjectionMatrix();
    S.onresize && S.onresize();
  };
  S.ro = new ResizeObserver(fit); S.ro.observe(el); fit();
  S.render = () => { controls && controls.update(); renderer.render(scene, camera); };
  S.dispose = () => {
    S.ro.disconnect(); controls && controls.dispose();
    scene.traverse(n => { if (n.geometry) n.geometry.dispose(); const m = n.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { for (const k in x) if (x[k] && x[k].isTexture) x[k].dispose(); x.dispose(); }); });
    S.extra.forEach(x => x.dispose && x.dispose());
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  };
  return S;
}

function ground(scene, r = 6, shadow = true) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshStandardMaterial({ color: 0x103236, roughness: 1 }));
  disc.rotation.x = -Math.PI / 2; disc.receiveShadow = shadow; g.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.62, r * 0.64, 96), new THREE.MeshBasicMaterial({ color: COL.coral, transparent: true, opacity: 0.5 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; g.add(ring);
  const grid = new THREE.PolarGridHelper(r, 12, 6, 64, 0x1f4a4d, 0x1a3f42); grid.position.y = 0.003; g.add(grid);
  scene.add(g); return g;
}

async function robot(height = 2) {
  const g = await gltf('../models/robot.glb.js');
  const model = skClone(g.scene);
  model.traverse(n => { if (n.isMesh) { n.castShadow = true; n.frustumCulled = false; } });
  model.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(model, true); const s = height / (box.max.y - box.min.y);
  model.scale.setScalar(s); model.position.y = -box.min.y * s;
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(g.animations.map(c => [c.name, c]));
  const act = name => mixer.clipAction(clips[name]);
  return { model, mixer, clips, act };
}

// Suzanne, welded and smooth, plus simplified LODs
let suzP = null;
function suzanne() {
  return suzP || (suzP = (async () => {
    const g = await gltf('../models/suzanne.glb.js');
    let geo = null; g.scene.traverse(n => { if (n.isMesh && !geo) geo = n.geometry.clone(); });
    for (const k of Object.keys(geo.attributes)) if (k !== 'position') geo.deleteAttribute(k);
    geo = mergeVertices(geo, 1e-4); geo.computeVertexNormals(); geo.center();
    geo.computeBoundingSphere(); const s = 1 / geo.boundingSphere.radius; geo.scale(s, s, s); geo.computeBoundingSphere();
    const lods = [geo];
    try {
      const { MeshoptSimplifier: M } = await import('../vendor/meshopt_simplifier.module.js');
      await M.ready;
      const pos = geo.attributes.position.array; const idx = new Uint32Array(geo.index.array);
      for (const ratio of [0.35, 0.12, 0.035]) {
        const target = Math.max(36, Math.floor(idx.length * ratio / 3) * 3);
        const [out] = M.simplify(idx, pos, 3, target, 0.25);
        const ng = new THREE.BufferGeometry(); ng.setAttribute('position', geo.attributes.position); ng.setIndex(new THREE.BufferAttribute(out, 1));
        ng.computeVertexNormals(); lods.push(ng);
      }
    } catch (e) { console.warn('simplifier unavailable', e); while (lods.length < 4) lods.push(geo); }
    return lods;
  })());
}
const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

// ---------- HERO ----------
register('hero', el => {
  const S = stage(el, { pos: [3.2, 2.2, 5.4], target: [0, 1.05, 0], orbit: true, shadows: true, fov: 36 });
  S.controls.autoRotate = true; S.controls.autoRotateSpeed = 0.8;
  ground(S.scene, 3.2);
  // floating cubes for atmosphere
  const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshStandardMaterial({ color: COL.aqua, emissive: 0x0b3a36, roughness: 0.5 }), 60);
  const m4 = new THREE.Matrix4(), seeds = [];
  for (let i = 0; i < 60; i++) seeds.push([Math.random() * Math.PI * 2, 3.4 + Math.random() * 3, Math.random() * 3.5, Math.random() * 10]);
  S.scene.add(cubes);
  S.scene.fog = new THREE.Fog(BG, 8, 16);
  const ctrl = $('#heroCtrl'); let R = null, base = 'Idle', cur = null;
  const play = (name, once) => {
    if (!R) return; const a = R.act(name);
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true;
    if (cur && cur !== a) a.crossFadeFrom(cur, 0.3, false);
    a.play(); cur = a; if (!once) base = name;
  };
  const moves = [['Idle', 0], ['Walking', 0], ['Running', 0], ['Dance', 0], ['Wave', 1], ['Jump', 1], ['ThumbsUp', 1], ['Yes', 1]];
  const labels = { Walking: 'Walk', Running: 'Run', ThumbsUp: 'Thumbs up' };
  ctrl.innerHTML = moves.map(([n]) => `<button data-n="${n}"${n === 'Idle' ? ' class="on"' : ''}>${labels[n] || n}</button>`).join('');
  const onClick = e => { const b = e.target.closest('button'); if (!b) return; $$('button', ctrl).forEach(x => x.classList.toggle('on', x === b)); const m = moves.find(x => x[0] === b.dataset.n); play(m[0], m[1]); };
  ctrl.addEventListener('click', onClick);
  const ready = robot(2).then(r => {
    R = r; S.scene.add(r.model); play('Idle');
    r.mixer.addEventListener('finished', () => { play(base); $$('button', ctrl).forEach(x => x.classList.toggle('on', x.dataset.n === base)); });
  });
  return {
    ready,
    frame(dt, t) {
      R && R.mixer.update(dt);
      seeds.forEach((s, i) => { const a = s[0] + t * 0.05; m4.makeTranslation(Math.cos(a) * s[1], 0.4 + s[2] + Math.sin(t * 0.6 + s[3]) * 0.15, Math.sin(a) * s[1]); cubes.setMatrixAt(i, m4); });
      cubes.instanceMatrix.needsUpdate = true; S.render();
    },
    dispose() { ctrl.removeEventListener('click', onClick); ctrl.innerHTML = ''; S.dispose(); }
  };
}, { heavy: true });

// ---------- PIPELINE ----------
const PIPE = [
  ['Vertices', 'Vertex input', 'The model arrives as a list of points (vertices) with positions, normals and texture coordinates. The vertex shader moves each one from model space into the camera\'s view. Cost grows with vertex count.'],
  ['Triangles', 'Primitive assembly', 'Vertices are joined into triangles, three at a time. Triangles facing away from the camera are thrown out here (backface culling), along with any outside the screen.'],
  ['Pixels', 'Rasterization', 'Each triangle is converted into the screen pixels it covers, called fragments. Notice the blocky grid: the GPU only ever works in whole pixels. Many tiny triangles per pixel waste this stage.'],
  ['Shading', 'Fragment shading', 'A small program runs for every fragment to work out its colour from lights, materials and textures. This runs millions of times per frame, so expensive shaders and big transparent areas hurt most here.'],
  ['Final', 'Output and post', 'Depth testing keeps the nearest surface, transparent layers blend in, and post-processing (tone mapping, bloom, fog) finishes the image before it goes to the screen.']
];
const pipeState = { i: 0 };
{
  const segEl = $('#pipeSeg'); segEl.innerHTML = PIPE.map((p, i) => `<button data-i="${i}"${i ? '' : ' class="on"'}>${i + 1}. ${p[0]}</button>`).join('');
  const info = () => { const p = PIPE[pipeState.i]; $('#pipeInfo').innerHTML = `<h4>${pipeState.i + 1}. ${p[1]}</h4><p>${p[2]}</p>`; };
  seg('#pipeSeg', d => { pipeState.i = +d.i; info(); const st = document.querySelector('[data-demo=pipeline]'); st.classList.remove('swap'); void st.offsetWidth; st.classList.add('swap'); }); info();
}
register('pipeline', el => {
  const S = stage(el, { pos: [0, 0.3, 3.6], target: [0, 0, 0], orbit: true, fov: 38 });
  const H = hud(el);
  const root = new THREE.Group(); S.scene.add(root);
  const rt = new THREE.WebGLRenderTarget(64, 64, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); S.extra.push(rt);
  const quadScene = new THREE.Scene(); const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: rt.texture })); quadScene.add(quad);
  let objs = null;
  const ready = suzanne().then(([geo]) => {
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: COL.aqua, size: 0.025 }));
    const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: COL.aqua, wireframe: true, transparent: true, opacity: 0.75 }));
    const flatG = geo.toNonIndexed(); const n = flatG.attributes.position.count; const cols = new Float32Array(n * 3);
    const pal = [COL.coral, COL.sun, COL.aqua, COL.blue, 0xf2ead9].map(c => new THREE.Color(c));
    for (let i = 0; i < n; i += 3) { const c = pal[(Math.random() * 5) | 0]; for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (i + k) * 3); }
    flatG.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const raster = new THREE.Mesh(flatG, new THREE.MeshBasicMaterial({ vertexColors: true }));
    const shade = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.55 }));
    const final = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: COL.coral, roughness: 0.32, clearcoat: 0.8, sheen: 0.4, sheenColor: new THREE.Color(COL.sun) }));
    const back = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0e2c2f, side: THREE.BackSide }));
    objs = [pts, wire, raster, shade, [final, back]];
    objs.flat().forEach(o => root.add(o));
  });
  return {
    ready,
    frame(dt) {
      if (!objs) return;
      root.rotation.y += dt * 0.35;
      objs.forEach((o, i) => [o].flat().forEach(x => x.visible = i === pipeState.i));
      S.scene.fog = pipeState.i === 4 ? new THREE.Fog(0x0e2c2f, 3, 9) : null;
      const vcount = objs[0].geometry.attributes.position.count, tc = tris(objs[0].geometry);
      H.textContent = [`${vcount.toLocaleString()} vertices`, `${tc.toLocaleString()} triangles`, pipeState.i === 2 ? `drawn at ${Math.round(S.w / 8)}×${Math.round(S.h / 8)} px, zoomed` : ''][Math.min(pipeState.i, 2)] || `${tc.toLocaleString()} triangles shaded`;
      if (pipeState.i === 2) {
        const w = Math.max(8, Math.round(S.w / 8)), h = Math.max(8, Math.round(S.h / 8));
        if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
        S.controls.update(); S.renderer.setRenderTarget(rt); S.renderer.render(S.scene, S.camera); S.renderer.setRenderTarget(null);
        S.renderer.render(quadScene, quadCam);
      } else S.render();
    },
    dispose() { quad.geometry.dispose(); quad.material.dispose(); S.dispose(); }
  };
}, { heavy: true });

// ---------- DRAW CALLS ----------
const dcState = { mode: 'sep', n: 1500, v: 0 };
seg('#dcMode', d => { dcState.mode = d.m; dcState.v++; });
$('#dcCount').addEventListener('input', e => { dcState.n = +e.target.value; dcState.v++; });
register('drawcalls', el => {
  const S = stage(el, { pos: [0, 6, 22], target: [0, 0, 0], fov: 45 });
  const H = hud(el), H2 = hud(el, 'r');
  const box = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const pal = [COL.coral, COL.sun, COL.aqua, COL.blue];
  const mats = pal.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  let group = null, built = -1; const cpu = []; let cpuAvg = 0;
  const build = () => {
    if (group) { S.scene.remove(group); group.traverse(o => { if (o.geometry && o.geometry !== box) o.geometry.dispose(); if (o.material && !mats.includes(o.material)) o.material.dispose(); }); }
    group = new THREE.Group(); const n = dcState.n; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
    const xf = []; for (let i = 0; i < n; i++) { const r = 4 + Math.cbrt(Math.random()) * 7, a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1); p.set(r * Math.sin(b) * Math.cos(a), r * Math.cos(b) * 0.6, r * Math.sin(b) * Math.sin(a)); e.set(Math.random() * 3, Math.random() * 3, 0); q.setFromEuler(e); xf.push(new THREE.Matrix4().compose(p, q, sc)); }
    if (dcState.mode === 'sep') xf.forEach((x, i) => { const mesh = new THREE.Mesh(box, mats[i % 4]); mesh.matrixAutoUpdate = false; mesh.matrix.copy(x); group.add(mesh); });
    else if (dcState.mode === 'inst') { const im = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.6 }), n); const c = new THREE.Color(); xf.forEach((x, i) => { im.setMatrixAt(i, x); im.setColorAt(i, c.set(pal[i % 4])); }); group.add(im); }
    else { const parts = xf.map((x, i) => { const g = box.clone().applyMatrix4(x); const c = new THREE.Color(pal[i % 4]); const a = new Float32Array(g.attributes.position.count * 3); for (let k = 0; k < a.length; k += 3) a.set([c.r, c.g, c.b], k); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }); const mg = mergeGeometries(parts); parts.forEach(g => g.dispose()); group.add(new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))); }
    S.scene.add(group); built = dcState.v; cpu.length = 0;
  };
  return {
    frame(dt) {
      if (built !== dcState.v) build();
      group.rotation.y += dt * 0.25;
      const t0 = performance.now(); S.render(); const ms = performance.now() - t0;
      cpu.push(ms); if (cpu.length > 30) cpu.shift(); cpuAvg = cpu.reduce((a, b) => a + b, 0) / cpu.length;
      const calls = S.renderer.info.render.calls;
      H.textContent = `Draw calls: ${calls.toLocaleString()}\nObjects:    ${dcState.n.toLocaleString()}`;
      H2.textContent = `CPU submit: ${cpuAvg.toFixed(2)} ms\n${{ sep: 'one call per object', inst: 'one mesh, many transforms', merge: 'pre-merged into one mesh' }[dcState.mode]}`;
    },
    dispose() { box.dispose(); mats.forEach(m => m.dispose()); S.dispose(); }
  };
}, { heavy: true });

// ---------- CULLING ----------
const cullState = { fr: true, oc: false };
cullState.fr = toggle('#cullFr', v => cullState.fr = v);
cullState.oc = toggle('#cullOc', v => cullState.oc = v);
register('culling', el => {
  const S = stage(el, { lights: true, fov: 40 });
  const H = hud(el);
  const top = new THREE.OrthographicCamera(-16, 16, 16, -16, 0.1, 100); top.position.set(0, 40, 0); top.up.set(0, 0, -1); top.lookAt(0, 0, 0);
  const pcam = new THREE.PerspectiveCamera(55, 16 / 10, 0.5, 22); pcam.position.set(0, 1.4, 0);
  const helper = new THREE.CameraHelper(pcam); S.scene.add(helper);
  helper.setColors(new THREE.Color(COL.coral), new THREE.Color(COL.coral), new THREE.Color(COL.sun), new THREE.Color(COL.coral), new THREE.Color(COL.coral));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshStandardMaterial({ color: 0x0f2d31 })); floor.rotation.x = -Math.PI / 2; S.scene.add(floor);
  const grid = new THREE.GridHelper(34, 17, 0x1f4a4d, 0x173a3d); grid.position.y = 0.01; S.scene.add(grid);
  const walls = [[-6, 3, 6, 0.6], [5, -4, 0.6, 7], [-3, -8, 7, 0.6], [9, 7, 5, 0.6]].map(([x, z, w, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3, d), new THREE.MeshStandardMaterial({ color: 0xf2ead9, roughness: 0.9 })); m.position.set(x, 1.5, z); S.scene.add(m); return m; });
  const objs = []; const geoA = new THREE.CylinderGeometry(0.45, 0.45, 1.6, 12), geoB = new THREE.BoxGeometry(0.9, 0.9, 0.9);
  const mDraw = new THREE.MeshStandardMaterial({ color: COL.coral }), mFr = new THREE.MeshStandardMaterial({ color: 0x40585a }), mOc = new THREE.MeshStandardMaterial({ color: COL.blue });
  while (objs.length < 110) {
    const x = (Math.random() - 0.5) * 30, z = (Math.random() - 0.5) * 30; if (Math.hypot(x, z) < 2) continue;
    const g = Math.random() < 0.5 ? geoA : geoB; const m = new THREE.Mesh(g, mDraw); m.position.set(x, g === geoA ? 0.8 : 0.45, z);
    if (walls.some(w => new THREE.Box3().setFromObject(w).expandByScalar(0.6).containsPoint(m.position))) continue;
    S.scene.add(m); m.updateMatrixWorld(); m.userData.box = new THREE.Box3().setFromObject(m); objs.push(m);
  }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), ray = new THREE.Raycaster(), dir = new THREE.Vector3();
  let counts = { d: 0, f: 0, o: 0 };
  return {
    frame(dt, t) {
      const yaw = t * 0.25; pcam.position.set(Math.sin(t * 0.13) * 3, 1.4, Math.cos(t * 0.17) * 3); pcam.rotation.set(0, yaw, 0, 'YXZ'); pcam.updateMatrixWorld(); helper.update();
      pm.multiplyMatrices(pcam.projectionMatrix, pcam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
      counts = { d: 0, f: 0, o: 0 };
      for (const o of objs) {
        let st = 'd';
        if (cullState.fr && !fr.intersectsBox(o.userData.box)) st = 'f';
        else if (cullState.oc && fr.intersectsBox(o.userData.box)) {
          const dist = pcam.position.distanceTo(o.position); let hidden = true;
          for (const dy of [0.7, 0]) { dir.set(o.position.x - pcam.position.x, o.position.y + dy * 0.5 - pcam.position.y, o.position.z - pcam.position.z).normalize(); ray.set(pcam.position, dir); ray.far = dist; if (!ray.intersectObjects(walls, false).length) { hidden = false; break; } }
          if (hidden) st = 'o';
        }
        o.userData.st = st; o.material = st === 'd' ? mDraw : st === 'f' ? mFr : mOc; counts[st]++;
      }
      const r = S.renderer, w = S.w, h = S.h;
      // overhead view, fitted to the stage
      const asp = w / h, half = 16; if (asp > 1) { top.left = -half * asp; top.right = half * asp; top.top = half; top.bottom = -half; } else { top.left = -half; top.right = half; top.top = half / asp; top.bottom = -half / asp; } top.updateProjectionMatrix();
      r.setScissorTest(true); r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); helper.visible = true; objs.forEach(o => o.visible = true); r.render(S.scene, top);
      // player inset: only what would actually be drawn
      const iw = Math.round(Math.min(w * 0.42, 300)), ih = Math.round(iw * 0.62), m = 10;
      helper.visible = false; objs.forEach(o => o.visible = o.userData.st === 'd'); pcam.aspect = iw / ih; pcam.updateProjectionMatrix();
      r.setViewport(w - iw - m, m, iw, ih); r.setScissor(w - iw - m, m, iw, ih); r.setClearColor(0x16393c); r.clear(); r.render(S.scene, pcam); r.setClearColor(BG);
      r.setScissorTest(false); r.setViewport(0, 0, w, h);
      H.textContent = `Drawn:   ${counts.d} of ${objs.length}\nSkipped (outside view): ${counts.f}\nSkipped (behind walls): ${counts.o}`;
    },
    dispose() { helper.dispose(); S.dispose(); }
  };
}, { heavy: true });

// ---------- LOD ----------
const lodState = { color: true, wire: false, off: false, dist: 22, fly: true };
lodState.color = toggle('#lodColor', v => lodState.color = v);
lodState.wire = toggle('#lodWire', v => lodState.wire = v);
lodState.off = toggle('#lodOff', v => lodState.off = v);
lodState.fly = toggle('#lodFly', v => lodState.fly = v);
$('#lodDist').addEventListener('input', e => { lodState.dist = +e.target.value; lodState.fly = false; $('#lodFly').setAttribute('aria-pressed', 'false'); });
register('lod', el => {
  const S = stage(el, { fov: 45, far: 400 });
  const H = hud(el), H2 = hud(el, 'r');
  S.scene.fog = new THREE.Fog(BG, 60, 150);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 220), new THREE.MeshStandardMaterial({ color: 0x0f2d31 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1.1, -80); S.scene.add(floor);
  const LC = [COL.coral, COL.sun, COL.aqua, COL.blue, COL.grey];
  const ranges = [13, 24, 40, 62];
  let items = [], geos = null; const sand = new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.6 });
  const mats = LC.slice(0, 4).map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  const wire = LC.slice(0, 4).map(c => new THREE.MeshBasicMaterial({ color: c, wireframe: true }));
  const wireSand = new THREE.MeshBasicMaterial({ color: 0xe6dccb, wireframe: true });
  let imp = null;
  const ready = suzanne().then(lods => {
    geos = lods;
    // impostor: render the full model once into a small texture, then show it on a camera-facing card
    const rt = new THREE.WebGLRenderTarget(128, 128); S.extra.push(rt);
    const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xcfeee8, 0x20302c, 1.6)); const dl = new THREE.DirectionalLight(0xfff1dc, 2.4); dl.position.set(4, 8, 5); sc.add(dl);
    const m0 = new THREE.Mesh(lods[0], sand); sc.add(m0); const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 0.6, 4.2); cam.lookAt(0, 0, 0);
    S.renderer.setRenderTarget(rt); S.renderer.setClearColor(0x000000, 0); S.renderer.clear(); S.renderer.render(sc, cam); S.renderer.setRenderTarget(null); S.renderer.setClearColor(BG, 1);
    imp = { sand: new THREE.SpriteMaterial({ map: rt.texture, fog: true }), tint: new THREE.SpriteMaterial({ map: rt.texture, color: 0xb9c9c6, fog: true }) };
    for (let r = 0; r < 18; r++) for (let c = -3; c <= 3; c++) {
      const g = new THREE.Group(); g.position.set(c * 5 + (r % 2) * 1.2, 0, -r * 6);
      const meshes = lods.map(geo => new THREE.Mesh(geo, sand)); meshes.forEach(m => { m.rotation.y = 0.3; g.add(m); });
      const sp = new THREE.Sprite(imp.sand); sp.scale.set(2.25, 2.25, 1); g.add(sp); meshes.push(sp);
      S.scene.add(g); items.push({ g, meshes });
    }
  });
  const v = new THREE.Vector3();
  return {
    ready,
    frame(dt, t) {
      if (!geos) return;
      if (lodState.fly) { lodState.dist = 30 - Math.cos(t * 0.22) * 30; $('#lodDist').value = lodState.dist; }
      const back = lodState.dist * 0.55;
      S.camera.position.set(Math.sin(t * 0.1) * 2, 2.6 + back * 0.1, 4 + back); S.camera.lookAt(0, 0, -30);
      let drawn = 0, full = 0; const per = [0, 0, 0, 0, 0];
      for (const it of items) {
        const d = it.g.getWorldPosition(v).distanceTo(S.camera.position);
        let L = lodState.off ? 0 : ranges.findIndex(r => d < r); if (L < 0) L = 4;
        it.meshes.forEach((m, i) => {
          m.visible = i === L;
          if (i < 4) m.material = lodState.wire ? (lodState.color ? wire[i] : wireSand) : (lodState.color ? mats[i] : sand);
          else m.material = lodState.color ? imp.tint : imp.sand;
        });
        per[L]++; drawn += L < 4 ? tris(geos[L]) : 2; full += tris(geos[0]);
      }
      S.render();
      H.textContent = `Triangles drawn: ${Math.round(drawn).toLocaleString()}\nWithout LOD:     ${Math.round(full).toLocaleString()}\nSaved:           ${Math.round((1 - drawn / full) * 100)}%`;
      H2.textContent = geos.map((g, i) => `LOD${i} ${String(Math.round(tris(g))).padStart(5)} tris × ${per[i]}`).join('\n') + `\nCard     2 tris × ${per[4]}`;
    },
    dispose() { [sand, wireSand, ...mats, ...wire].forEach(m => m.dispose()); if (imp) { imp.sand.dispose(); imp.tint.dispose(); } S.dispose(); }
  };
}, { heavy: true });

// ---------- MIPMAPS ----------
const mipState = { on: true, chain: false, v: 0 };
mipState.on = toggle('#mipOn', v => { mipState.on = v; mipState.v++; $('#mipOn').textContent = v ? 'Mipmaps on' : 'Mipmaps off'; });
mipState.chain = toggle('#mipChain', v => { mipState.chain = v; mipState.v++; });
function checker(size, tint, cells = 8) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const s = size / cells;
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) { x.fillStyle = (i + j) % 2 ? (tint || '#f2ead9') : '#0b2124'; x.fillRect(i * s, j * s, Math.ceil(s), Math.ceil(s)); }
  return c;
}
register('mipmaps', el => {
  const S = stage(el, { fov: 55, pos: [0, 1.1, 4], target: [0, 0.4, -10], lights: false });
  const H = hud(el);
  const geo = new THREE.PlaneGeometry(30, 400); const mat = new THREE.MeshBasicMaterial();
  const plane = new THREE.Mesh(geo, mat); plane.rotation.x = -Math.PI / 2; plane.position.z = -190; S.scene.add(plane);
  let tex = null, built = -1;
  const build = () => {
    if (tex) tex.dispose();
    if (mipState.chain) {
      const tints = ['#ff6c4f', '#ffc857', '#6fd6c8', '#6aa7ff', '#c58bff', '#f2ead9', '#ff6c4f', '#ffc857', '#6fd6c8', '#6aa7ff'];
      const base = checker(256, tints[0], 8); tex = new THREE.Texture(base);
      tex.mipmaps = []; for (let s = 256, i = 0; s >= 1; s >>= 1, i++) tex.mipmaps.push(s === 256 ? base : checker(s, tints[i], Math.min(8, s)));
      tex.generateMipmaps = false; tex.minFilter = THREE.LinearMipmapLinearFilter;
    } else {
      tex = new THREE.CanvasTexture(checker(256, null, 8));
      tex.generateMipmaps = mipState.on; tex.minFilter = mipState.on ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    }
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(15, 200); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 1; tex.needsUpdate = true;
    mat.map = tex; mat.needsUpdate = true; built = mipState.v;
  };
  return {
    frame(dt, t) {
      if (built !== mipState.v) build();
      tex.offset.y = (t * 0.6) % 1; S.camera.position.x = Math.sin(t * 0.3) * 0.6; S.camera.lookAt(Math.sin(t * 0.21) * 1.5, 0.4, -10);
      S.render();
      H.textContent = mipState.chain ? 'Colour = mip level read:\ncoral 256px · sun 128 · aqua 64 · blue 32 · violet 16 …' : mipState.on ? 'Mipmaps ON: distant floor blends to smooth grey' : 'Mipmaps OFF: distant texels alias and sparkle';
    },
    dispose() { tex && tex.dispose(); S.dispose(); }
  };
}, { heavy: true });

// ---------- ANIMATION BLEND ----------
const animState = { blend: 0, bones: true, skin: true };
$('#animBlend').addEventListener('input', e => animState.blend = e.target.value / 100);
animState.bones = toggle('#animBones', v => animState.bones = v);
animState.skin = toggle('#animSkin', v => animState.skin = v);
// The robot's rig also holds IK helpers (a root at the floor, foot targets and knee pole targets).
// Drawing every parent link makes a tangle, so draw only the body's bones, and join each shin to its foot.
const HELPERS = new Set(['Bone', 'PoleTargetL', 'PoleTargetR']);
register('anim', el => {
  const S = stage(el, { pos: [1.6, 1.5, 4.4], target: [0, 0.95, 0], orbit: true, shadows: true, fov: 38 });
  const H = hud(el); ground(S.scene, 3);
  let R = null, walk, run, mats = [], pairs = [], joints = [], sticks, dots;
  const up = new THREE.Vector3(0, 1, 0), pa = new THREE.Vector3(), pb = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
  const ready = robot(2).then(r => {
    R = r; S.scene.add(r.model);
    walk = r.act('Walking'); run = r.act('Running'); walk.play(); run.play();
    // own copies of the materials so the skin can turn see-through here without affecting other demos
    r.model.traverse(n => { if (n.isMesh) { n.material = n.material.clone(); n.material.transparent = true; mats.push(n.material); } });
    const bones = []; r.model.traverse(n => { if (n.isBone && !HELPERS.has(n.name)) bones.push(n); });
    const byName = Object.fromEntries(bones.map(b => [b.name, b]));
    for (const b of bones) if (b.parent && b.parent.isBone && !HELPERS.has(b.parent.name) && !b.name.startsWith('Foot')) pairs.push([b.parent, b]);
    if (byName.LowerLegL && byName.FootL) pairs.push([byName.LowerLegL, byName.FootL]);
    if (byName.LowerLegR && byName.FootR) pairs.push([byName.LowerLegR, byName.FootR]);
    joints = bones;
    const top = { depthTest: false, transparent: true };
    sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 1, 1, 6), new THREE.MeshBasicMaterial({ color: COL.sun, ...top }), pairs.length);
    dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: COL.coral, ...top }), joints.length);
    sticks.renderOrder = 10; dots.renderOrder = 11; sticks.frustumCulled = dots.frustumCulled = false;
    S.scene.add(sticks, dots);
  });
  return {
    ready,
    frame(dt) {
      if (!R) return;
      const b = animState.blend; walk.setEffectiveWeight(1 - b); run.setEffectiveWeight(b);
      // keep the two cycles in step so feet don't skid while blending
      const wl = walk.getClip().duration, rl = run.getClip().duration, cyc = wl + (rl - wl) * b;
      walk.setEffectiveTimeScale(wl / cyc); run.setEffectiveTimeScale(rl / cyc);
      R.mixer.update(dt); R.model.updateMatrixWorld(true);
      const xray = animState.bones && animState.skin;
      mats.forEach(m => { m.opacity = xray ? 0.28 : 1; m.depthWrite = !xray; m.visible = animState.skin; });
      sticks.visible = dots.visible = animState.bones;
      if (animState.bones) {
        pairs.forEach(([a, c], i) => {
          a.getWorldPosition(pa); c.getWorldPosition(pb); dir.subVectors(pb, pa); const len = dir.length();
          if (len < 1e-4) { m4.makeScale(0, 0, 0); sticks.setMatrixAt(i, m4); return; }
          mid.addVectors(pa, pb).multiplyScalar(0.5); q.setFromUnitVectors(up, dir.divideScalar(len));
          const w = Math.min(0.035, len * 0.18); sc.set(w, len, w); m4.compose(mid, q, sc); sticks.setMatrixAt(i, m4);
        });
        joints.forEach((j, i) => { j.getWorldPosition(pa); const r = /Middle|Index|Ring|Thumb/.test(j.name) ? 0.018 : 0.035; m4.compose(pa, q.identity(), sc.set(r, r, r)); dots.setMatrixAt(i, m4); });
        sticks.instanceMatrix.needsUpdate = true; dots.instanceMatrix.needsUpdate = true;
      }
      S.render();
      H.textContent = `Bones: ${joints.length} (+3 IK helpers hidden)\nWalk ${Math.round((1 - b) * 100)}% · Run ${Math.round(b * 100)}%`;
    },
    dispose() { mats.forEach(m => m.dispose()); S.dispose(); }
  };
}, { heavy: true });

// ---------- STATE MACHINE ----------
const FSM = {
  Idle: { walk: 'Walk', run: 'Run', jump: 'Jump', dance: 'Dance', hit: 'Dead' },
  Walk: { run: 'Run', stop: 'Idle', jump: 'Jump', hit: 'Dead' },
  Run: { walk: 'Walk', stop: 'Idle', jump: 'Jump', hit: 'Dead' },
  Jump: {},
  Dance: { stop: 'Idle', hit: 'Dead' },
  Dead: { revive: 'Idle' }
};
const WHY = { Jump: 'already in the air', Dance: 'stop dancing first', Dead: 'the robot is knocked out' };
const CLIP = { Idle: 'Idle', Walk: 'Walking', Run: 'Running', Jump: 'Jump', Dance: 'Dance', Dead: 'Death' };
const INPUTS = [['walk', 'Walk'], ['run', 'Run'], ['stop', 'Stop'], ['jump', 'Jump'], ['dance', 'Dance'], ['hit', 'Knock out'], ['revive', 'Revive']];
const fsmBus = { send: null };
$('#fsmBtns').innerHTML = INPUTS.map(([k, l]) => `<button data-k="${k}">${l}</button>`).join('');
$('#fsmBtns').addEventListener('click', e => { const b = e.target.closest('button'); if (b && fsmBus.send) fsmBus.send(b.dataset.k); });
register('fsm', el => {
  const S = stage(el, { pos: [2.6, 1.7, 4.6], target: [0.6, 1, 0], orbit: true, shadows: true, fov: 38 });
  ground(S.scene, 3);
  const pos = { Idle: [70, 30], Walk: [30, 95], Run: [110, 95], Jump: [70, 160], Dance: [160, 30], Dead: [160, 160] };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 200 190');
  Object.assign(svg.style, { position: 'absolute', left: '8px', top: '8px', width: 'min(42%,230px)', height: 'auto', pointerEvents: 'none' });
  const edges = []; for (const [a, t] of Object.entries(FSM)) for (const b of Object.values(t)) edges.push([a, b]);
  edges.push(['Jump', 'Idle']);
  svg.innerHTML = edges.map(([a, b]) => `<line data-e="${a}-${b}" x1="${pos[a][0]}" y1="${pos[a][1]}" x2="${pos[b][0]}" y2="${pos[b][1]}" stroke="#2c5a5c" stroke-width="1.5"/>`).join('') +
    Object.entries(pos).map(([k, [x, y]]) => `<g data-s="${k}"><rect x="${x - 26}" y="${y - 12}" width="52" height="24" rx="12" fill="#12363a" stroke="#2c5a5c"/><text x="${x}" y="${y + 4}" fill="#e9f2ef" font-size="11" font-family="Archivo" font-weight="700" text-anchor="middle">${k}</text></g>`).join('');
  el.appendChild(svg);
  let R = null, state = 'Idle', prevGround = 'Idle', cur = null, flash = 0;
  const log = $('#fsmLog');
  const paint = (from) => {
    svg.querySelectorAll('g').forEach(g => { const on = g.dataset.s === state; g.querySelector('rect').setAttribute('fill', on ? '#ff6c4f' : '#12363a'); g.querySelector('rect').setAttribute('stroke', on ? '#ff6c4f' : '#2c5a5c'); });
    svg.querySelectorAll('line').forEach(l => { const [a, b] = l.dataset.e.split('-'); const hot = from && a === from && b === state; const out = a === state; l.setAttribute('stroke', hot ? '#ffc857' : out ? '#6fd6c8' : '#2c5a5c'); l.setAttribute('stroke-width', hot ? 3 : out ? 2 : 1.2); });
    $$('#fsmBtns button').forEach(b => b.style.opacity = FSM[state][b.dataset.k] ? 1 : 0.45);
  };
  const enter = (next, from) => {
    if (next === 'Jump' && from !== 'Jump') prevGround = ['Walk', 'Run'].includes(from) ? from : 'Idle';
    state = next; const a = R.act(CLIP[next]);
    const once = next === 'Jump' || next === 'Dead';
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = true;
    if (cur && cur !== a) a.crossFadeFrom(cur, 0.25, false); a.play(); cur = a; paint(from);
  };
  fsmBus.send = k => {
    if (!R) return; const next = FSM[state][k];
    const label = INPUTS.find(i => i[0] === k)[1];
    if (!next) { log.textContent = `"${label}" ignored in ${state}${WHY[state] ? ': ' + WHY[state] : ''}.`; flash = 0.4; return; }
    log.textContent = `${state} → ${next} (input: ${label})`; enter(next, state);
  };
  const ready = robot(2).then(r => {
    R = r; r.model.position.x = 0.9; S.scene.add(r.model); enter('Idle');
    r.mixer.addEventListener('finished', () => { if (state === 'Jump') { log.textContent = `Jump finished → back to ${prevGround} (it remembered the previous state)`; enter(prevGround, 'Jump'); } });
  });
  return {
    ready,
    frame(dt) { R && R.mixer.update(dt); if (flash > 0) { flash -= dt; svg.style.filter = flash > 0 ? 'drop-shadow(0 0 6px #ff6c4f)' : ''; } S.render(); },
    dispose() { fsmBus.send = null; svg.remove(); S.dispose(); }
  };
}, { heavy: true });

// ---------- MATERIALS: baked detail ----------
const detState = { mode: 'baked', wire: false };
seg('#detMode', d => detState.mode = d.m);
detState.wire = toggle('#detWire', v => detState.wire = v);
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t, h = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1;
}
function fbm(x, y, z, oct, f) { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s; }
const lowH = (x, y, z) => 0.2 * fbm(x, y, z, 2, 1.5);
const highH = (x, y, z) => 0.075 * fbm(x + 7.1, y + 3.3, z + 1.7, 5, 6) + 0.025 * Math.abs(fbm(x, y, z, 3, 22));
function rock(ws, hs, withHigh) {
  const g = new THREE.SphereGeometry(1, ws, hs); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const r = 1 + lowH(x, y, z) + (withHigh ? highH(x, y, z) : 0); p.setXYZ(i, x * r, y * r * 0.8, z * r); }
  g.computeVertexNormals(); return g;
}
function bakeHeight(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const img = x.createImageData(W, H);
  for (let j = 0; j < H; j++) { const th = (j + 0.5) / H * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let i = 0; i < W; i++) { const ph = (i + 0.5) / W * Math.PI * 2; const px = -Math.cos(ph) * st, pz = Math.sin(ph) * st;
      const v = Math.max(0, Math.min(255, 128 + highH(px, ct, pz) * 1400)) | 0; const k = (j * W + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255; } }
  x.putImageData(img, 0, 0); return c;
}
register('detail', el => {
  const S = stage(el, { pos: [0, 0.5, 3.4], target: [0, 0, 0], orbit: true, fov: 38, lights: false });
  const H = hud(el);
  S.scene.add(new THREE.HemisphereLight(0xcfeee8, 0x1a2624, 0.5));
  const key = new THREE.DirectionalLight(0xfff1dc, 3.2); key.position.set(-3, 1.2, 2); S.scene.add(key);
  const rim = new THREE.DirectionalLight(0x6fd6c8, 1.2); rim.position.set(3, 2, -3); S.scene.add(rim);
  const group = new THREE.Group(); S.scene.add(group);
  let meshes = null;
  const ready = new Promise(res => setTimeout(res, 30)).then(() => {
    const hi = rock(300, 150, true), lo = rock(26, 13, false);
    const tex = new THREE.CanvasTexture(bakeHeight(768, 384)); tex.wrapS = THREE.RepeatWrapping;
    const base = { color: 0xbfb29d, roughness: 0.85 };
    const wire = new THREE.MeshBasicMaterial({ color: COL.aqua, wireframe: true });
    meshes = {
      high: new THREE.Mesh(hi, new THREE.MeshStandardMaterial(base)),
      low: new THREE.Mesh(lo, new THREE.MeshStandardMaterial(base)),
      baked: new THREE.Mesh(lo, new THREE.MeshStandardMaterial({ ...base, bumpMap: tex, bumpScale: 6 })),
      wire
    };
    ['high', 'low', 'baked'].forEach(k => group.add(meshes[k]));
  });
  return {
    ready,
    frame(dt) {
      if (!meshes) return; group.rotation.y += dt * 0.25;
      for (const k of ['high', 'low', 'baked']) { meshes[k].visible = k === detState.mode; meshes[k].material.wireframe = detState.wire; }
      const g = meshes[detState.mode].geometry;
      H.textContent = `${Math.round(tris(g)).toLocaleString()} triangles${detState.mode === 'baked' ? '\n+ one 768×384 detail texture' : ''}`;
      S.render();
    },
    dispose() { S.dispose(); }
  };
}, { heavy: true });

// ---------- SHADOWS ----------
const shState = { size: 512, soft: false, move: true, v: 0 };
$('#shSize').addEventListener('input', e => { shState.size = 2 ** +e.target.value; shState.v++; });
shState.soft = toggle('#shSoft', v => { shState.soft = v; shState.v++; });
shState.move = toggle('#shMove', v => shState.move = v);
register('shadows', el => {
  const S = stage(el, { pos: [5.5, 4.2, 6.5], target: [0, 0.8, 0], orbit: true, fov: 40, lights: false });
  const H = hud(el);
  S.renderer.shadowMap.enabled = true;
  S.scene.add(new THREE.HemisphereLight(0xcfeee8, 0x20302c, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.8); sun.castShadow = true; S.scene.add(sun); S.scene.add(sun.target);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -9; sc.right = sc.top = 9; sc.near = 0.5; sc.far = 40; sun.shadow.bias = -0.0008;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshStandardMaterial({ color: 0x163a3d, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.scene.add(floor);
  const mat = new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.8 });
  [[-2.6, -1.2, 0.35, 2.6], [2.4, -1.8, 0.3, 1.8], [-1.6, 2.2, 0.25, 3.2], [2.8, 1.6, 0.45, 1.2]].forEach(([x, z, r, h]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; S.scene.add(m); });
  const fence = new THREE.Group(); for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), mat); b.position.set(-2 + i * 0.5, 0.55, -3.4); b.castShadow = true; fence.add(b); } const rail = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.08, 0.08), mat); rail.position.set(0, 0.9, -3.4); rail.castShadow = true; fence.add(rail); S.scene.add(fence);
  let R = null, built = -1, ang = 0.8;
  const ready = robot(1.8).then(r => { R = r; S.scene.add(r.model); r.act('Idle').play(); });
  return {
    ready,
    frame(dt) {
      if (built !== shState.v) {
        sun.shadow.mapSize.set(shState.size, shState.size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
        S.renderer.shadowMap.type = shState.soft ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap; sun.shadow.radius = shState.soft ? 3 : 1;
        S.scene.traverse(n => { if (n.material) n.material.needsUpdate = true; }); built = shState.v;
      }
      if (shState.move) ang += dt * 0.3;
      sun.position.set(Math.cos(ang) * 8, 7, Math.sin(ang) * 8);
      R && R.mixer.update(dt); S.render();
      const mb = shState.size * shState.size * 4 / 1048576;
      H.textContent = `Shadow map ${shState.size}×${shState.size}\n${mb < 1 ? (mb * 1024).toFixed(0) + ' KB' : mb.toFixed(1) + ' MB'} of depth, redrawn every frame`;
    },
    dispose() { S.dispose(); }
  };
}, { heavy: true });
