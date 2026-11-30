'use strict';
// ============================================================
//  Dünya yardımcıları, oyuncu, mermiler, cesetler
// ============================================================
const ARENA = { x0: 34, y0: 34, x1: W - 34, y1: H - 34 };

const World = {
  // segment üzerinde ilk duvar çarpışması (t) veya -1
  blockT(ax, ay, bx, by, pad, opts = {}) {
    const R = Game.room; let best = -1;
    const upd = t => { if (t >= 0 && (best < 0 || t < best)) best = t; };
    { // arena kenarı: segmentin iç dikdörtgenden çıktığı t
      const x0 = ARENA.x0 + pad, x1 = ARENA.x1 - pad, y0 = ARENA.y0 + pad, y1 = ARENA.y1 - pad;
      if (ax < x0 || ax > x1 || ay < y0 || ay > y1) upd(0);
      else if (bx < x0 || bx > x1 || by < y0 || by > y1) {
        const dx = bx - ax, dy = by - ay; let t = 1;
        if (dx > 0) t = Math.min(t, (x1 - ax) / dx); else if (dx < 0) t = Math.min(t, (x0 - ax) / dx);
        if (dy > 0) t = Math.min(t, (y1 - ay) / dy); else if (dy < 0) t = Math.min(t, (y0 - ay) / dy);
        upd(Math.max(0, t));
      }
    }
    for (const r of R.rocks) upd(segCircleT(ax, ay, bx, by, r.x, r.y, r.r + pad));
    for (const q of R.rects) upd(segRectT(ax, ay, bx, by, q.x - pad, q.y - pad, q.w + pad * 2, q.h + pad * 2));
    for (const c of R.caps) {
      if (c.bulletOnly) { if (opts.bullet) upd(segCapsuleT(ax, ay, bx, by, c, pad)); }
      else if (c.solid) upd(segCapsuleT(ax, ay, bx, by, c, pad));
    }
    return best;
  },
  inWall(x, y, pad) {
    const R = Game.room;
    if (x < ARENA.x0 + pad || x > ARENA.x1 - pad || y < ARENA.y0 + pad || y > ARENA.y1 - pad) return true;
    for (const r of R.rocks) if (dist2(x, y, r.x, r.y) < (r.r + pad) * (r.r + pad)) return true;
    for (const q of R.rects) if (x > q.x - pad && x < q.x + q.w + pad && y > q.y - pad && y < q.y + q.h + pad) return true;
    return false;
  },
  pushOut(e, r) {
    const R = Game.room;
    for (const k of R.rocks) {
      const d = dist(e.x, e.y, k.x, k.y), m = k.r + r;
      if (d < m && d > 0.001) { e.x = k.x + (e.x - k.x) / d * m; e.y = k.y + (e.y - k.y) / d * m; }
    }
    for (const q of R.rects) {
      const cx = clamp(e.x, q.x, q.x + q.w), cy = clamp(e.y, q.y, q.y + q.h);
      const d = dist(e.x, e.y, cx, cy);
      if (d < r) {
        if (d > 0.001) { e.x = cx + (e.x - cx) / d * r; e.y = cy + (e.y - cy) / d * r; }
        else { // içeride: en yakın kenara it
          const l = e.x - q.x, ri = q.x + q.w - e.x, t = e.y - q.y, b = q.y + q.h - e.y; const m = Math.min(l, ri, t, b);
          if (m === l) e.x = q.x - r; else if (m === ri) e.x = q.x + q.w + r; else if (m === t) e.y = q.y - r; else e.y = q.y + q.h + r;
        }
      }
    }
    for (const c of R.caps) {
      if (!c.solid || c.bulletOnly) continue;
      const p = closestOnSeg(e.x, e.y, c.ax, c.ay, c.bx, c.by); const d = dist(e.x, e.y, p.x, p.y), m = c.r + r;
      if (d < m && d > 0.001) { e.x = p.x + (e.x - p.x) / d * m; e.y = p.y + (e.y - p.y) / d * m; }
    }
    e.x = clamp(e.x, ARENA.x0 + r, ARENA.x1 - r); e.y = clamp(e.y, ARENA.y0 + r, ARENA.y1 - r);
  },
  freeSpot(minDistFromPlayer = 240, pad = 22) {
    const p = Game.player;
    for (let i = 0; i < 200; i++) {
      const x = rand(ARENA.x0 + 50, ARENA.x1 - 50), y = rand(ARENA.y0 + 50, ARENA.y1 - 50);
      if (this.inWall(x, y, pad)) continue;
      if (p && dist(x, y, p.x, p.y) < minDistFromPlayer) continue;
      let ok = true; for (const e of Game.enemies) if (dist2(x, y, e.x, e.y) < 50 * 50) { ok = false; break; }
      if (ok) return { x, y };
    }
    return { x: W * 0.75, y: H / 2 };
  },
  inPuddle(x, y) { for (const p of Game.room.puddles) if (dist2(x, y, p.x, p.y) < p.r * p.r) return true; return false; },
};

// ============================================================
//  Oyuncu
// ============================================================
class Player {
  constructor(st) {
    this.st = st; this.x = 160; this.y = H / 2; this.r = 11; this.hitR = 6;
    this.vx = 0; this.vy = 0; this.hp = st.maxHp; this.ink = st.maxInk;
    this.state = 'move'; this.path = []; this.loops = []; this.cum = []; this.pathLen = 0;
    this.invuln = 0; this.dodgeT = 0; this.dodgeCd = 0; this.staggerT = 0; this.dashCd = 0;
    this.face = 0; this.blocked = false; this.after = []; this.scarf = []; this.t = 0; this.flash = 0;
    for (let i = 0; i < 7; i++) this.scarf.push({ x: this.x, y: this.y });
    this.combo = 0; this.lastDashDir = 0; this.inkFlash = 0;
  }
  resetRoom(x, y) {
    this.x = x; this.y = y; this.vx = this.vy = 0; this.state = 'move'; this.ink = this.st.maxInk;
    this.invuln = 0.6; this.path = []; this.loops = [];
    for (const s of this.scarf) { s.x = x; s.y = y; }
  }
  update(dt, wdt) {
    const st = this.st; this.t += dt;
    this.invuln -= wdt; this.dodgeCd -= wdt; this.dashCd -= dt; this.flash -= dt; this.inkFlash -= dt;
    if (this.state !== 'draw' && this.state !== 'dash') this.face = angTo(this.x, this.y, Input.mx, Input.my);
    switch (this.state) {
      case 'move': this.updateMove(wdt); break;
      case 'draw': this.updateDraw(dt); break;
      case 'dash': this.updateDash(dt); break;
      case 'dodge':
        this.dodgeT -= wdt; this.x += this.vx * wdt; this.y += this.vy * wdt; World.pushOut(this, this.r);
        if (Math.random() < 0.6) this.after.push({ x: this.x, y: this.y, t: 0 });
        if (this.dodgeT <= 0) { this.state = 'move'; this.vx *= 0.25; this.vy *= 0.25; }
        break;
      case 'stagger':
        this.staggerT -= wdt; const k = Math.exp(-8 * wdt); this.vx *= k; this.vy *= k;
        this.x += this.vx * wdt; this.y += this.vy * wdt; World.pushOut(this, this.r);
        if (this.staggerT <= 0) this.state = 'move';
        break;
    }
    // atkı fiziği
    const sx = this.x - Math.cos(this.face) * 5, sy = this.y - Math.sin(this.face) * 5 - 3;
    this.scarf[0].x = sx; this.scarf[0].y = sy;
    for (let i = 1; i < this.scarf.length; i++) {
      const a = this.scarf[i - 1], b = this.scarf[i];
      b.x += Math.sin(this.t * 6 + i) * 0.4 - 0.15; b.y += 0.25;
      const d = dist(a.x, a.y, b.x, b.y), L = 5.5;
      if (d > L) { b.x = a.x + (b.x - a.x) / d * L; b.y = a.y + (b.y - a.y) / d * L; }
    }
    for (let i = this.after.length - 1; i >= 0; i--) { this.after[i].t += dt; if (this.after[i].t > 0.25) this.after.splice(i, 1); }
  }
  updateMove(wdt) {
    const st = this.st;
    let ix = 0, iy = 0;
    if (Input.down('KeyW') || Input.down('ArrowUp')) iy -= 1;
    if (Input.down('KeyS') || Input.down('ArrowDown')) iy += 1;
    if (Input.down('KeyA') || Input.down('ArrowLeft')) ix -= 1;
    if (Input.down('KeyD') || Input.down('ArrowRight')) ix += 1;
    const l = Math.sqrt(ix * ix + iy * iy); if (l > 0) { ix /= l; iy /= l; }
    const puddle = World.inPuddle(this.x, this.y);
    const sp = 250 * (puddle ? 0.5 : 1);
    this.vx = damp(this.vx, ix * sp, 16, wdt); this.vy = damp(this.vy, iy * sp, 16, wdt);
    this.x += this.vx * wdt; this.y += this.vy * wdt; World.pushOut(this, this.r);
    if (!puddle) this.ink = Math.min(st.maxInk, this.ink + st.inkRegen * wdt);
    // kaçınma
    if (Input.hit('Space') && this.dodgeCd <= 0) {
      if (this.ink >= st.dodgeCost) {
        let dx = ix, dy = iy; if (l === 0) { dx = Math.cos(this.face); dy = Math.sin(this.face); }
        this.state = 'dodge'; this.dodgeT = 0.13; this.vx = dx * 1050; this.vy = dy * 1050;
        this.invuln = Math.max(this.invuln, 0.22); this.ink -= st.dodgeCost; this.dodgeCd = 0.3;
        SFX.dodge();
        if (st.decoy) Game.decoy = { x: this.x, y: this.y, t: 1.8, r: 11 };
        Particles.burst(this.x, this.y, 6, { color: PAL.ink, smin: 40, smax: 120, rmin: 1, rmax: 2.5 });
      } else { this.inkFlash = 0.4; }
    }
    if (Input.mPressed[0]) this.wantDraw = 0.18;
    this.wantDraw = (this.wantDraw || 0) - wdt;
    if ((Input.mPressed[0] || (this.wantDraw > 0 && Input.mDown[0])) && this.dashCd <= 0) {
      this.wantDraw = 0;
      if (this.ink > 40) this.startDraw(); else { this.inkFlash = 0.4; SFX.warn(); }
    }
  }
  startDraw() {
    this.state = 'draw'; this.path = [{ x: this.x, y: this.y }]; this.pathLen = 0; this.loops = []; this.blocked = false;
    this.spent = 0; SFX.drawStart();
  }
  cancelDraw() {
    this.ink = Math.min(this.st.maxInk, this.ink + this.spent); this.state = 'move'; this.path = []; this.loops = [];
  }
  updateDraw(dt) {
    const st = this.st;
    this.ink -= st.breath * dt;
    if (Input.mPressed[2]) { this.cancelDraw(); return; }
    // yolu fareye doğru uzat
    const STEP = 7;
    let last = this.path[this.path.length - 1];
    const tx = clamp(Input.mx, ARENA.x0 + this.r, ARENA.x1 - this.r), ty = clamp(Input.my, ARENA.y0 + this.r, ARENA.y1 - this.r);
    let d = dist(last.x, last.y, tx, ty), steps = 0;
    this.blocked = false;
    while (d > STEP && steps < 90) {
      if (this.ink < STEP) { this.blocked = true; break; }
      const nx = last.x + (tx - last.x) / d * STEP, ny = last.y + (ty - last.y) / d * STEP;
      if (World.blockT(last.x, last.y, nx, ny, this.r - 3) >= 0) { this.blocked = true; break; }
      // kendini kesme → döngü
      const n = this.path.length;
      for (let j = 0; j < n - 3; j++) {
        const a = this.path[j], b = this.path[j + 1];
        const t = segInter(last.x, last.y, nx, ny, a.x, a.y, b.x, b.y);
        if (t >= 0) {
          const ip = { x: last.x + (nx - last.x) * t, y: last.y + (ny - last.y) * t };
          const poly = [ip].concat(this.path.slice(j + 1));
          if (polyArea(poly) > 1400) { this.loops.push(poly); SFX.cut(); }
          break;
        }
      }
      const np = { x: nx, y: ny };
      this.path.push(np); this.ink -= STEP; this.spent += STEP; this.pathLen += STEP;
      last = np; d = dist(last.x, last.y, tx, ty); steps++;
    }
    if (!Input.mDown[0] || this.ink <= 0) this.release();
  }
  release() {
    if (this.ink < 0) this.ink = 0;
    if (this.pathLen < 22) { this.cancelDraw(); return; }
    const p = this.path, n = p.length;
    // cumulative
    this.cum = [0]; for (let i = 1; i < n; i++) this.cum[i] = this.cum[i - 1] + dist(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y);
    const L = this.cum[n - 1];
    // ucu yakın bir noktaya kapanırsa → ensō
    const e = p[n - 1];
    for (let i = 0; i < n - 1; i++) {
      if (L - this.cum[i] < 150) break;
      if (dist(p[i].x, p[i].y, e.x, e.y) < this.st.snapR) {
        const poly = p.slice(i);
        if (polyArea(poly) > 1400) this.loops.push(poly);
        break;
      }
    }
    this.state = 'dash'; this.dashD = 0; this.segI = 0; this.sid = Game.newStroke(); this.combo = 0;
    this.dashKills = 0;
    Game.roomStats.strokes.push(p.map(q => ({ x: q.x, y: q.y })));
    SFX.dash();
  }
  pointAt(d) {
    const p = this.path, c = this.cum;
    while (this.segI < p.length - 2 && c[this.segI + 1] < d) this.segI++;
    const i = this.segI, seg = (c[i + 1] - c[i]) || 1, t = clamp((d - c[i]) / seg, 0, 1);
    return { x: p[i].x + (p[i + 1].x - p[i].x) * t, y: p[i].y + (p[i + 1].y - p[i].y) * t };
  }
  updateDash(dt) {
    const L = this.cum[this.cum.length - 1];
    let remain = this.st.dashSpeed * dt;
    while (remain > 0 && this.state === 'dash') {
      const step = Math.min(remain, 9); remain -= step;
      const nd = Math.min(this.dashD + step, L);
      const q = this.pointAt(nd);
      const ang = angTo(this.x, this.y, q.x, q.y);
      const res = Game.sweep(this.x, this.y, q.x, q.y, this.sid, this, this.st.slashR);
      if (res === 'block') {
        this.state = 'stagger'; this.staggerT = 0.42; this.vx = -Math.cos(ang) * 420; this.vy = -Math.sin(ang) * 420;
        this.invuln = Math.max(this.invuln, 0.12);
        Game.addTrail(this.path.slice(0, this.segI + 2));
        this.loops = [];
        Game.endStroke(this, false);
        return;
      }
      this.lastDashDir = ang;
      this.x = q.x; this.y = q.y; this.dashD = nd;
      this.after.push({ x: this.x, y: this.y, t: 0 });
      if (nd >= L) { this.endDash(); return; }
    }
  }
  endDash() {
    this.state = 'move'; this.invuln = Math.max(this.invuln, 0.18); this.dashCd = 0.1;
    this.vx = Math.cos(this.lastDashDir) * 160; this.vy = Math.sin(this.lastDashDir) * 160;
    Game.addTrail(this.path);
    for (const poly of this.loops) Game.applyEnso(poly, this.sid);
    Game.endStroke(this, true);
    this.path = []; this.loops = [];
  }
  hurt(src) {
    if (this.invuln > 0 || this.state === 'dash' || Game.state !== 'play') return false;
    if (this.st.paperShield && !Game.roomStats.shieldUsed) {
      Game.roomStats.shieldUsed = true; this.invuln = 1.0;
      Floaters.add(this.x, this.y - 30, '紙', { color: PAL.red, size: 34 });
      Particles.burst(this.x, this.y, 18, { color: '#fff', smin: 80, smax: 260, rmin: 2, rmax: 4 });
      SFX.clang(); Game.shake(6);
      return false;
    }
    this.hp -= 1; this.invuln = 1.3; this.flash = 0.3;
    if (this.state === 'draw') this.cancelDraw();
    Game.onPlayerHurt(this, src);
    return true;
  }
  drawBody(ctx, alpha = 1) {
    // atkı
    brushStroke(ctx, this.scarf, { w: 6, color: PAL.red, alpha: alpha, seed: 3, taperIn: 4, taperOut: 30 });
    // gövde
    ctx.globalAlpha = alpha;
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = i / 12 * TAU, rr = this.r * (1 + Math.sin(this.t * 7 + i * 2.1) * 0.05);
      const px = this.x + Math.cos(a) * rr, py = this.y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.fill();
    // hasır şapka
    ctx.beginPath(); ctx.moveTo(this.x - 15, this.y - 4); ctx.lineTo(this.x, this.y - 17); ctx.lineTo(this.x + 15, this.y - 4);
    ctx.quadraticCurveTo(this.x, this.y - 8, this.x - 15, this.y - 4); ctx.fill();
    // kılıç
    const fx = Math.cos(this.face), fy = Math.sin(this.face);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(this.x + fx * 8, this.y + fy * 8); ctx.lineTo(this.x + fx * 27, this.y + fy * 27); ctx.stroke();
    ctx.strokeStyle = PAL.paper; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(this.x + fx * 13, this.y + fy * 13); ctx.lineTo(this.x + fx * 25, this.y + fy * 25); ctx.stroke();
    // göz
    ctx.fillStyle = PAL.paper;
    ctx.beginPath(); ctx.arc(this.x + fx * 5 - fy * 3, this.y + fy * 5 + fx * 3 - 1, 1.6, 0, TAU); ctx.arc(this.x + fx * 5 + fy * 3, this.y + fy * 5 - fx * 3 - 1, 1.6, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  draw(ctx) {
    // ardıl görüntüler
    for (const a of this.after) {
      ctx.globalAlpha = (1 - a.t / 0.25) * 0.35; ctx.fillStyle = PAL.ink;
      ctx.beginPath(); ctx.arc(a.x, a.y, this.r * 0.9, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.invuln > 0 && this.state === 'move' && Math.floor(this.t * 20) % 2 === 0 && this.invuln > 0.25) {
      this.drawBody(ctx, 0.35);
    } else this.drawBody(ctx);
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash / 0.3; ctx.fillStyle = PAL.red;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.r + 4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  // isabet önizlemesi: yol kimi kesecek, kim engelleyecek
  drawPreview(ctx) {
    const P = this.path, sr = this.st.slashR;
    const hits = [];
    for (const e of Game.enemies) {
      if (e.dead || e.spawnT > 0 || e.untouchable()) continue;
      const rr = e.r + sr;
      for (let i = 0; i < P.length - 1; i++) {
        if (distToSeg(e.x, e.y, P[i].x, P[i].y, P[i + 1].x, P[i + 1].y) < rr) { hits.push({ e, i, blocked: e.blockCheck(P[i].x, P[i].y) }); break; }
      }
    }
    let stopAt = Infinity;
    for (const h of hits) if (h.blocked) stopAt = Math.min(stopAt, h.i);
    for (const h of hits) {
      const e = h.e;
      if (h.blocked && h.i === stopAt) {
        const x = e.x, y = e.y - e.r - 14;
        for (const [col, lw] of [[PAL.ink, 4], [PAL.red, 2]]) {
          ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.globalAlpha = 0.95;
          ctx.beginPath(); ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y + 7); ctx.moveTo(x + 7, y - 7); ctx.lineTo(x - 7, y + 7); ctx.stroke();
        }
      } else if (h.i > stopAt) {
        ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.3; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 7, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      } else if (!h.blocked) {
        const pulse = 1 + Math.sin(this.t * 14) * 0.08;
        ctx.strokeStyle = PAL.red; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(e.x, e.y, (e.r + 7) * pulse, 0, TAU); ctx.stroke();
        ctx.lineWidth = 1; ctx.beginPath();
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; ctx.moveTo(e.x + Math.cos(a) * (e.r + 9), e.y + Math.sin(a) * (e.r + 9)); ctx.lineTo(e.x + Math.cos(a) * (e.r + 16), e.y + Math.sin(a) * (e.r + 16)); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }
  // çizim önizlemesi (yol)
  drawPath(ctx) {
    if (this.state === 'dash' && this.path.length > 2) {
      // atılırken kalan yol: tüketilen mürekkep
      const rest = this.path.slice(this.segI + 1); rest.unshift({ x: this.x, y: this.y });
      if (rest.length > 1) brushStroke(ctx, rest, { w: 4, color: PAL.ink, alpha: 0.5, seed: 11, taperIn: 2, taperOut: 10 });
      return;
    }
    if (this.state !== 'draw' || this.path.length < 2) return;
    for (const poly of this.loops) {
      ctx.globalAlpha = 0.16 + Math.sin(this.t * 10) * 0.05; ctx.fillStyle = PAL.red;
      ctx.beginPath(); ctx.moveTo(poly[0].x, poly[0].y); for (const p of poly) ctx.lineTo(p.x, p.y); ctx.closePath(); ctx.fill();
      const c = polyCentroid(poly);
      ctx.globalAlpha = 0.55; ctx.fillStyle = PAL.red; ctx.font = `bold 30px ${FONT_JP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('円', c.x, c.y);
    }
    ctx.globalAlpha = 1;
    this.drawPreview(ctx);
    brushStroke(ctx, this.path, { w: 5, color: PAL.ink, alpha: 0.85, seed: 11, taperIn: 8, taperOut: 10 });
    const e = this.path[this.path.length - 1];
    // kapanış ipucu
    if (this.path.length > 20) {
      let L = this.pathLen;
      for (let i = 0; i < this.path.length; i += 2) {
        if (L - i * 7 < 150) break;
        if (dist(this.path[i].x, this.path[i].y, e.x, e.y) < this.st.snapR) {
          ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
          ctx.beginPath(); ctx.arc(this.path[i].x, this.path[i].y, 10 + Math.sin(this.t * 14) * 2, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
          break;
        }
      }
    }
    // uç
    ctx.fillStyle = this.blocked ? PAL.red : PAL.ink;
    ctx.beginPath(); ctx.arc(e.x, e.y, this.blocked ? 6 : 4, 0, TAU); ctx.fill();
    if (this.blocked) {
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(e.x - 6, e.y - 6); ctx.lineTo(e.x + 6, e.y + 6); ctx.moveTo(e.x + 6, e.y - 6); ctx.lineTo(e.x - 6, e.y + 6); ctx.stroke();
    }
  }
}

// ============================================================
//  Yankı (gölge tekrarı)
// ============================================================
class Echo {
  constructor(path, cum, speed, slashR) {
    this.path = path; this.cum = cum; this.speed = speed; this.d = 0; this.segI = 0; this.wait = 0.4;
    this.sid = Game.newStroke(); this.slashR = slashR; this.done = false; this.x = path[0].x; this.y = path[0].y; this.after = [];
    this.st = { slashR }; this.isEcho = true;
  }
  update(dt, wdt) {
    if (this.wait > 0) { this.wait -= wdt; return; }
    const L = this.cum[this.cum.length - 1];
    let remain = this.speed * dt * 0.8;
    while (remain > 0 && !this.done) {
      const step = Math.min(remain, 9); remain -= step;
      const nd = Math.min(this.d + step, L);
      while (this.segI < this.path.length - 2 && this.cum[this.segI + 1] < nd) this.segI++;
      const i = this.segI, seg = (this.cum[i + 1] - this.cum[i]) || 1, t = clamp((nd - this.cum[i]) / seg, 0, 1);
      const qx = this.path[i].x + (this.path[i + 1].x - this.path[i].x) * t, qy = this.path[i].y + (this.path[i + 1].y - this.path[i].y) * t;
      const res = Game.sweep(this.x, this.y, qx, qy, this.sid, this, this.slashR);
      if (res === 'block') { this.done = true; break; }
      this.x = qx; this.y = qy; this.d = nd; this.after.push({ x: qx, y: qy, t: 0 });
      if (nd >= L) this.done = true;
    }
    for (let k = this.after.length - 1; k >= 0; k--) { this.after[k].t += dt; if (this.after[k].t > 0.3) this.after.splice(k, 1); }
  }
  draw(ctx) {
    for (const a of this.after) { ctx.globalAlpha = (1 - a.t / 0.3) * 0.3; ctx.fillStyle = '#3b3550'; ctx.beginPath(); ctx.arc(a.x, a.y, 9, 0, TAU); ctx.fill(); }
    if (this.wait <= 0 && !this.done) { ctx.globalAlpha = 0.6; ctx.fillStyle = '#3b3550'; ctx.beginPath(); ctx.arc(this.x, this.y, 11, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}

// ============================================================
//  Mermiler
// ============================================================
class Bullet {
  constructor(x, y, ang, speed, o = {}) {
    this.x = x; this.y = y; this.vx = Math.cos(ang) * speed; this.vy = Math.sin(ang) * speed;
    this.r = o.r || 6; this.kind = o.kind || 'orb'; this.enemy = o.enemy !== false; this.life = o.life || 6;
    this.owner = o.owner || null; this.dead = false; this.t = 0; this.accel = o.accel || 0; this.curve = o.curve || 0;
    this.pierce = !!o.pierce;
  }
  update(dt) {
    this.t += dt; this.life -= dt; if (this.life <= 0) { this.dead = true; return; }
    if (this.curve) { const a = Math.atan2(this.vy, this.vx) + this.curve * dt, s = Math.hypot(this.vx, this.vy); this.vx = Math.cos(a) * s; this.vy = Math.sin(a) * s; }
    if (this.accel) { const s = Math.hypot(this.vx, this.vy), ns = Math.max(20, s + this.accel * dt); this.vx *= ns / s; this.vy *= ns / s; }
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    const bt = World.blockT(this.x, this.y, nx, ny, 0, { bullet: this.enemy });
    if (bt >= 0 && !this.pierce) {
      this.x += (nx - this.x) * bt; this.y += (ny - this.y) * bt; this.dead = true;
      Particles.burst(this.x, this.y, 5, { color: this.enemy ? PAL.red : PAL.ink, smin: 40, smax: 140, rmin: 1, rmax: 2.5, lmax: 0.4 });
      return;
    }
    this.x = nx; this.y = ny;
  }
  draw(ctx) {
    const a = Math.atan2(this.vy, this.vx);
    const col = this.enemy ? PAL.red : '#2b2440';
    if (this.kind === 'arrow') {
      ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(a);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(0, -4.5); ctx.lineTo(0, 4.5); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(-27, -4); ctx.moveTo(-22, 0); ctx.lineTo(-27, 4); ctx.stroke();
      ctx.restore();
    } else if (this.kind === 'crescent') {
      ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(a);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, this.r * 1.3, -1.3, 1.3); ctx.arc(-this.r * 0.6, 0, this.r * 1.1, 1.2, -1.2, true); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(this.x, this.y, this.r + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = this.enemy ? PAL.ink : PAL.paper; ctx.beginPath(); ctx.arc(this.x, this.y, this.r * 0.5, 0, TAU); ctx.fill();
      // iz
      ctx.globalAlpha = 0.35; ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(this.x - this.vx * 0.03, this.y - this.vy * 0.03, this.r * 0.7, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
}

// ============================================================
//  İkiye bölünmüş cesetler
// ============================================================
class Corpse {
  constructor(e, ang) {
    this.e = e; this.x = e.x; this.y = e.y; this.ang = ang; this.t = 0; this.max = 1.1; this.sep = 0;
    this.nx = Math.cos(ang + Math.PI / 2); this.ny = Math.sin(ang + Math.PI / 2);
    this.dx = Math.cos(ang) * 40; this.dy = Math.sin(ang) * 40;
  }
  update(dt) {
    this.t += dt; this.sep += (30 - this.sep) * Math.min(1, dt * 4);
    this.x += this.dx * dt; this.y += this.dy * dt; this.dx *= Math.exp(-3 * dt); this.dy *= Math.exp(-3 * dt);
    return this.t < this.max;
  }
  draw(ctx) {
    const f = 1 - this.t / this.max, R = this.e.r * 3;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.translate(this.x + this.nx * this.sep * s * 0.5, this.y + this.ny * this.sep * s * 0.5);
      ctx.rotate(this.ang);
      ctx.beginPath(); ctx.rect(-R, s < 0 ? -R : 0, R * 2, R); ctx.clip();
      ctx.rotate(-this.ang + s * this.t * 0.6);
      this.e.drawBody(ctx, 0, 0, true);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
