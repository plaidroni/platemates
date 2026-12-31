// Confetti made of tiny weight plates and strips of tape.
const COLORS = ['#D92D27', '#1F5BD8', '#F5B80B', '#128750', '#7A4BD6', '#FFFFFF'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let canvas, ctx, bits = [], raf = 0, last = 0;

function setup() {
  if (!canvas) {
    canvas = document.createElement('canvas'); canvas.className = 'confetti'; canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
  }
  // an open dialog sits above everything else, so draw inside it
  const host = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
  if (canvas.parentNode !== host) host.append(canvas);
  const d = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * d; canvas.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0);
}
const rnd = (a, b) => a + Math.random() * (b - a);
function add(x, y, vx, vy, colors) {
  bits.push({ x, y, vx, vy, r: rnd(4, 8), a: rnd(0, 6.3), va: rnd(-7, 7), tilt: rnd(0, 6.3), vt: rnd(3, 9), c: colors[(Math.random() * colors.length) | 0], plate: Math.random() < 0.6, life: rnd(2.2, 3.6) });
}
function frame(t) {
  const dt = Math.min(0.033, (t - last) / 1000 || 0.016); last = t;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  bits = bits.filter((b) => b.life > 0 && b.y < innerHeight + 30);
  for (const b of bits) {
    b.vy += 900 * dt; b.vx *= 1 - 1.4 * dt; b.vy *= 1 - 1.1 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.tilt += b.vt * dt; b.life -= dt;
    ctx.save(); ctx.globalAlpha = Math.min(1, b.life * 2); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(1, Math.cos(b.tilt)); ctx.fillStyle = b.c;
    ctx.beginPath();
    if (b.plate) { ctx.arc(0, 0, b.r, 0, 7); ctx.arc(0, 0, b.r * 0.34, 0, 7, true); } else ctx.rect(-b.r, -b.r * 0.4, b.r * 2, b.r * 0.8);
    ctx.fill('evenodd'); ctx.restore();
  }
  raf = bits.length ? requestAnimationFrame(frame) : (canvas.remove(), 0);
}
const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };

export function burst(el, n = 36, colors = COLORS) {
  if (calm.matches) return;
  setup();
  const r = el?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  for (let i = 0; i < n; i++) { const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), v = rnd(250, 780); add(r.left + r.width / 2, r.top + r.height / 2, Math.cos(a) * v, Math.sin(a) * v, colors); }
  run();
}
export function rain(n = 170) {
  if (calm.matches) return;
  setup();
  for (let i = 0; i < n; i++) { const left = i % 2; add(left ? -10 : innerWidth + 10, innerHeight * rnd(0.45, 0.8), (left ? 1 : -1) * rnd(150, 900), rnd(-1150, -450), COLORS); }
  run();
}
export const buzz = (p = 12) => { try { navigator.vibrate?.(p); } catch {} };
