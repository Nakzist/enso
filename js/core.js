'use strict';
// ============================================================
//  ENSŌ — core: sabitler, matematik, geometri, girdi
// ============================================================
const W = 1280, H = 720, TAU = Math.PI * 2;
const LS = 1.5; // offscreen katman çözünürlük çarpanı

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function chance(p) { return Math.random() < p; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function dist(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
function dist2(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }
function angTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function approach(v, t, d) { return v < t ? Math.min(v + d, t) : Math.max(v - d, t); }
function damp(a, b, k, dt) { return lerp(a, b, 1 - Math.exp(-k * dt)); }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOut(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------- geometri ----------
function distToSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + dx * t - px, y = ay + dy * t - py;
  return Math.sqrt(x * x + y * y);
}
function closestOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  return { x: ax + dx * t, y: ay + dy * t, t };
}
// iki doğru parçası kesişimi: ab üzerindeki t veya -1
function segInter(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-9) return -1;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return t;
  return -1;
}
// doğru parçasının çembere ilk girişi
function segCircleT(ax, ay, bx, by, cx, cy, r) {
  const dx = bx - ax, dy = by - ay, fx = ax - cx, fy = ay - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy; if (a < 1e-9) return -1;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c; if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return (t >= 0 && t <= 1) ? t : -1;
}
// Liang–Barsky
function segRectT(ax, ay, bx, by, rx, ry, rw, rh) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
  const p = [-dx, dx, -dy, dy], q = [ax - rx, rx + rw - ax, ay - ry, ry + rh - ay];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return -1; }
    else {
      const r = q[i] / p[i];
      if (p[i] < 0) { if (r > t1) return -1; if (r > t0) t0 = r; }
      else { if (r < t0) return -1; if (r < t1) t1 = r; }
    }
  }
  return t0;
}
// kapsül (kalın doğru parçası) ile segment: kaba örnekleme
function segCapsuleT(ax, ay, bx, by, c, pad) {
  const len = dist(ax, ay, bx, by); const n = Math.max(1, Math.ceil(len / 4));
  for (let i = 0; i <= n; i++) {
    const t = i / n; const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (distToSeg(x, y, c.ax, c.ay, c.bx, c.by) < c.r + pad) return t;
  }
  return -1;
}
function pointInPoly(x, y, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
  }
  return ins;
}
function polyArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y);
  return Math.abs(a / 2);
}
function polyCentroid(poly) {
  let x = 0, y = 0; for (const p of poly) { x += p.x; y += p.y; }
  return { x: x / poly.length, y: y / poly.length };
}

// ============================================================
//  Girdi
// ============================================================
const Input = {
  keys: {}, pressed: {}, mx: W / 2, my: H / 2,
  mDown: [false, false, false], mPressed: [false, false, false], mReleased: [false, false, false],
  view: { s: 1, ox: 0, oy: 0 }, anyPressed: false, wheel: 0,
  init(canvas) {
    window.addEventListener('keydown', e => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.keys[e.code]) { this.pressed[e.code] = true; this.anyPressed = true; }
      this.keys[e.code] = true;
      SFX.unlock();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
    const pos = e => {
      this.mx = (e.clientX - this.view.ox) / this.view.s;
      this.my = (e.clientY - this.view.oy) / this.view.s;
    };
    canvas.addEventListener('mousemove', pos);
    window.addEventListener('mousemove', pos);
    canvas.addEventListener('mousedown', e => {
      pos(e); e.preventDefault();
      if (!this.mDown[e.button]) this.mPressed[e.button] = true;
      this.mDown[e.button] = true; this.anyPressed = true;
      SFX.unlock();
    });
    window.addEventListener('mouseup', e => {
      if (this.mDown[e.button]) this.mReleased[e.button] = true;
      this.mDown[e.button] = false;
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('blur', () => {
      for (const k in this.keys) this.keys[k] = false;
      for (let i = 0; i < 3; i++) { if (this.mDown[i]) this.mReleased[i] = true; this.mDown[i] = false; }
      if (typeof Game !== 'undefined') Game.onBlur();
    });
  },
  setView(s, ox, oy) { this.view.s = s; this.view.ox = ox; this.view.oy = oy; },
  down(code) { return !!this.keys[code] || !!this.padKeys[code]; },
  // ---------- gamepad ----------
  padKeys: {}, padPrev: [], padActive: false,
  pollPad(dt) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null; for (const p of pads) if (p && p.connected) { gp = p; break; }
    this.padKeys = {};
    if (!gp) return;
    const b = i => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
    const dz = v => Math.abs(v) < 0.18 ? 0 : v;
    const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    const any = lx || ly || rx || ry || gp.buttons.some(x => x.pressed);
    if (any) this.padActive = true;
    if (!this.padActive) return;
    this.padKeys.KeyA = lx < -0.3 || b(14); this.padKeys.KeyD = lx > 0.3 || b(15);
    this.padKeys.KeyW = ly < -0.3 || b(12); this.padKeys.KeyS = ly > 0.3 || b(13);
    // sağ çubuk imleci hareket ettirir
    if (rx || ry) {
      const sp = 1100 * dt;
      this.mx = clamp(this.mx + rx * Math.abs(rx) * sp, 0, W); this.my = clamp(this.my + ry * Math.abs(ry) * sp, 0, H);
    }
    const edge = (i, fn) => { const now = b(i); if (now && !this.padPrev[i]) fn(true); if (!now && this.padPrev[i]) fn(false); this.padPrev[i] = now; };
    // RT / RB: fırça (sol tık)
    const brush = b(7) || b(5);
    if (brush && !this.mDown[0]) { this.mPressed[0] = true; this.mDown[0] = true; this._padBrush = true; SFX.unlock(); }
    if (!brush && this._padBrush) { this.mDown[0] = false; this.mReleased[0] = true; this._padBrush = false; }
    edge(6, d => { if (d) this.mPressed[2] = true; });          // LT: iptal
    edge(4, d => { if (d) this.mPressed[2] = true; });          // LB: iptal
    edge(0, d => { if (d) { this.pressed.Space = true; this.mPressed[0] = this.mPressed[0] || (typeof Game !== 'undefined' && Game.state !== 'play'); SFX.unlock(); } }); // A
    edge(9, d => { if (d) this.pressed.Escape = true; });       // Start
    edge(1, d => { if (d) this.pressed.KeyR = true; });         // B
  },
  hit(code) { return !!this.pressed[code]; },
  endStep() {
    this.pressed = {}; this.anyPressed = false;
    this.mPressed = [false, false, false]; this.mReleased = [false, false, false];
  }
};
