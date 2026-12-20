// Demo manager: starts a demo when its stage nears the viewport, pauses it when it
// leaves, and fully disposes 3D demos that are far away (phones allow few WebGL contexts).
const factories = {};
export function register(name, factory, opts = {}) { factories[name] = { factory, heavy: !!opts.heavy }; }

const live = new Set();
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function mount(el) {
  const def = factories[el.dataset.demo];
  if (!def || el._demo) return;
  const load = el.querySelector('.load');
  try {
    const d = def.factory(el) || {};
    d.heavy = def.heavy; d.el = el; d.t = 0;
    el._demo = d; live.add(d);
    Promise.resolve(d.ready).then(() => load && load.remove(), e => { console.error(e); if (load) load.textContent = 'This demo could not start on this device.'; });
  } catch (e) { console.error(e); if (load) load.textContent = 'This demo could not start on this device.'; }
}
function unmount(el) {
  const d = el._demo; if (!d) return;
  live.delete(d); el._demo = null;
  try { d.dispose && d.dispose(); } catch (e) { console.error(e); }
}

export function start() {
  const near = new IntersectionObserver(es => {
    for (const e of es) {
      const el = e.target;
      if (e.isIntersecting) { mount(el); if (el._demo) el._demo.visible = true; }
      else if (el._demo) el._demo.visible = false;
    }
  }, { rootMargin: '250px 0px' });
  const far = new IntersectionObserver(es => {
    for (const e of es) if (!e.isIntersecting && e.target._demo && e.target._demo.heavy) unmount(e.target);
  }, { rootMargin: '1400px 0px' });
  for (const el of $$('[data-demo]')) {
    if (!el.querySelector('.load')) { const l = document.createElement('div'); l.className = 'load'; l.textContent = 'Loading…'; el.appendChild(l); }
    near.observe(el); far.observe(el);
  }
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    for (const d of live) if (d.visible && d.frame && !document.hidden) {
      try { d.t += dt; d.frame(dt, d.t); } catch (e) { console.error(e); d.frame = null; }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// 2D canvas helper with HiDPI and resize handling
export function canvas2d(el) {
  const c = document.createElement('canvas'); el.prepend(c);
  const ctx = c.getContext('2d');
  const s = { c, ctx, w: 1, h: 1, dpr: 1 };
  const fit = () => {
    const r = el.getBoundingClientRect(); s.dpr = Math.min(2, devicePixelRatio || 1);
    s.w = Math.max(1, r.width); s.h = Math.max(1, r.height);
    c.width = Math.round(s.w * s.dpr); c.height = Math.round(s.h * s.dpr);
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    s.onresize && s.onresize();
  };
  s.ro = new ResizeObserver(fit); s.ro.observe(el); fit();
  s.dispose = () => { s.ro.disconnect(); c.remove(); };
  return s;
}

export function hud(el, cls = '') {
  const h = document.createElement('div'); h.className = 'hud ' + cls; el.appendChild(h); return h;
}

// Segmented control and toggle helpers
export function seg(sel, cb) {
  const root = $(sel); if (!root) return;
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    for (const x of root.querySelectorAll('button')) x.classList.toggle('on', x === b);
    cb(b.dataset);
  });
  const on = root.querySelector('button.on'); return on ? on.dataset : {};
}
export function toggle(sel, cb) {
  const b = $(sel); if (!b) return false;
  b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); cb(v); });
  return b.getAttribute('aria-pressed') === 'true';
}
export const C = { bg: '#081a1d', ink: '#e9f2ef', mute: '#7fa7a1', coral: '#ff6c4f', aqua: '#6fd6c8', sun: '#ffc857', blue: '#6aa7ff', grey: '#5d7775', line: '#1d3b3f' };
export const rnd = (a, b) => a + Math.random() * (b - a);
