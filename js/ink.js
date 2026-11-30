'use strict';
// ============================================================
//  Mürekkep görselleri: kağıt, fırça darbesi, lekeler, parçacıklar
// ============================================================
const PALETTES = [
  { name: 'BAHAR', paper: '#efe5cf', paper2: '#e2d3b3', ink: '#16120e', wash: 'rgba(22,18,14,', red: '#b8261c', accent: '#f0b3bd', accent2: '#e88d9c', amb: 'petal' },
  { name: 'GÜZ', paper: '#ecdcbd', paper2: '#dbc39b', ink: '#1a120c', wash: 'rgba(26,18,12,', red: '#a8221a', accent: '#c9532a', accent2: '#e0912f', amb: 'leaf' },
  { name: 'KIŞ', paper: '#e6e5df', paper2: '#cfd0cb', ink: '#101216', wash: 'rgba(16,18,22,', red: '#b0231c', accent: '#ffffff', accent2: '#dfe6ee', amb: 'snow' },
];
let PAL = PALETTES[0];

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------- kağıt dokusu ----------
function makePaper(pal, seed = 1) {
  const c = makeCanvas(W * LS, H * LS), x = c.getContext('2d');
  const R = mulberry32(seed);
  x.scale(LS, LS);
  x.fillStyle = pal.paper; x.fillRect(0, 0, W, H);
  // büyük lekeler
  for (let i = 0; i < 26; i++) {
    const px = R() * W, py = R() * H, r = 80 + R() * 260;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const dark = R() < 0.5;
    g.addColorStop(0, dark ? 'rgba(120,95,60,0.07)' : 'rgba(255,255,245,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // lifler
  x.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const px = R() * W, py = R() * H, a = R() * TAU, l = 4 + R() * 22;
    x.strokeStyle = R() < 0.6 ? 'rgba(110,85,55,0.10)' : 'rgba(255,255,255,0.22)';
    x.lineWidth = 0.4 + R() * 0.8;
    x.beginPath(); x.moveTo(px, py);
    x.quadraticCurveTo(px + Math.cos(a + 0.6) * l * 0.5, py + Math.sin(a + 0.6) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  // tanecikler
  for (let i = 0; i < 5000; i++) {
    x.fillStyle = R() < 0.5 ? 'rgba(80,60,40,0.08)' : 'rgba(255,255,255,0.12)';
    x.fillRect(R() * W, R() * H, 1 + R(), 1 + R());
  }
  // vinyet
  const g = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,40,20,0.30)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  return c;
}

// ---------- fırça darbesi ----------
// pts: [{x,y}], o: {w, color, alpha, seed, dry, taperIn, taperOut, upto(0..1)}
function brushStroke(ctx, pts, o) {
  const n = pts.length; if (n < 2) return;
  const R = mulberry32(o.seed || 7);
  const w0 = o.w || 8;
  // kümülatif uzunluk
  const cum = [0];
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  const L = cum[n - 1] || 1;
  const upto = o.upto == null ? 1 : o.upto;
  const maxS = L * upto;
  const tin = o.taperIn == null ? 26 : o.taperIn, tout = o.taperOut == null ? 60 : o.taperOut;
  const left = [], right = [];
  const noise = [];
  for (let i = 0; i < n; i++) noise.push(0.82 + R() * 0.36);
  for (let i = 0; i < n; i++) {
    if (cum[i] > maxS) break;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y; const l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
    const s = cum[i];
    let w = w0 * noise[i];
    w *= Math.min(1, 0.25 + s / tin * 0.75);
    w *= Math.min(1, 0.15 + (L - s) / tout * 0.85);
    left.push(pts[i].x - dy * w * 0.5, pts[i].y + dx * w * 0.5);
    right.push(pts[i].x + dy * w * 0.5, pts[i].y - dx * w * 0.5);
  }
  if (left.length < 4) return;
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  ctx.fillStyle = o.color || PAL.ink;
  ctx.beginPath(); ctx.moveTo(left[0], left[1]);
  for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
  for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
  ctx.closePath(); ctx.fill();
  // kuru fırça kılları
  if (o.dry) {
    ctx.strokeStyle = o.color || PAL.ink; ctx.lineCap = 'round';
    const cnt = o.dry;
    for (let k = 0; k < cnt; k++) {
      const off = (R() - 0.5) * w0 * 1.25;
      ctx.lineWidth = 0.6 + R() * 1.6;
      ctx.globalAlpha = (o.alpha == null ? 1 : o.alpha) * (0.35 + R() * 0.4);
      ctx.beginPath(); let pen = false;
      const startCut = R() * 0.3;
      for (let i = 0; i < n; i++) {
        if (cum[i] > maxS) break;
        if (cum[i] < L * startCut || R() < 0.06) { pen = false; continue; }
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        let dx = b.x - a.x, dy = b.y - a.y; const l = Math.sqrt(dx * dx + dy * dy) || 1; dx /= l; dy /= l;
        const x = pts[i].x - dy * off, y = pts[i].y + dx * off;
        if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// düzensiz mürekkep lekesi
function inkBlob(ctx, x, y, r, seed, color, alpha = 1) {
  const R = mulberry32(seed | 0);
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = i / n * TAU, rr = r * (0.72 + R() * 0.5);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}
// sıçrama: yön verilmiş
function splatter(ctx, x, y, ang, size, color, seed) {
  const R = mulberry32(seed | 0);
  inkBlob(ctx, x, y, size, seed, color, 0.85);
  inkBlob(ctx, x + rand(-3, 3), y + rand(-3, 3), size * 0.6, seed + 3, color, 0.5);
  const drops = 10 + Math.floor(R() * 10);
  for (let i = 0; i < drops; i++) {
    const a = ang + (R() - 0.5) * 1.3, d = size * (0.8 + R() * 3.5), r = size * (0.08 + R() * 0.22) * (1 - d / (size * 5));
    if (r <= 0.3) continue;
    ctx.globalAlpha = 0.85; ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, TAU); ctx.fill();
  }
  // çizgi akıntıları
  ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = ang + (R() - 0.5) * 0.8, d = size * (1.5 + R() * 2.5);
    ctx.globalAlpha = 0.6; ctx.lineWidth = 1 + R() * 2.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// fırçayla çember (ensō)
function ensoStroke(ctx, cx, cy, r, w, color, seed, upto = 1, alpha = 1, start = -2.2) {
  const pts = []; const R = mulberry32(seed);
  const span = TAU * 0.93 * upto;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const a = start + span * i / steps;
    const rr = r * (1 + (R() - 0.5) * 0.04);
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
  }
  brushStroke(ctx, pts, { w, color, alpha, seed, dry: 7, taperIn: 30, taperOut: r * 1.6 });
}

// ============================================================
//  Parçacıklar
// ============================================================
const Particles = {
  list: [],
  add(p) {
    if (this.list.length > 700) this.list.shift();
    p.t = 0; p.max = p.max || 1; p.drag = p.drag == null ? 2 : p.drag; p.grav = p.grav || 0;
    p.rot = p.rot || 0; p.vr = p.vr || 0; p.vx = p.vx || 0; p.vy = p.vy || 0;
    this.list.push(p); return p;
  },
  burst(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = (o.ang != null ? o.ang + (Math.random() - 0.5) * (o.spread || TAU) : Math.random() * TAU);
      const s = rand(o.smin || 60, o.smax || 300);
      this.add({ type: o.type || 'dot', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: rand(o.rmin || 1.5, o.rmax || 4), max: rand(o.lmin || 0.3, o.lmax || 0.8), color: o.color || PAL.ink, drag: o.drag == null ? 4 : o.drag, grav: o.grav || 0, stain: o.stain });
    }
  },
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt;
      if (p.t >= p.max) {
        if (p.stain && Game.stain) { const s = Game.stainCtx; s.globalAlpha = 0.5; s.fillStyle = p.color; s.beginPath(); s.arc(p.x, p.y, p.size * 0.8, 0, TAU); s.fill(); s.globalAlpha = 1; }
        L.splice(i, 1); continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
  },
  draw(ctx) {
    for (const p of this.list) {
      const f = 1 - p.t / p.max;
      if (p.type === 'dot') {
        ctx.globalAlpha = Math.min(1, f * 1.5); ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * f), 0, TAU); ctx.fill();
      } else if (p.type === 'spark') {
        ctx.globalAlpha = f; ctx.strokeStyle = p.color; ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
      } else if (p.type === 'ring') {
        ctx.globalAlpha = f * (p.alpha || 0.8); ctx.strokeStyle = p.color; ctx.lineWidth = p.size * f + 0.5;
        const r = p.r0 + (p.r1 - p.r0) * easeOutCubic(p.t / p.max);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
      } else if (p.type === 'petal') {
        ctx.globalAlpha = Math.min(1, f * 3) * 0.9; ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.5 * Math.abs(Math.cos(p.t * 3 + p.size)), 0, 0, TAU); ctx.fill();
        ctx.restore();
      } else if (p.type === 'blade') {
        ctx.globalAlpha = f; ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.beginPath(); ctx.ellipse(0, 0, 9, 3.5, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
};

// ortam: yaprak/kar
const Ambient = {
  list: [], timer: 0,
  reset() { this.list = []; for (let i = 0; i < 26; i++) this.spawn(true); },
  spawn(anywhere) {
    const t = PAL.amb;
    const p = { x: anywhere ? rand(0, W) : rand(-100, W), y: anywhere ? rand(0, H) : -20, rot: rand(0, TAU), vr: rand(-2, 2), t: rand(0, 10) };
    if (t === 'snow') { p.vx = rand(-15, 25); p.vy = rand(30, 70); p.size = rand(1.5, 3.5); p.color = pick([PAL.accent, PAL.accent2]); }
    else if (t === 'leaf') { p.vx = rand(20, 60); p.vy = rand(40, 80); p.size = rand(5, 8); p.color = pick([PAL.accent, PAL.accent2, '#8a3a1c']); }
    else { p.vx = rand(25, 70); p.vy = rand(25, 55); p.size = rand(3.5, 6); p.color = pick([PAL.accent, PAL.accent2]); }
    this.list.push(p);
  },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt;
      p.x += (p.vx + Math.sin(p.t * 1.3) * 25) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > H + 20 || p.x > W + 40) { this.list.splice(i, 1); this.spawn(false); }
    }
  },
  draw(ctx) {
    const snow = PAL.amb === 'snow', leaf = PAL.amb === 'leaf';
    for (const p of this.list) {
      ctx.fillStyle = p.color; ctx.globalAlpha = 0.75;
      if (snow) { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill(); continue; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      const sq = Math.abs(Math.cos(p.t * 2.2));
      if (leaf) {
        ctx.beginPath(); ctx.moveTo(-p.size, 0); ctx.quadraticCurveTo(0, -p.size * 0.7 * sq, p.size, 0); ctx.quadraticCurveTo(0, p.size * 0.7 * sq, -p.size, 0); ctx.fill();
      } else {
        ctx.beginPath(); ctx.ellipse(0, 0, p.size, p.size * 0.55 * sq + 0.5, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
};

// uçan yazılar
const Floaters = {
  list: [],
  add(x, y, text, o = {}) { this.list.push({ x, y, text, t: 0, max: o.max || 1.1, size: o.size || 22, color: o.color || PAL.ink, vy: o.vy == null ? -40 : o.vy, font: o.font || 'serif', pop: o.pop == null ? 1 : o.pop }); },
  update(dt) { for (let i = this.list.length - 1; i >= 0; i--) { const f = this.list[i]; f.t += dt; f.y += f.vy * dt; if (f.t > f.max) this.list.splice(i, 1); } },
  draw(ctx) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of this.list) {
      const k = f.t / f.max;
      const sc = f.pop ? (k < 0.15 ? easeOutBack(k / 0.15) : 1) : 1;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.save(); ctx.translate(f.x, f.y); ctx.scale(sc, sc);
      ctx.font = `bold ${f.size}px ${FONT_TITLE}`;
      ctx.lineWidth = 4; ctx.strokeStyle = PAL.paper; ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
};

const FONT_TITLE = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
const FONT_JP = '"Yu Mincho", "YuMincho", "MS Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif';
