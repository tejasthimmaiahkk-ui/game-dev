import { register, canvas2d, hud, seg, toggle, $, $$, C, rnd } from './core.js';

const font = (s, w = 600) => `${w} ${s}px Archivo, system-ui, sans-serif`;
function rr(x, ctx, a, b, w, h, r) { ctx.beginPath(); ctx.roundRect(a, b, w, h, r); x && ctx.fill(); }

// ---------- GAME LOOP ----------
const loopState = { mode: 'var', fps: 60, hitch: 0 };
seg('#loopMode', d => loopState.mode = d.m);
$('#loopFps').addEventListener('input', e => loopState.fps = +e.target.value);
$('#loopHitch').addEventListener('click', () => loopState.hitch = 0.3);
register('loop', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  const R = 9, WALL = 8, H60 = 1 / 60;
  const mk = () => ({ x: 0.15, v: 1, px: 0.15, prev: 0.15, acc: 0, trail: [], escaped: 0, out: 0 });
  const balls = { var: mk(), fix: mk(), interp: mk() };
  let acc = 0;
  const step = (b, dt, W) => {
    const wx = 0.62; b.prev = b.x; b.x += b.v * 0.9 * dt;
    const px = b.x * W, wpx = wx * W, before = b.prev * W;
    if (px < R) { b.x = R / W; b.v = 1; }
    if (px > W - R) { b.x = (W - R) / W; b.v = -1; }
    if (Math.abs(px - wpx) < R + WALL / 2) { b.v = px < wpx ? -1 : 1; b.x = (wpx + b.v * (R + WALL / 2 + 0.5)) / W; }
    else if ((before - wpx) * (px - wpx) < 0) { b.escaped++; b.out = 1.4; }
  };
  return {
    frame(dt) {
      const W = K.w, Ht = K.h;
      acc += dt; const fdt = 1 / loopState.fps;
      if (acc >= fdt) {
        let frameDt = acc; acc = 0;
        if (loopState.hitch) { frameDt += loopState.hitch; loopState.hitch = 0; }
        step(balls.var, frameDt, W);
        for (const k of ['fix', 'interp']) { const b = balls[k]; b.acc += frameDt; let n = 0; while (b.acc >= H60 && n++ < 30) { step(b, H60, W); b.acc -= H60; } }
        for (const [k, b] of Object.entries(balls)) {
          if (b.out > 0) { b.out -= frameDt; if (b.out <= 0) { b.x = b.prev = 0.15; b.v = 1; } }
          b.px = k === 'interp' ? b.prev + (b.x - b.prev) * (b.acc / H60) : b.x;
          b.trail.push(b.px); if (b.trail.length > 14) b.trail.shift();
        }
      }
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      const lanes = [['var', 'Variable step'], ['fix', 'Fixed step'], ['interp', 'Fixed + interpolation']];
      const lh = Ht / 3;
      lanes.forEach(([k, label], i) => {
        const y = lh * i + lh / 2, b = balls[k], on = loopState.mode === k;
        ctx.fillStyle = on ? '#12363a' : '#0c2427'; ctx.fillRect(0, lh * i + 3, W, lh - 6);
        ctx.fillStyle = on ? C.ink : C.mute; ctx.font = font(13); ctx.fillText(label + (b.escaped ? `  ·  tunnelled ${b.escaped}×` : ''), 12, lh * i + 22);
        ctx.fillStyle = '#f2ead9'; ctx.fillRect(0.62 * W - WALL / 2, y - lh * 0.3, WALL, lh * 0.6);
        b.trail.forEach((p, j) => { ctx.globalAlpha = (j + 1) / b.trail.length * 0.35; ctx.fillStyle = on ? C.coral : C.aqua; ctx.beginPath(); ctx.arc(p * W, y + 6, R * 0.6, 0, 7); ctx.fill(); });
        ctx.globalAlpha = 1; ctx.fillStyle = b.out > 0 ? C.sun : (on ? C.coral : C.aqua); ctx.beginPath(); ctx.arc(b.px * W, y + 6, R, 0, 7); ctx.fill();
      });
      H.textContent = `Screen: ${loopState.fps} FPS\nSimulation: ${loopState.mode === 'var' ? 'one step per frame' : '60 steps/s'}`;
    },
    dispose() { K.dispose(); }
  };
});

// ---------- SPATIAL PARTITION ----------
const spState = { mode: 'grid', n: 300 };
seg('#spMode', d => spState.mode = d.m);
$('#spCount').addEventListener('input', e => spState.n = +e.target.value);
register('spatial', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el);
  const R = 5; let dots = []; const probe = { x: 0.5, y: 0.5, on: false };
  const onMove = e => { const r = K.c.getBoundingClientRect(); probe.x = (e.clientX - r.left) / r.width; probe.y = (e.clientY - r.top) / r.height; probe.on = true; };
  K.c.addEventListener('pointermove', onMove); K.c.addEventListener('pointerdown', onMove);
  const sync = () => { while (dots.length < spState.n) dots.push({ x: Math.random(), y: Math.random(), vx: rnd(-1, 1) * 0.06, vy: rnd(-1, 1) * 0.06, hit: false }); dots.length = spState.n; };
  function quad(x, y, w, h, items, depth, rects, cb) {
    rects.push([x, y, w, h]);
    if (items.length <= 6 || depth > 7) { cb(items); return; }
    const hw = w / 2, hh = h / 2;
    for (const [qx, qy] of [[x, y], [x + hw, y], [x, y + hh], [x + hw, y + hh]]) {
      const sub = items.filter(d => d.px >= qx - R && d.px < qx + hw + R && d.py >= qy - R && d.py < qy + hh + R);
      if (sub.length) quad(qx, qy, hw, hh, sub, depth + 1, rects, cb);
    }
  }
  return {
    frame(dt, t) {
      sync(); const W = K.w, Ht = K.h;
      if (!probe.on) { probe.x = 0.5 + Math.cos(t * 0.4) * 0.3; probe.y = 0.5 + Math.sin(t * 0.55) * 0.3; }
      for (const d of dots) { d.x += d.vx * dt; d.y += d.vy * dt; if (d.x < 0 || d.x > 1) d.vx *= -1; if (d.y < 0 || d.y > 1) d.vy *= -1; d.x = Math.min(1, Math.max(0, d.x)); d.y = Math.min(1, Math.max(0, d.y)); d.px = d.x * W; d.py = d.y * Ht; d.hit = false; }
      let checks = 0; const pairs = new Set(); const rects = []; let cell = 0;
      const test = (a, b) => { checks++; if ((a.px - b.px) ** 2 + (a.py - b.py) ** 2 < (2 * R) ** 2) { a.hit = b.hit = true; } };
      if (spState.mode === 'brute') { for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) test(dots[i], dots[j]); }
      else if (spState.mode === 'grid') {
        cell = Math.max(24, Math.sqrt(W * Ht / dots.length) * 1.6); const m = new Map();
        dots.forEach((d, i) => { d.i = i; const k = ((d.px / cell) | 0) + ',' + ((d.py / cell) | 0); (m.get(k) || m.set(k, []).get(k)).push(d); });
        for (const d of dots) { const cx = (d.px / cell) | 0, cy = (d.py / cell) | 0; for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const l = m.get((cx + ox) + ',' + (cy + oy)); if (l) for (const e of l) if (e.i > d.i) test(d, e); } }
      } else {
        dots.forEach((d, i) => d.i = i);
        quad(0, 0, W, Ht, dots, 0, rects, items => { for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], b = items[j]; const k = a.i < b.i ? a.i * 100000 + b.i : b.i * 100000 + a.i; if (!pairs.has(k)) { pairs.add(k); test(a, b); } } });
      }
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      ctx.strokeStyle = '#1d4044'; ctx.lineWidth = 1;
      if (spState.mode === 'grid') { ctx.beginPath(); for (let x = cell; x < W; x += cell) { ctx.moveTo(x, 0); ctx.lineTo(x, Ht); } for (let y = cell; y < Ht; y += cell) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke(); }
      if (spState.mode === 'quad') rects.forEach(r => ctx.strokeRect(r[0], r[1], r[2], r[3]));
      // probe: show which objects it would have to test
      const px = probe.x * W, py = probe.y * Ht; let cand = [];
      if (spState.mode === 'brute') cand = dots;
      else if (spState.mode === 'grid') { const cx = (px / cell) | 0, cy = (py / cell) | 0; cand = dots.filter(d => Math.abs(((d.px / cell) | 0) - cx) <= 1 && Math.abs(((d.py / cell) | 0) - cy) <= 1); ctx.fillStyle = '#ffc85718'; ctx.fillRect((cx - 1) * cell, (cy - 1) * cell, cell * 3, cell * 3); }
      else { let best = null; for (const r of rects) if (px >= r[0] && px < r[0] + r[2] && py >= r[1] && py < r[1] + r[3] && (!best || r[2] < best[2])) best = r; if (best) { ctx.fillStyle = '#ffc85718'; ctx.fillRect(...best); cand = dots.filter(d => d.px >= best[0] - R && d.px < best[0] + best[2] + R && d.py >= best[1] - R && d.py < best[1] + best[3] + R); } }
      ctx.strokeStyle = '#ffc85755'; ctx.beginPath(); for (const d of cand.slice(0, 400)) { ctx.moveTo(px, py); ctx.lineTo(d.px, d.py); } ctx.stroke();
      for (const d of dots) { ctx.fillStyle = d.hit ? C.coral : C.aqua; ctx.beginPath(); ctx.arc(d.px, d.py, R, 0, 7); ctx.fill(); }
      ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
      const brute = dots.length * (dots.length - 1) / 2;
      H.textContent = `Pair checks this frame: ${checks.toLocaleString()}\nChecking every pair:   ${brute.toLocaleString()}\nYellow dot tests ${cand.length} neighbours`;
    },
    dispose() { K.c.removeEventListener('pointermove', onMove); K.dispose(); }
  };
});

// ---------- OBJECT POOL ----------
const poolState = { mode: 'alloc', fire: true };
seg('#poolMode', d => poolState.mode = d.m);
poolState.fire = toggle('#poolFire', v => poolState.fire = v);
register('pool', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  const N = 32; const slots = Array.from({ length: N }, () => ({ on: false, x: 0, y: 0, v: 0 }));
  let heap = 0, stall = 0, cool = 0, gcCount = 0; const times = []; const live = [];
  const onTap = () => { cool = -1; };
  K.c.addEventListener('pointerdown', onTap);
  return {
    frame(dt, t) {
      const W = K.w, Ht = K.h; let ft = dt * 1000;
      if (stall > 0) { stall -= dt; ft = 16.7 + 95; }
      else {
        cool -= dt;
        if ((poolState.fire && cool <= 0) || cool < -0.5) {
          cool = 0.09; const y = 0.5 + Math.sin(t * 3) * 0.18;
          if (poolState.mode === 'pool') { const s = slots.find(s => !s.on); if (s) Object.assign(s, { on: true, x: 0.08, y, v: rnd(0.5, 0.8) }); }
          else { live.push({ x: 0.08, y, v: rnd(0.5, 0.8) }); heap += 6; }
        }
        for (const s of slots) if (s.on) { s.x += s.v * dt; if (s.x > 1) s.on = false; }
        for (let i = live.length - 1; i >= 0; i--) { live[i].x += live[i].v * dt; if (live[i].x > 1) { live.splice(i, 1); } }
        if (poolState.mode === 'alloc') { heap += dt * 8; if (heap > 100) { heap = 8; stall = 0.11; gcCount++; } } else heap = Math.max(4, heap - dt * 60);
        ft = 16.7 + rnd(-1.2, 1.2) + (poolState.mode === 'alloc' ? 1.6 : 0);
      }
      times.push(ft); if (times.length > 140) times.shift();
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      // slots
      const sw = Math.min(22, (W - 40) / N - 3), y0 = 34;
      ctx.font = font(12); ctx.fillStyle = C.mute;
      ctx.fillText(poolState.mode === 'pool' ? 'Pool: 32 bullets made at load, reused' : 'No pool: each shot allocates, each hit leaves garbage', 14, 22);
      if (poolState.mode === 'pool') slots.forEach((s, i) => { ctx.fillStyle = s.on ? C.coral : '#1d4044'; rr(1, ctx, 14 + i * (sw + 3), y0, sw, 14, 3); });
      else { ctx.fillStyle = '#1d4044'; rr(1, ctx, 14, y0, W * 0.45, 14, 4); ctx.fillStyle = heap > 80 ? C.coral : C.sun; rr(1, ctx, 14, y0, W * 0.45 * Math.min(1, heap / 100), 14, 4); ctx.fillStyle = C.bg; ctx.font = font(11, 700); ctx.fillText('garbage on the heap', 20, y0 + 11); }
      // arena
      const top = y0 + 28, ah = Ht * 0.52 - top;
      ctx.fillStyle = '#0c2427'; ctx.fillRect(0, top, W, ah);
      ctx.fillStyle = C.aqua; rr(1, ctx, 10, top + ah / 2 - 10, 24, 20, 5);
      const draw = b => { ctx.fillStyle = C.coral; ctx.beginPath(); ctx.ellipse(b.x * W, top + b.y * ah, 9, 3.5, 0, 0, 7); ctx.fill(); };
      slots.filter(s => s.on).forEach(draw); live.forEach(draw);
      if (stall > 0) { ctx.fillStyle = '#ff6c4f33'; ctx.fillRect(0, top, W, ah); ctx.fillStyle = C.ink; ctx.font = font(18, 700); ctx.textAlign = 'center'; ctx.fillText('Garbage collection pause: frame frozen', W / 2, top + ah / 2 + 6); ctx.textAlign = 'left'; }
      // frame-time graph
      const gy = Ht * 0.58, gh = Ht - gy - 14, sx = W / 140, mx = 130;
      ctx.strokeStyle = '#2c5a5c'; ctx.setLineDash([4, 4]); ctx.beginPath(); const ly = gy + gh - 16.7 / mx * gh; ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.mute; ctx.font = font(11); ctx.fillText('16.7 ms', 6, ly - 4);
      ctx.strokeStyle = C.sun; ctx.lineWidth = 2; ctx.beginPath(); times.forEach((v, i) => { const y = gy + gh - Math.min(v, mx) / mx * gh; i ? ctx.lineTo(i * sx, y) : ctx.moveTo(0, y); }); ctx.stroke(); ctx.lineWidth = 1;
      H.textContent = `${poolState.mode === 'pool' ? 'Allocations in combat: 0' : 'Allocations: one per shot'}\nGC pauses: ${gcCount}`;
    },
    dispose() { K.c.removeEventListener('pointerdown', onTap); K.dispose(); }
  };
});

// ---------- OVERDRAW ----------
const odState = { view: true, n: 140, size: 60 };
odState.view = toggle('#odView', v => odState.view = v);
$('#odCount').addEventListener('input', e => odState.n = +e.target.value);
$('#odSize').addEventListener('input', e => odState.size = +e.target.value);
register('overdraw', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el);
  const ps = [];
  const heat = ['#0a2a2c', '#1d5e5a', '#3f9d7f', '#a7c957', '#ffc857', '#ff9f43', '#ff6c4f', '#ff3d6e', '#ffffff'];
  return {
    frame(dt, t) {
      const W = K.w, Ht = K.h;
      while (ps.length < odState.n) ps.push({ x: rnd(0.35, 0.65), y: rnd(0.2, 1.1), s: rnd(0.6, 1.2), v: rnd(0.06, 0.16), w: rnd(0, 6) });
      ps.length = odState.n;
      for (const p of ps) { p.y -= p.v * dt; p.x += Math.sin(t + p.w) * 0.02 * dt; if (p.y < -0.1) { p.y = rnd(1, 1.15); p.x = rnd(0.35, 0.65); } }
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      // count layers on a coarse grid of sample pixels
      const gx = 48, gy = 30; let total = 0, maxL = 0; const cnt = new Uint16Array(gx * gy);
      for (const p of ps) { const r = odState.size * p.s * (1.2 - p.y * 0.4), cx = p.x * W, cy = p.y * Ht;
        const x0 = Math.max(0, Math.floor((cx - r) / W * gx)), x1 = Math.min(gx - 1, Math.floor((cx + r) / W * gx)), y0 = Math.max(0, Math.floor((cy - r) / Ht * gy)), y1 = Math.min(gy - 1, Math.floor((cy + r) / Ht * gy));
        for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const sx = (i + 0.5) / gx * W, sy = (j + 0.5) / gy * Ht; if ((sx - cx) ** 2 + (sy - cy) ** 2 < r * r) cnt[j * gx + i]++; } }
      for (const c of cnt) { total += c; if (c > maxL) maxL = c; }
      if (odState.view) {
        const cw = W / gx, ch = Ht / gy;
        for (let i = 0; i < gx; i++) for (let j = 0; j < gy; j++) { const c = cnt[j * gx + i]; if (!c) continue; ctx.fillStyle = heat[Math.min(heat.length - 1, Math.ceil(c / 3))]; ctx.fillRect(i * cw, j * ch, cw + 0.5, ch + 0.5); }
        ctx.fillStyle = '#e9f2ef'; ctx.font = font(12);
        heat.forEach((h, i) => { ctx.fillStyle = h; ctx.fillRect(W - 24 - (heat.length - i) * 18, Ht - 28, 16, 12); }); ctx.fillStyle = C.mute; ctx.fillText('1 layer', W - 24 - heat.length * 18, Ht - 34); ctx.fillText('24+', W - 40, Ht - 34);
      } else {
        for (const p of ps) { const r = odState.size * p.s * (1.2 - p.y * 0.4); const g = ctx.createRadialGradient(p.x * W, p.y * Ht, 0, p.x * W, p.y * Ht, r); g.addColorStop(0, 'rgba(225,235,230,0.22)'); g.addColorStop(1, 'rgba(225,235,230,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x * W, p.y * Ht, r, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#f2ead9'; ctx.fillRect(W * 0.45, Ht - 30, W * 0.1, 30);
      }
      H.textContent = `${odState.view ? 'Overdraw view' : 'What the player sees'}\nAverage layers per pixel: ${(total / (gx * gy)).toFixed(1)}\nHottest pixel shaded ${maxL}× per frame`;
    },
    dispose() { K.dispose(); }
  };
});

// ---------- COMMAND ----------
const cmdBus = { do: null, undo: null, redo: null, replay: null };
$$('[data-c]').forEach(b => b.addEventListener('click', () => cmdBus.do && cmdBus.do(b.dataset.c)));
$('#cmdUndo').addEventListener('click', () => cmdBus.undo && cmdBus.undo());
$('#cmdRedo').addEventListener('click', () => cmdBus.redo && cmdBus.redo());
$('#cmdReplay').addEventListener('click', () => cmdBus.replay && cmdBus.replay());
register('command', el => {
  const K = canvas2d(el), ctx = K.ctx; el.tabIndex = 0; el.setAttribute('aria-label', 'Command demo: use arrow keys when focused');
  const GW = 7, GH = 5, D = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] }, NAME = { L: 'Move left', R: 'Move right', U: 'Move up', D: 'Move down' };
  let pos = { x: 1, y: 2 }, hist = [], idx = 0, anim = { x: 1, y: 2 }, replaying = null, note = '';
  const exec = c => { const nx = Math.min(GW - 1, Math.max(0, pos.x + D[c][0])), ny = Math.min(GH - 1, Math.max(0, pos.y + D[c][1])); const cmd = { c, from: { ...pos }, to: { x: nx, y: ny } }; pos = { ...cmd.to }; return cmd; };
  cmdBus.do = c => { if (replaying) return; hist.length = idx; hist.push(exec(c)); idx++; note = ''; };
  cmdBus.undo = () => { if (replaying || !idx) return; idx--; pos = { ...hist[idx].from }; note = 'Undid: ' + NAME[hist[idx].c]; };
  cmdBus.redo = () => { if (replaying || idx >= hist.length) return; pos = { ...hist[idx].to }; idx++; note = 'Redid'; };
  cmdBus.replay = () => { if (!idx) return; replaying = { i: 0, t: 0 }; pos = { ...hist[0].from }; anim = { ...pos }; note = 'Replaying the recorded commands'; };
  const key = e => { const m = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' }[e.key]; if (m) { e.preventDefault(); cmdBus.do(m); } };
  el.addEventListener('keydown', key);
  return {
    frame(dt) {
      if (replaying) { replaying.t += dt; if (replaying.t > 0.35) { replaying.t = 0; if (replaying.i < idx) { pos = { ...hist[replaying.i].to }; replaying.i++; } else { replaying = null; note = 'Replay finished: same commands, same result'; } } }
      anim.x += (pos.x - anim.x) * Math.min(1, dt * 14); anim.y += (pos.y - anim.y) * Math.min(1, dt * 14);
      const W = K.w, Ht = K.h; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      const listW = Math.min(220, W * 0.36), gw = W - listW - 30, cs = Math.min(gw / GW, (Ht - 40) / GH), ox = 14, oy = (Ht - cs * GH) / 2;
      for (let i = 0; i < GW; i++) for (let j = 0; j < GH; j++) { ctx.fillStyle = (i + j) % 2 ? '#0f2d31' : '#12363a'; ctx.fillRect(ox + i * cs, oy + j * cs, cs - 2, cs - 2); }
      const cx = ox + anim.x * cs + cs / 2 - 1, cy = oy + anim.y * cs + cs / 2 - 1;
      ctx.fillStyle = C.coral; rr(1, ctx, cx - cs * 0.3, cy - cs * 0.3, cs * 0.6, cs * 0.6, cs * 0.16); ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(cx - cs * 0.11, cy - cs * 0.05, cs * 0.06, 0, 7); ctx.arc(cx + cs * 0.11, cy - cs * 0.05, cs * 0.06, 0, 7); ctx.fill();
      const lx = W - listW - 6; ctx.fillStyle = '#0c2427'; rr(1, ctx, lx, 10, listW, Ht - 20, 10);
      ctx.font = font(13, 700); ctx.fillStyle = C.ink; ctx.fillText('Command history', lx + 12, 32);
      ctx.font = font(13); const show = hist.slice(-11), off = hist.length - show.length;
      show.forEach((h, i) => { const k = i + off; ctx.fillStyle = k < idx ? (replaying && k === replaying.i - 1 ? C.sun : C.aqua) : '#4b6a68'; ctx.fillText(`${k + 1}. ${NAME[h.c]}${k >= idx ? '  (undone)' : ''}`, lx + 12, 56 + i * 19); });
      if (!hist.length) { ctx.fillStyle = C.mute; ctx.fillText('Press a move. Each one is', lx + 12, 58); ctx.fillText('saved as a record here.', lx + 12, 76); }
      if (note) { ctx.fillStyle = C.sun; ctx.font = font(13); ctx.fillText(note, 14, Ht - 10); }
    },
    dispose() { el.removeEventListener('keydown', key); Object.keys(cmdBus).forEach(k => cmdBus[k] = null); K.dispose(); }
  };
});

// ---------- OBSERVER / EVENT QUEUE ----------
const obsState = { mode: 'obs' }; const obsBus = { fire: null };
seg('#obsMode', d => obsState.mode = d.m);
$('#obsFire').addEventListener('click', () => obsBus.fire && obsBus.fire(1));
$('#obsBurst').addEventListener('click', () => obsBus.fire && obsBus.fire(10));
register('observer', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  const subs = ['Score +100', 'Play explosion sound', 'Achievement check', 'Quest: 3 of 5', 'Drop loot'].map(n => ({ n, glow: 0 }));
  let queue = [], pulses = [], work = [], tick = 0, enemyFlash = 0;
  const deliver = () => subs.forEach((s, i) => { s.glow = 1; pulses.push({ i, t: 0 }); });
  obsBus.fire = n => {
    enemyFlash = 1;
    if (obsState.mode === 'obs') { for (let k = 0; k < n; k++) deliver(); work.push(n * subs.length); }
    else for (let k = 0; k < n; k++) queue.push(1);
  };
  return {
    frame(dt) {
      let thisFrame = 0; tick -= dt;
      if (obsState.mode === 'queue' && queue.length && tick <= 0) { queue.shift(); deliver(); thisFrame = subs.length; tick = 0.18; }
      if (work.length) thisFrame += work.shift();
      const W = K.w, Ht = K.h; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      const ex = W * 0.13, ey = Ht * 0.5;
      ctx.fillStyle = enemyFlash > 0 ? C.coral : '#3c5f5c'; enemyFlash = Math.max(0, enemyFlash - dt * 2.5);
      rr(1, ctx, ex - 40, ey - 26, 80, 52, 12); ctx.fillStyle = C.ink; ctx.font = font(13, 700); ctx.textAlign = 'center'; ctx.fillText('Enemy', ex, ey - 2); ctx.font = font(11); ctx.fillText('"I died"', ex, ey + 14);
      // queue box
      const qx = W * 0.4;
      if (obsState.mode === 'queue') { ctx.fillStyle = '#0c2427'; rr(1, ctx, qx - 30, ey - 70, 60, 140, 10); ctx.fillStyle = C.mute; ctx.font = font(11); ctx.fillText('Queue', qx, ey - 78); queue.slice(0, 12).forEach((q, i) => { ctx.fillStyle = C.sun; rr(1, ctx, qx - 20, ey + 56 - i * 11, 40, 8, 3); }); if (queue.length > 12) { ctx.fillStyle = C.ink; ctx.fillText('+' + (queue.length - 12), qx, ey - 50); } }
      const sx = W * 0.76;
      subs.forEach((s, i) => {
        const y = Ht * (0.14 + i * 0.18); s.glow = Math.max(0, s.glow - dt * 1.8);
        ctx.strokeStyle = '#21474a'; ctx.beginPath(); ctx.moveTo(ex + 40, ey); ctx.lineTo(sx - 70, y); ctx.stroke();
        ctx.fillStyle = s.glow > 0 ? `rgba(111,214,200,${0.25 + s.glow * 0.75})` : '#12363a'; rr(1, ctx, sx - 70, y - 15, 150, 30, 9);
        ctx.fillStyle = s.glow > 0.4 ? C.bg : C.ink; ctx.font = font(12, 600); ctx.fillText(s.n, sx + 5, y + 4);
      });
      pulses = pulses.filter(p => (p.t += dt * 3) < 1);
      pulses.forEach(p => { const y = Ht * (0.14 + p.i * 0.18); const x0 = ex + 40, x1 = sx - 70; ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(x0 + (x1 - x0) * p.t, ey + (y - ey) * p.t, 4, 0, 7); ctx.fill(); });
      ctx.textAlign = 'left';
      // work meter
      ctx.fillStyle = C.mute; ctx.font = font(11); ctx.fillText('Handlers run this frame', 12, Ht - 26);
      ctx.fillStyle = '#12363a'; rr(1, ctx, 12, Ht - 20, W * 0.3, 10, 4); ctx.fillStyle = thisFrame > 20 ? C.coral : C.aqua; rr(1, ctx, 12, Ht - 20, Math.min(1, thisFrame / 50) * W * 0.3, 10, 4);
      H.textContent = obsState.mode === 'obs' ? 'Every listener runs right now' : `Waiting in queue: ${queue.length}`;
    },
    dispose() { obsBus.fire = null; K.dispose(); }
  };
});

// ---------- COMPONENTS ----------
const COMPS = [['sprite', 'Sprite'], ['physics', 'Physics'], ['input', 'Player input'], ['ai', 'Wander AI'], ['health', 'Health'], ['trail', 'Particle trail']];
const compState = { sprite: true, physics: true, input: false, ai: false, health: false, trail: false };
$('#compBtns').innerHTML = COMPS.map(([k, l]) => `<button data-k="${k}" aria-pressed="${compState[k]}">${l}</button>`).join('');
$('#compBtns').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; compState[b.dataset.k] = !compState[b.dataset.k]; b.setAttribute('aria-pressed', compState[b.dataset.k]); });
register('components', el => {
  const K = canvas2d(el), ctx = K.ctx;
  const E = { x: 0.5, y: 0.3, vx: 0.15, vy: 0, hp: 1, tx: 0.5, ty: 0.5, hurt: 0 }; const trail = []; const ptr = { down: false, x: 0, y: 0 };
  const pd = e => { const r = K.c.getBoundingClientRect(); ptr.x = (e.clientX - r.left) / r.width; ptr.y = (e.clientY - r.top) / r.height; ptr.down = e.type !== 'pointerup'; };
  ['pointerdown', 'pointermove', 'pointerup', 'pointerleave'].forEach(t => K.c.addEventListener(t, e => { if (t === 'pointermove' && !ptr.down) return; if (t === 'pointerleave') ptr.down = false; else pd(e); }));
  return {
    frame(dt, t) {
      const W = K.w, Ht = K.h, floor = 0.86, s = compState;
      if (s.input && ptr.down) { E.vx = (ptr.x - E.x) * 6; if (!s.physics) E.vy = (ptr.y - E.y) * 6; else if (ptr.y < E.y - 0.05 && E.y > floor - 0.03) E.vy = -0.9; }
      if (s.ai) { if (Math.hypot(E.tx - E.x, E.ty - E.y) < 0.05 || Math.random() < 0.005) { E.tx = rnd(0.15, 0.85); E.ty = rnd(0.2, 0.8); } E.vx += (E.tx - E.x) * dt * 3; if (!s.physics) E.vy += (E.ty - E.y) * dt * 3; else if (E.y > floor - 0.02 && Math.random() < 0.01) E.vy = -0.7; }
      if (s.physics) { E.vy += 1.6 * dt; } else if (!s.ai && !(s.input && ptr.down)) { E.vx *= 0.96; E.vy *= 0.96; }
      if (!s.physics && !s.ai && !s.input) { E.vx *= 0.9; E.vy *= 0.9; }
      E.x += E.vx * dt; E.y += E.vy * dt;
      if (s.physics && E.y > floor) { E.y = floor; E.vy *= -0.55; E.vx *= 0.9; }
      if (E.x < 0.05 || E.x > 0.95) { E.vx *= -1; E.x = Math.min(0.95, Math.max(0.05, E.x)); }
      if (E.y < 0.08) { E.y = 0.08; E.vy = Math.abs(E.vy); }
      if (!s.physics && E.y > floor) { E.y = floor; E.vy = 0; }
      const onSpikes = E.x > 0.66 && E.x < 0.8 && E.y > floor - 0.05;
      if (s.health && onSpikes) { E.hp -= dt * 0.6; E.hurt = 0.2; if (E.hp <= 0) { E.hp = 1; E.x = 0.3; E.y = 0.3; } } E.hurt -= dt;
      if (s.trail) { trail.push({ x: E.x, y: E.y, a: 1 }); } trail.forEach(p => p.a -= dt * 1.5); while (trail.length && trail[0].a <= 0) trail.shift();
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      ctx.fillStyle = '#12363a'; ctx.fillRect(0, floor * Ht + 18, W, Ht);
      ctx.fillStyle = s.health ? C.coral : '#3c5f5c'; for (let x = 0.66; x < 0.8; x += 0.02) { ctx.beginPath(); ctx.moveTo(x * W, floor * Ht + 18); ctx.lineTo((x + 0.01) * W, floor * Ht + 4); ctx.lineTo((x + 0.02) * W, floor * Ht + 18); ctx.fill(); }
      trail.forEach(p => { ctx.globalAlpha = p.a * 0.6; ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(p.x * W, p.y * Ht, 6 * p.a + 2, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
      const x = E.x * W, y = E.y * Ht;
      if (s.sprite) { ctx.fillStyle = E.hurt > 0 ? '#fff' : C.coral; rr(1, ctx, x - 18, y - 18, 36, 36, 9); ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(x - 7, y - 3, 3.5, 0, 7); ctx.arc(x + 7, y - 3, 3.5, 0, 7); ctx.fill(); }
      else { ctx.setLineDash([4, 4]); ctx.strokeStyle = C.mute; ctx.strokeRect(x - 18, y - 18, 36, 36); ctx.setLineDash([]); }
      if (s.health) { ctx.fillStyle = '#12363a'; ctx.fillRect(x - 20, y - 30, 40, 5); ctx.fillStyle = C.aqua; ctx.fillRect(x - 20, y - 30, 40 * E.hp, 5); }
      if (s.ai) { ctx.strokeStyle = '#6fd6c855'; ctx.beginPath(); ctx.arc(E.tx * W, E.ty * Ht, 6, 0, 7); ctx.stroke(); }
      // entity card
      const on = COMPS.filter(([k]) => s[k]); ctx.fillStyle = '#0c2427ee'; rr(1, ctx, 10, 10, 168, 30 + Math.max(1, on.length) * 18, 10);
      ctx.fillStyle = C.ink; ctx.font = font(13, 700); ctx.fillText('Entity #7', 22, 30); ctx.font = font(12);
      if (!on.length) { ctx.fillStyle = C.mute; ctx.fillText('(empty: does nothing)', 22, 48); }
      on.forEach(([, l], i) => { ctx.fillStyle = C.aqua; ctx.fillText('+ ' + l, 22, 48 + i * 18); });
      if (s.input) { ctx.fillStyle = C.mute; ctx.font = font(12); ctx.textAlign = 'right'; ctx.fillText('drag on the stage to steer', W - 12, 22); ctx.textAlign = 'left'; }
    },
    dispose() { K.dispose(); }
  };
});

// ---------- FLOW ----------
const flowState = { k: 'wave' };
seg('#flowSeg', d => flowState.k = d.k);
register('flow', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  const curve = (k, s) => k === 'flat' ? 0.25 : k === 'steep' ? Math.min(1, 0.1 + s * 1.9) : Math.min(1, 0.08 + s * 0.92 + Math.sin(s * 22) * 0.07 - 0.04);
  return {
    frame(dt, t) {
      const W = K.w, Ht = K.h; const L = 54, B = Ht - 40, T = 18, Rr = W - 18; const X = v => L + v * (Rr - L), Y = v => B - v * (B - T);
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      ctx.fillStyle = '#ff6c4f22'; ctx.beginPath(); ctx.moveTo(X(0), Y(0.2)); ctx.lineTo(X(0.8), Y(1)); ctx.lineTo(X(0), Y(1)); ctx.fill();
      ctx.fillStyle = '#6aa7ff1f'; ctx.beginPath(); ctx.moveTo(X(0.2), Y(0)); ctx.lineTo(X(1), Y(0.8)); ctx.lineTo(X(1), Y(0)); ctx.fill();
      ctx.fillStyle = '#6fd6c826'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0.2), Y(0)); ctx.lineTo(X(1), Y(0.8)); ctx.lineTo(X(1), Y(1)); ctx.lineTo(X(0.8), Y(1)); ctx.lineTo(X(0), Y(0.2)); ctx.fill();
      ctx.font = font(15, 700); ctx.fillStyle = C.coral; ctx.fillText('Anxiety', X(0.06), Y(0.88)); ctx.fillStyle = C.blue; ctx.fillText('Boredom', X(0.74), Y(0.1)); ctx.fillStyle = C.aqua; ctx.save(); ctx.translate(X(0.52), Y(0.56)); ctx.rotate(-Math.atan2(Y(0) - Y(1), X(1) - X(0))); ctx.fillText('Flow channel', -40, 0); ctx.restore();
      ctx.strokeStyle = '#2c5a5c'; ctx.beginPath(); ctx.moveTo(L, T); ctx.lineTo(L, B); ctx.lineTo(Rr, B); ctx.stroke();
      ctx.fillStyle = C.mute; ctx.font = font(12); ctx.fillText('Player skill grows over time →', L + 6, B + 22); ctx.save(); ctx.translate(18, B - 6); ctx.rotate(-Math.PI / 2); ctx.fillText('Challenge →', 0, 0); ctx.restore();
      ctx.strokeStyle = C.sun; ctx.lineWidth = 2.5; ctx.beginPath(); for (let s = 0; s <= 1.001; s += 0.005) { const y = curve(flowState.k, s); s ? ctx.lineTo(X(s), Y(y)) : ctx.moveTo(X(s), Y(y)); } ctx.stroke(); ctx.lineWidth = 1;
      const s = (t * 0.09) % 1, c = curve(flowState.k, s), zone = c - s > 0.2 ? 'anxious' : s - c > 0.2 ? 'bored' : 'in flow';
      ctx.fillStyle = zone === 'in flow' ? C.aqua : zone === 'anxious' ? C.coral : C.blue; ctx.beginPath(); ctx.arc(X(s), Y(c), 9, 0, 7); ctx.fill();
      H.textContent = `Player is ${zone}`;
    },
    dispose() { K.dispose(); }
  };
});

// ---------- INTEREST CURVE ----------
const intBus = { set: null };
const IDEAL = [0.75, 0.35, 0.5, 0.42, 0.66, 0.55, 0.95, 0.4];
$('#intIdeal').addEventListener('click', () => intBus.set && intBus.set(IDEAL));
$('#intFlat').addEventListener('click', () => intBus.set && intBus.set(IDEAL.map(() => 0.5)));
register('interest', el => {
  const K = canvas2d(el), ctx = K.ctx; let pts = IDEAL.map(() => 0.5), drag = -1;
  const labels = ['Start', '', '', '', '', '', '', 'End'];
  const geo = () => { const L = 30, Rr = K.w - 20, T = 24, B = K.h - 34; return { L, Rr, T, B, X: i => L + i / (pts.length - 1) * (Rr - L), Y: v => B - v * (B - T) }; };
  const read = () => {
    const out = []; const peak = pts.indexOf(Math.max(...pts));
    out.push(pts[0] >= 0.65 ? 'Strong hook: good.' : 'Weak opening: players decide fast whether to stay, so open with a hook.');
    let flat = 0; for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i] - pts[i - 1]) < 0.06) flat++;
    if (flat >= 3) out.push('Long flat stretches read as boredom.');
    out.push(peak >= pts.length - 3 ? 'The climax lands near the end: good.' : 'The biggest peak comes early, so the rest feels like a let-down.');
    if (pts[pts.length - 1] > pts[peak] - 0.1 && peak !== pts.length - 1) out.push('Let it settle after the climax.');
    $('#intRead').textContent = out.join(' ');
  };
  intBus.set = a => { pts = [...a]; read(); };
  const at = e => { const r = K.c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = e => { const p = at(e), g = geo(); let best = -1, bd = 40; pts.forEach((v, i) => { const d = Math.hypot(g.X(i) - p.x, g.Y(v) - p.y); if (d < bd) { bd = d; best = i; } }); if (best < 0) { best = Math.round((p.x - g.L) / (g.Rr - g.L) * (pts.length - 1)); best = Math.max(0, Math.min(pts.length - 1, best)); } drag = best; move(e); K.c.setPointerCapture(e.pointerId); e.preventDefault(); };
  const move = e => { if (drag < 0) return; const p = at(e), g = geo(); pts[drag] = Math.max(0, Math.min(1, (g.B - p.y) / (g.B - g.T))); read(); };
  const up = () => drag = -1;
  K.c.style.touchAction = 'none';
  K.c.addEventListener('pointerdown', down); K.c.addEventListener('pointermove', move); K.c.addEventListener('pointerup', up);
  read();
  return {
    frame() {
      const g = geo(), W = K.w, Ht = K.h; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      ctx.strokeStyle = '#1d4044'; for (let i = 0; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(g.L, g.Y(i / 4)); ctx.lineTo(g.Rr, g.Y(i / 4)); ctx.stroke(); }
      ctx.fillStyle = C.mute; ctx.font = font(12); ctx.fillText('Interest', g.L, 16); labels.forEach((l, i) => l && ctx.fillText(l, g.X(i) - 14, Ht - 12)); ctx.fillText('time →', W / 2 - 16, Ht - 12);
      ctx.beginPath(); pts.forEach((v, i) => { const x = g.X(i), y = g.Y(v); if (!i) ctx.moveTo(x, y); else { const px = g.X(i - 1), py = g.Y(pts[i - 1]); const mx = (px + x) / 2; ctx.bezierCurveTo(mx, py, mx, y, x, y); } });
      ctx.strokeStyle = C.coral; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1;
      pts.forEach((v, i) => { ctx.fillStyle = i === drag ? C.sun : C.ink; ctx.beginPath(); ctx.arc(g.X(i), g.Y(v), 9, 0, 7); ctx.fill(); ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(g.X(i), g.Y(v), 4, 0, 7); ctx.fill(); });
    },
    dispose() { intBus.set = null; K.dispose(); }
  };
});

// ---------- JUICE ----------
const JUICE = [['shake', 'Screen shake'], ['stop', 'Hit-stop'], ['squash', 'Squash & stretch'], ['parts', 'Particles'], ['flash', 'Flash'], ['sound', 'Sound'], ['ease', 'Easing & recoil']];
const juice = Object.fromEntries(JUICE.map(([k]) => [k, false]));
$('#juiceBtns').innerHTML = JUICE.map(([k, l]) => `<button data-k="${k}" aria-pressed="false">${l}</button>`).join('') + '<button data-k="all">All on</button><button data-k="none">All off</button>';
$('#juiceBtns').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; if (k === 'all' || k === 'none') JUICE.forEach(([j]) => juice[j] = k === 'all'); else juice[k] = !juice[k]; $$('#juiceBtns button').forEach(x => juice[x.dataset.k] !== undefined && x.setAttribute('aria-pressed', juice[x.dataset.k])); });
let actx = null;
function blip(f = 180) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain(); o.type = 'square'; o.frequency.setValueAtTime(f * 3, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.12);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.16);
    const n = actx.createBufferSource(), buf = actx.createBuffer(1, 4000, actx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const ng = actx.createGain(); ng.gain.value = 0.15; n.buffer = buf; n.connect(ng).connect(actx.destination); n.start(t);
  } catch (e) { }
}
register('juice', el => {
  const K = canvas2d(el), ctx = K.ctx;
  const tg = { x: 0.75, y: 0.5, ty: 0.5, sq: 0, fl: 0, hp: 5 }; let shots = [], parts = [], shake = 0, stop = 0, recoil = 0, screenFl = 0, score = 0;
  const fire = e => {
    if (juice.sound) blip(140 + Math.random() * 30);
    shots.push({ x: 0.12, y: 0.5, v: 1.5 }); if (juice.ease) recoil = 1;
  };
  K.c.addEventListener('pointerdown', fire);
  return {
    frame(dt, t) {
      if (stop > 0) { stop -= dt; dt = 0; }
      const W = K.w, Ht = K.h;
      tg.ty = 0.5 + Math.sin(t * 0.9) * 0.28; tg.y = juice.ease ? tg.y + (tg.ty - tg.y) * Math.min(1, dt * 4) : tg.ty;
      shots.forEach(s => { s.x += s.v * dt * (juice.ease ? 1.25 : 1); s.y += (tg.y - s.y) * Math.min(1, dt * 2.5); });
      shots = shots.filter(s => { if (Math.abs(s.x - tg.x) < 0.035 && Math.abs(s.y - tg.y) < 0.12) {
        score++; if (juice.sound) blip(70);
        if (juice.shake) shake = 0.35; if (juice.stop) stop = 0.07; if (juice.squash) tg.sq = 1; if (juice.flash) { tg.fl = 1; screenFl = 0.5; }
        if (juice.parts) for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = rnd(0.2, 0.9); parts.push({ x: tg.x, y: tg.y, vx: Math.cos(a) * v - 0.3, vy: Math.sin(a) * v, l: 1, c: i % 3 ? C.coral : C.sun }); }
        return false; } return s.x < 1.05; });
      parts.forEach(p => { p.x += p.vx * dt * 0.6; p.y += p.vy * dt * 0.6; p.vy += dt * 1.2; p.l -= dt * 1.6; }); parts = parts.filter(p => p.l > 0);
      shake = Math.max(0, shake - dt * 1.4); tg.sq = Math.max(0, tg.sq - dt * 5); tg.fl = Math.max(0, tg.fl - dt * 6); screenFl = Math.max(0, screenFl - dt * 4); recoil = Math.max(0, recoil - dt * 6);
      const sx = (Math.random() - 0.5) * shake * 26, sy = (Math.random() - 0.5) * shake * 26;
      ctx.save(); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht); ctx.translate(sx, sy);
      ctx.fillStyle = '#12363a'; ctx.fillRect(-30, Ht * 0.86, W + 60, Ht);
      // cannon
      const cx = W * 0.1 - recoil * 10, cy = Ht * 0.5; ctx.fillStyle = C.aqua; rr(1, ctx, cx - 24, cy - 18, 40, 36, 10); ctx.fillRect(cx + 10, cy - 7, 26 - recoil * 6, 14);
      // target
      const s = tg.sq, w = 46 * (1 + s * 0.45), h = 46 * (1 - s * 0.35), tx = tg.x * W, ty = tg.y * Ht;
      ctx.fillStyle = tg.fl > 0.3 ? '#ffffff' : C.coral; rr(1, ctx, tx - w / 2, ty - h / 2, w, h, 12);
      ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(tx - 9, ty - 4, 4, 0, 7); ctx.arc(tx + 9, ty - 4, 4, 0, 7); ctx.fill();
      shots.forEach(b => { ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(b.x * W, b.y * Ht, 6, 0, 7); ctx.fill(); if (juice.ease) { ctx.strokeStyle = '#ffc85766'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(b.x * W - 26, b.y * Ht); ctx.lineTo(b.x * W, b.y * Ht); ctx.stroke(); ctx.lineWidth = 1; } });
      parts.forEach(p => { ctx.globalAlpha = p.l; ctx.fillStyle = p.c; ctx.fillRect(p.x * W - 3, p.y * Ht - 3, 6, 6); }); ctx.globalAlpha = 1;
      ctx.restore();
      if (screenFl > 0) { ctx.fillStyle = `rgba(255,255,255,${screenFl * 0.25})`; ctx.fillRect(0, 0, W, Ht); }
      ctx.fillStyle = C.ink; ctx.font = font(14, 700); ctx.fillText(`Hits: ${score}`, 14, 24);
      if (!JUICE.some(([k]) => juice[k])) { ctx.fillStyle = C.mute; ctx.font = font(13); ctx.fillText('All juice off. Tap to fire.', 14, 44); }
    },
    dispose() { K.c.removeEventListener('pointerdown', fire); K.dispose(); }
  };
});

// ---------- FEEDBACK LOOPS ----------
const fbState = { k: 'pos', v: 0 };
seg('#fbSeg', d => { fbState.k = d.k; fbState.v++; });
$('#fbRun').addEventListener('click', () => fbState.v++);
register('feedback', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  let run = -1, a = [], b = [], shown = 0, changes = 0;
  const sim = () => {
    a = [0]; b = [0]; changes = 0; let lead = 0;
    for (let i = 1; i <= 60; i++) {
      let ga = rnd(0.5, 1.5), gb = rnd(0.5, 1.5); const A = a[i - 1], B = b[i - 1], gap = (A - B) / Math.max(10, A + B);
      if (fbState.k === 'pos') { ga *= Math.exp(gap * 2.8); gb *= Math.exp(-gap * 2.8); }
      if (fbState.k === 'neg') { ga *= Math.exp(-gap * 2.5); gb *= Math.exp(gap * 2.5); }
      a.push(A + Math.max(0.05, ga)); b.push(B + Math.max(0.05, gb)); const l = Math.sign(a[i] - b[i]); if (l && lead && l !== lead) changes++; if (l) lead = l;
    }
    run = fbState.v; shown = 0;
  };
  return {
    frame(dt) {
      if (run !== fbState.v) sim(); shown = Math.min(60, shown + dt * 18);
      const W = K.w, Ht = K.h, L = 40, Rr = W - 20, T = 20, B = Ht - 34; const mx = Math.max(a[60], b[60]) * 1.05;
      const X = i => L + i / 60 * (Rr - L), Y = v => B - v / mx * (B - T);
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht); ctx.strokeStyle = '#2c5a5c'; ctx.beginPath(); ctx.moveTo(L, T); ctx.lineTo(L, B); ctx.lineTo(Rr, B); ctx.stroke();
      ctx.fillStyle = C.mute; ctx.font = font(12); ctx.fillText('Rounds →', Rr - 60, B + 22); ctx.fillText('Score', 6, T + 4);
      [[a, C.coral, 'Player A'], [b, C.aqua, 'Player B']].forEach(([s, c, n]) => { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i <= shown; i++) { const y = Y(s[Math.floor(i)]); i ? ctx.lineTo(X(i), y) : ctx.moveTo(X(i), y); } ctx.stroke(); const e = Math.floor(shown); ctx.fillStyle = c; ctx.font = font(12, 700); ctx.fillText(n, Math.min(X(e) + 6, Rr - 60), Y(s[e]) - 6); });
      ctx.lineWidth = 1;
      const gap = Math.abs(a[60] - b[60]) / Math.max(a[60], b[60]) * 100;
      H.textContent = shown >= 60 ? `Final gap: ${gap.toFixed(0)}%\nLead changes: ${changes}` : 'Playing…';
    },
    dispose() { K.dispose(); }
  };
});

// ---------- VISION CONE (dot product) ----------
const visState = { fov: 90, range: 55 };
$('#visFov').addEventListener('input', e => visState.fov = +e.target.value);
$('#visRange').addEventListener('input', e => visState.range = +e.target.value);
register('vision', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  const P = { x: 0.72, y: 0.35, drag: false, user: false };
  const walls = [[0.3, 0.68, 0.18, 0.05], [0.62, 0.55, 0.05, 0.25]];
  K.c.style.touchAction = 'none';
  const at = e => { const r = K.c.getBoundingClientRect(); P.x = Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)); P.y = Math.min(0.95, Math.max(0.05, (e.clientY - r.top) / r.height)); };
  K.c.addEventListener('pointerdown', e => { P.drag = P.user = true; at(e); K.c.setPointerCapture(e.pointerId); });
  K.c.addEventListener('pointermove', e => P.drag && at(e));
  K.c.addEventListener('pointerup', () => P.drag = false);
  const segHit = (ax, ay, bx, by, r) => { // does segment a-b cross rect r (in px)?
    for (let t = 0; t <= 1; t += 0.02) { const x = ax + (bx - ax) * t, y = ay + (by - ay) * t; if (x > r[0] && x < r[0] + r[2] && y > r[1] && y < r[1] + r[3]) return true; } return false;
  };
  return {
    frame(dt, t) {
      const W = K.w, Ht = K.h, gx = W * 0.32, gy = Ht * 0.45, face = Math.sin(t * 0.5) * 0.9;
      if (!P.user) { P.x = 0.6 + Math.cos(t * 0.37) * 0.3; P.y = 0.45 + Math.sin(t * 0.53) * 0.35; }
      const fx = Math.cos(face), fy = Math.sin(face);
      const px = P.x * W, py = P.y * Ht, dx = px - gx, dy = py - gy, dist = Math.hypot(dx, dy), nx = dx / dist, ny = dy / dist;
      const dot = fx * nx + fy * ny, cut = Math.cos(visState.fov / 2 * Math.PI / 180), rangePx = visState.range / 100 * Math.min(W, Ht) * 1.4;
      const wr = walls.map(w => [w[0] * W, w[1] * Ht, w[2] * W, w[3] * Ht]);
      const blocked = wr.some(r => segHit(gx, gy, px, py, r));
      const inCone = dot > cut, inRange = dist < rangePx, seen = inCone && inRange && !blocked;
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      // cone
      const half = visState.fov / 2 * Math.PI / 180;
      ctx.fillStyle = seen ? '#ff6c4f30' : '#6fd6c81c'; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.arc(gx, gy, rangePx, face - half, face + half); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = seen ? C.coral : '#6fd6c866'; ctx.stroke();
      wr.forEach(r => { ctx.fillStyle = '#f2ead9'; ctx.fillRect(...r); });
      // facing vector and direction to player
      ctx.lineWidth = 3; ctx.strokeStyle = C.aqua; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + fx * 60, gy + fy * 60); ctx.stroke();
      ctx.strokeStyle = blocked ? '#5d7775' : C.sun; ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      // guard and player
      ctx.fillStyle = C.aqua; ctx.beginPath(); ctx.arc(gx, gy, 14, 0, 7); ctx.fill(); ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(gx + fx * 6, gy + fy * 6, 4, 0, 7); ctx.fill();
      ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(px, py, 12, 0, 7); ctx.fill();
      if (seen) { ctx.fillStyle = C.coral; ctx.font = font(22, 800); ctx.fillText('!', gx - 4, gy - 22); }
      ctx.fillStyle = C.mute; ctx.font = font(12); ctx.fillText('Guard', gx - 16, gy + 30);
      H.textContent = `dot(facing, to player) = ${dot.toFixed(2)}\ncut-off for ${visState.fov}° view = ${cut.toFixed(2)}\n${inCone ? 'in cone' : 'outside cone'} · ${inRange ? 'in range' : 'too far'} · ${blocked ? 'wall in the way' : 'clear line'}\n${seen ? 'SEEN' : 'not seen'}`;
    },
    dispose() { K.dispose(); }
  };
});

// ---------- A* PATHFINDING ----------
const asState = { mode: 'astar', v: 0 };
seg('#asMode', d => { asState.mode = d.m; asState.v++; });
$('#asNew').addEventListener('click', () => { asState.v++; asState.newMap = true; });
register('astar', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el);
  const GW = 26, GH = 15; let walls, start = [2, 7], goal = [23, 7];
  const reachable = () => { const seen = new Set([start + '']), q = [start]; while (q.length) { const [x, y] = q.shift(); if (x === goal[0] && y === goal[1]) return true; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || walls[ny * GW + nx] || seen.has(k)) continue; seen.add(k); q.push([nx, ny]); } } return false; };
  const newMap = () => { for (let tries = 0; tries < 50; tries++) { walls = new Uint8Array(GW * GH); for (let i = 0; i < GW * GH; i++) walls[i] = Math.random() < 0.22 ? 1 : 0; for (let y = 3; y < 12; y++) walls[y * GW + 12] = 1; walls[start[1] * GW + start[0]] = walls[goal[1] * GW + goal[0]] = 0; if (reachable()) return; } };
  newMap();
  let run = null, built = -1;
  const begin = () => { run = { open: [[...start, 0, 0]], g: new Map([[start + '', 0]]), came: new Map(), closed: new Set(), done: false, path: null, steps: 0 }; built = asState.v; };
  const h = (x, y) => Math.abs(x - goal[0]) + Math.abs(y - goal[1]);
  const step = () => {
    const r = run; if (r.done) return;
    if (!r.open.length) { r.done = true; return; }
    let bi = 0; for (let i = 1; i < r.open.length; i++) if (r.open[i][3] < r.open[bi][3]) bi = i;
    const [x, y] = r.open.splice(bi, 1)[0]; const k = x + ',' + y; if (r.closed.has(k)) return; r.closed.add(k); r.steps++;
    if (x === goal[0] && y === goal[1]) { r.done = true; const p = []; let c = k; while (c) { p.push(c.split(',').map(Number)); c = r.came.get(c); } r.path = p; return; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || walls[ny * GW + nx]) continue;
      const nk = nx + ',' + ny, ng = r.g.get(k) + 1; if (r.g.has(nk) && r.g.get(nk) <= ng) continue;
      r.g.set(nk, ng); r.came.set(nk, k); r.open.push([nx, ny, ng, asState.mode === 'astar' ? ng + h(nx, ny) * 1.001 : ng]);
    }
  };
  const tap = e => { const r = K.c.getBoundingClientRect(), cs = Math.min(K.w / GW, K.h / GH), ox = (K.w - cs * GW) / 2, oy = (K.h - cs * GH) / 2; const x = Math.floor((e.clientX - r.left - ox) / cs), y = Math.floor((e.clientY - r.top - oy) / cs); if (x < 0 || y < 0 || x >= GW || y >= GH) return; if ((x === start[0] && y === start[1]) || (x === goal[0] && y === goal[1])) return; walls[y * GW + x] ^= 1; asState.v++; };
  K.c.addEventListener('pointerdown', tap);
  let acc = 0, hold = 0;
  return {
    frame(dt) {
      if (asState.newMap) { asState.newMap = false; newMap(); }
      if (built !== asState.v) begin();
      acc += dt; while (acc > 0.012) { acc -= 0.012; if (!run.done) step(); else { hold += 0.012; } }
      if (hold > 3) { hold = 0; begin(); }
      const W = K.w, Ht = K.h, cs = Math.min(W / GW, Ht / GH), ox = (W - cs * GW) / 2, oy = (Ht - cs * GH) / 2;
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const k = x + ',' + y; ctx.fillStyle = walls[y * GW + x] ? '#f2ead9' : run.closed.has(k) ? '#2f8c82' : run.g.has(k) ? '#1d5a55' : '#0f2d31';
        ctx.fillRect(ox + x * cs + 1, oy + y * cs + 1, cs - 2, cs - 2);
      }
      if (run.path) { ctx.strokeStyle = C.coral; ctx.lineWidth = Math.max(3, cs * 0.3); ctx.lineJoin = 'round'; ctx.beginPath(); run.path.forEach(([x, y], i) => { const X = ox + x * cs + cs / 2, Y = oy + y * cs + cs / 2; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); ctx.lineWidth = 1; }
      [[start, C.aqua, 'S'], [goal, C.sun, 'G']].forEach(([p, c, l]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(ox + p[0] * cs + cs / 2, oy + p[1] * cs + cs / 2, cs * 0.38, 0, 7); ctx.fill(); ctx.fillStyle = C.bg; ctx.font = font(Math.max(10, cs * 0.45), 800); ctx.textAlign = 'center'; ctx.fillText(l, ox + p[0] * cs + cs / 2, oy + p[1] * cs + cs * 0.66); ctx.textAlign = 'left'; });
      H.textContent = `${asState.mode === 'astar' ? 'A*' : 'Blind search'}: explored ${run.steps} cells` + (run.done ? (run.path ? `\nPath: ${run.path.length - 1} steps` : '\nNo path: walled off') : '');
    },
    dispose() { K.c.removeEventListener('pointerdown', tap); K.dispose(); }
  };
});

// ---------- NETCODE ----------
const netState = { ping: 160, pred: true, interp: true };
$('#netPing').addEventListener('input', e => netState.ping = +e.target.value);
netState.pred = toggle('#netPred', v => netState.pred = v);
netState.interp = toggle('#netInterp', v => netState.interp = v);
register('netcode', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el); H.style.top = 'auto'; H.style.bottom = '10px';
  let T = 0, server = 0.5, local = 0.5, lastTick = 0; const inputs = [], snaps = [];
  const want = t => 0.5 + Math.sin(t * 1.3) * 0.32 + Math.sin(t * 3.1) * 0.06; // where the player's thumb is steering
  return {
    frame(dt) {
      T += dt; const half = netState.ping / 2000;
      inputs.push({ t: T, x: want(T) });
      while (inputs.length && inputs[0].t <= T - half) server = inputs.shift().x; // server applies input after half the ping
      if (T - lastTick >= 0.1) { lastTick = T; snaps.push({ sent: T, arrive: T + half, x: server }); } // 10 ticks per second
      const got = snaps.filter(s => s.arrive <= T);
      while (snaps.length > 60) snaps.shift();
      const latest = got.length ? got[got.length - 1].x : 0.5;
      local = netState.pred ? want(T) : latest;
      let remote = latest;
      if (netState.interp && got.length > 1) { const rt = T - half - 0.1; let a = got[0], b = got[got.length - 1]; for (let i = 0; i < got.length - 1; i++) if (got[i].sent <= rt && got[i + 1].sent >= rt) { a = got[i]; b = got[i + 1]; break; } const f = b.sent > a.sent ? Math.min(1, Math.max(0, (rt - a.sent) / (b.sent - a.sent))) : 1; remote = a.x + (b.x - a.x) * f; }
      const W = K.w, Ht = K.h; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      const lanes = [['Your thumb (input right now)', want(T), C.sun], ['Server: the truth', server, C.ink], ['Your screen', local, C.coral], ["Another player's screen", remote, C.aqua]];
      const lh = (Ht - 70) / 4;
      lanes.forEach(([n, x, c], i) => {
        const y = lh * i + lh * 0.62; ctx.fillStyle = i % 2 ? '#0c2427' : '#0f2d31'; ctx.fillRect(0, lh * i, W, lh);
        ctx.fillStyle = C.mute; ctx.font = font(12); ctx.fillText(n, 12, lh * i + 18);
        ctx.strokeStyle = '#21474a'; ctx.beginPath(); ctx.moveTo(W * 0.1, y); ctx.lineTo(W * 0.9, y); ctx.stroke();
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(W * (0.1 + x * 0.8), y, 10, 0, 7); ctx.fill();
      });
      H.textContent = `Ping ${netState.ping} ms · 10 updates/s\n${netState.pred ? 'You move instantly' : `You feel ${netState.ping} ms of input lag`}\n${netState.interp ? 'Others glide, drawn 100 ms in the past' : 'Others jump between updates'}`;
    },
    dispose() { K.dispose(); }
  };
});

// ---------- COYOTE TIME ----------
const coyState = { coy: false, reset: 0 };
coyState.coy = toggle('#coyOn', v => coyState.coy = v);
$('#coyReset').addEventListener('click', () => coyState.reset++);
register('coyote', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r');
  const L1 = 0.5, L2 = 0.72, SPEED = 0.32, JUMP = -1.25, G = 3.2, COY = 0.1;
  let st, ok = 0, fail = 0, seen = 0, msg = '', msgT = 0;
  const reset = () => { st = { x: 0.06, y: 0, vy: 0, air: false, off: rnd(-0.15, 0.15), t: 0, leftAt: null, jumped: false, pressed: false, user: false, how: '', over: false }; };
  reset();
  const press = user => {
    if (st.over || st.jumped) return; st.pressed = true; if (user) st.user = true;
    const grounded = !st.air;
    const coyote = coyState.coy && st.air && st.leftAt != null && st.t - st.leftAt <= COY;
    if (grounded || coyote) { st.vy = JUMP; st.air = true; st.jumped = true; st.how = coyote ? 'coyote' : (st.x < L1 - 0.03 ? 'early' : 'clean'); }
  };
  const tap = () => press(true); K.c.addEventListener('pointerdown', tap);
  return {
    frame(dt) {
      if (seen !== coyState.reset) { seen = coyState.reset; ok = fail = 0; }
      const W = K.w, Ht = K.h, gy = 0.7;
      if (!st.over) {
        st.t += dt; st.x += SPEED * dt;
        const edgeT = (L1 - 0.06) / SPEED;
        if (!st.user && !st.pressed && st.t >= edgeT + st.off) press(false);
        if (!st.air && st.x > L1) { st.air = true; st.leftAt = st.t; }
        if (st.air) { st.vy += G * dt; st.y += st.vy * dt; }
        if (st.air && st.vy > 0 && st.y >= 0 && (st.x >= L2 || st.x <= L1)) {
          st.y = 0; st.vy = 0; st.air = false;
          if (st.x >= L2) { st.over = true; ok++; msg = st.how === 'coyote' ? 'Saved by coyote time' : 'Clean jump'; msgT = 1.1; }
        }
        if (st.y > 0.35) { st.over = true; fail++; msg = !st.pressed ? 'Pressed too late: already falling' : st.how === 'early' ? 'Jumped too early' : 'Pressed just after leaving the edge'; msgT = 1.1; }
      } else { msgT -= dt; if (msgT <= 0) reset(); }
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      ctx.fillStyle = '#12363a'; ctx.fillRect(0, gy * Ht + 14, L1 * W, Ht); ctx.fillRect(L2 * W, gy * Ht + 14, W, Ht);
      if (coyState.coy) { ctx.fillStyle = '#ffc85755'; ctx.fillRect(L1 * W, gy * Ht + 6, SPEED * COY * W, 8); ctx.fillStyle = C.sun; ctx.font = font(11); ctx.fillText('coyote window', L1 * W, gy * Ht + 2); }
      const x = st.x * W, y = (gy + st.y) * Ht;
      ctx.fillStyle = C.coral; rr(1, ctx, x - 13, y - 14, 26, 28, 7); ctx.fillStyle = C.bg; ctx.beginPath(); ctx.arc(x + 4, y - 4, 3, 0, 7); ctx.fill();
      if (msgT > 0) { ctx.fillStyle = msg.startsWith('Saved') || msg.startsWith('Clean') ? C.aqua : C.coral; ctx.font = font(16, 700); ctx.fillText(msg, 14, 28); }
      const n = ok + fail; H.textContent = `Made it: ${ok} of ${n}${n ? ` (${Math.round(ok / n * 100)}%)` : ''}`;
    },
    dispose() { K.c.removeEventListener('pointerdown', tap); K.dispose(); }
  };
});

// ---------- VIRTUAL JOYSTICK ----------
const joyState = { dead: true, curve: true, float: true };
joyState.dead = toggle('#joyDead', v => joyState.dead = v);
joyState.curve = toggle('#joyCurve', v => joyState.curve = v);
joyState.float = toggle('#joyFloat', v => joyState.float = v);
register('joystick', el => {
  const K = canvas2d(el), ctx = K.ctx, H = hud(el, 'r'); H.style.top = 'auto'; H.style.bottom = '10px';
  const ch = { x: 0.7, y: 0.5, trail: [] }; const touch = { on: false, ox: 0, oy: 0, x: 0, y: 0 };
  K.c.style.touchAction = 'none';
  const pos = e => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  K.c.addEventListener('pointerdown', e => { const [x, y] = pos(e); if (x > K.w * 0.5) return; touch.on = true; K.c.setPointerCapture(e.pointerId); if (joyState.float) { touch.ox = x; touch.oy = y; } else { touch.ox = K.w * 0.2; touch.oy = K.h * 0.62; } touch.x = x; touch.y = y; });
  K.c.addEventListener('pointermove', e => { if (touch.on) [touch.x, touch.y] = pos(e); });
  K.c.addEventListener('pointerup', () => touch.on = false);
  return {
    frame(dt, t) {
      const W = K.w, Ht = K.h, R = Math.min(W, Ht) * 0.16;
      let ox = touch.ox, oy = touch.oy, tx = touch.x, ty = touch.y;
      if (!touch.on) { ox = W * 0.2; oy = Ht * 0.62; const a = t * 1.1, m = (Math.sin(t * 0.7) * 0.5 + 0.5) * 1.05; const tremble = 0.12; tx = ox + (Math.cos(a) * m + Math.sin(t * 9) * tremble * 0.3) * R; ty = oy + (Math.sin(a * 1.3) * m * 0.6 + Math.cos(t * 11) * tremble * 0.3) * R; }
      let dx = (tx - ox) / R, dy = (ty - oy) / R; let mag = Math.hypot(dx, dy); if (mag > 1) { dx /= mag; dy /= mag; mag = 1; }
      const dz = joyState.dead ? 0.15 : 0; let out = mag < dz ? 0 : (mag - dz) / (1 - dz); if (joyState.curve) out = out * out;
      const vx = mag ? dx / mag * out : 0, vy = mag ? dy / mag * out : 0;
      ch.x = Math.min(0.95, Math.max(0.55, ch.x + vx * dt * 0.35)); ch.y = Math.min(0.92, Math.max(0.08, ch.y + vy * dt * 0.5));
      ch.trail.push([ch.x, ch.y]); if (ch.trail.length > 90) ch.trail.shift();
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, Ht);
      ctx.fillStyle = '#0c2427'; ctx.fillRect(W * 0.5, 0, W * 0.5, Ht);
      ctx.fillStyle = C.mute; ctx.font = font(12); ctx.fillText(touch.on ? 'your thumb' : 'simulated thumb (drag here)', 12, 22); ctx.fillText('character', W * 0.5 + 12, 22);
      ctx.strokeStyle = '#6fd6c855'; ctx.beginPath(); ch.trail.forEach(([x, y], i) => i ? ctx.lineTo(x * W, y * Ht) : ctx.moveTo(x * W, y * Ht)); ctx.stroke();
      ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(ch.x * W, ch.y * Ht, 12, 0, 7); ctx.fill();
      // stick
      ctx.fillStyle = '#ffffff10'; ctx.beginPath(); ctx.arc(ox, oy, R, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffffff30'; ctx.stroke();
      if (dz) { ctx.fillStyle = '#ffc85726'; ctx.beginPath(); ctx.arc(ox, oy, R * dz, 0, 7); ctx.fill(); }
      ctx.fillStyle = out > 0 ? C.aqua : '#5d7775'; ctx.beginPath(); ctx.arc(ox + dx * R, oy + dy * R, R * 0.38, 0, 7); ctx.fill();
      // response curve inset
      const bx = W * 0.5 - 92, by = Ht - 82, bw = 76, bh = 66; ctx.fillStyle = '#0c2427'; ctx.fillRect(bx - 6, by - 8, bw + 12, bh + 16);
      ctx.strokeStyle = C.sun; ctx.beginPath(); for (let i = 0; i <= 40; i++) { const m = i / 40; let o = m < dz ? 0 : (m - dz) / (1 - dz); if (joyState.curve) o *= o; const X = bx + m * bw, Y = by + bh - o * bh; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } ctx.stroke();
      ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(bx + mag * bw, by + bh - out * bh, 3.5, 0, 7); ctx.fill();
      H.textContent = `Push ${Math.round(mag * 100)}% → speed ${Math.round(out * 100)}%`;
    },
    dispose() { K.dispose(); }
  };
});
