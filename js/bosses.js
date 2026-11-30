'use strict';
// ============================================================
//  Bosslar
// ============================================================
class Boss extends Enemy {
  constructor(x, y) { super(x, y); this.isBoss = true; this.spawnT = this.spawnMax = 1.4; this.iframes = 0; this.lastEnso = -1; this.cost = 0; this.introT = 0; }
  untouchable() { return this.iframes > 0; }
  ensoHit(sid, poly) {
    if (this.lastEnso === sid || !this.active || this.untouchable()) return;
    this.lastEnso = sid;
    const dmg = Game.stats.bossDmg * (Game.stats.voidEnso ? 2 : 1) + 1;
    this.damage(dmg, rand(0, TAU), Game.player);
  }
  onHurt(ang) {
    this.iframes = 0.55; SFX.bossHit(); Game.shake(11); Game.hitstop = Math.max(Game.hitstop, 0.09);
    Floaters.add(this.x, this.y - this.r - 20, '斬', { color: PAL.red, size: 34 });
  }
  kill(ang, src) {
    if (this.dead) return; this.dead = true;
    Game.onBossDefeated(this, ang);
  }
  drawSpawn(ctx) {
    const k = 1 - this.spawnT / this.spawnMax;
    inkBlob(ctx, this.x, this.y, this.r * 2.2 * easeOutCubic(k), this.seed, PAL.ink, 0.2 + 0.5 * k);
    ctx.strokeStyle = PAL.red; ctx.globalAlpha = k; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r * 5 * (1 - k) + this.r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

// ------------------------------------------------------------
//  I. Kızıl Ay Roninı — senin tekniğini bilen düellocu
// ------------------------------------------------------------
class BossRonin extends Boss {
  constructor(x, y) {
    super(x, y); this.name = 'Kızıl Ay Roninı'; this.kanji = '赤月'; this.r = 20; this.hp = this.maxHp = 9;
    this.setState('idle'); this.cd = 1.4; this.cycle = 0; this.path = null; this.orbit = 1; this.strokesLeft = 0;
  }
  get phase2() { return this.hp <= this.maxHp / 2; }
  blockCheck(sx, sy) {
    if (this.state !== 'idle' && this.state !== 'draw' && this.state !== 'crescent') return false;
    return Math.abs(angDiff(this.face, angTo(this.x, this.y, sx, sy))) < 1.45;
  }
  blocks(src) {
    const a = angTo(this.x, this.y, src.x, src.y);
    if (this.blockCheck(src.x, src.y)) {
      Particles.burst(this.x + Math.cos(a) * 22, this.y + Math.sin(a) * 22, 18, { type: 'spark', color: PAL.red, smin: 200, smax: 600, rmin: 1.5, rmax: 3, lmax: 0.4, ang: a, spread: 1.6 });
      SFX.clang(); Game.shake(8);
      Floaters.add(this.x, this.y - 44, '受', { color: PAL.ink, size: 30 });
      if (this.state === 'idle') this.cd = Math.min(this.cd, 0.25);
      return true;
    }
    return false;
  }
  onHurt(ang) {
    super.onHurt(ang);
    this.vx = Math.cos(ang) * 600; this.vy = Math.sin(ang) * 600;
    this.setState('idle'); this.cd = 0.9;
  }
  makePath() {
    const p = Game.player; const segs = this.phase2 ? 4 : 3;
    const pts = [{ x: this.x, y: this.y }]; let cx = this.x, cy = this.y;
    for (let i = 0; i < segs; i++) {
      const tx = p.x + rand(-110, 110), ty = p.y + rand(-110, 110);
      let a = angTo(cx, cy, tx, ty) + rand(-0.35, 0.35); let L = clamp(dist(cx, cy, tx, ty) + 120, 220, 460);
      let nx = cx + Math.cos(a) * L, ny = cy + Math.sin(a) * L;
      const bt = World.blockT(cx, cy, nx, ny, this.r);
      if (bt >= 0) { nx = cx + (nx - cx) * bt * 0.95; ny = cy + (ny - cy) * bt * 0.95; }
      // ara noktalar
      const n = Math.max(2, Math.floor(dist(cx, cy, nx, ny) / 12));
      for (let k = 1; k <= n; k++) pts.push({ x: lerp(cx, nx, k / n), y: lerp(cy, ny, k / n) });
      cx = nx; cy = ny;
    }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    return { pts, cum, L: cum[cum.length - 1] };
  }
  ai(dt) {
    this.iframes -= dt;
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    switch (this.state) {
      case 'idle': {
        this.turnTo(a, 6, dt);
        const tx = p.x - Math.cos(a + this.orbit * 0.6) * 260, ty = p.y - Math.sin(a + this.orbit * 0.6) * 260;
        this.steer(tx, ty, 140, dt);
        if (chance(dt * 0.3)) this.orbit *= -1;
        this.cd -= dt;
        if (this.cd <= 0) {
          const c = this.cycle++ % (this.phase2 ? 4 : 3);
          if (c === 2) { this.setState('crescent'); SFX.warn(); }
          else if (c === 3) this.setState('summon');
          else { this.path = this.makePath(); this.strokesLeft = this.phase2 ? 1 : 0; this.setState('draw'); SFX.drawStart(); }
        }
        break;
      }
      case 'draw': {
        this.halt(dt); this.turnTo(angTo(this.x, this.y, this.path.pts[Math.min(3, this.path.pts.length - 1)].x, this.path.pts[Math.min(3, this.path.pts.length - 1)].y), 8, dt);
        const T = this.strokesLeft === 0 && this.phase2 ? 0.55 : 0.95;
        if (this.st > T) { this.setState('dash'); this.dd = 0; this.si = 0; SFX.dash(); }
        break;
      }
      case 'dash': {
        const P = this.path; this.dd = Math.min(P.L, this.dd + 1500 * dt);
        while (this.si < P.pts.length - 2 && P.cum[this.si + 1] < this.dd) this.si++;
        const i = this.si, seg = (P.cum[i + 1] - P.cum[i]) || 1, t = clamp((this.dd - P.cum[i]) / seg, 0, 1);
        const ox = this.x, oy = this.y;
        this.x = P.pts[i].x + (P.pts[i + 1].x - P.pts[i].x) * t; this.y = P.pts[i].y + (P.pts[i + 1].y - P.pts[i].y) * t;
        this.face = angTo(ox, oy, this.x, this.y);
        const pl = this.tgt();
        if (distToSeg(pl.x, pl.y, ox, oy, this.x, this.y) < this.r + pl.r) { if (pl === Game.decoy) Game.decoy = null; else Game.player.hurt(this); }
        if (chance(0.5)) Particles.add({ type: 'dot', x: this.x, y: this.y, size: rand(2, 5), max: 0.6, color: PAL.red, drag: 6, stain: true });
        if (this.dd >= P.L) {
          Game.addTrail(P.pts, PAL.red);
          if (this.strokesLeft > 0) { this.strokesLeft--; this.path = this.makePath(); this.setState('draw'); SFX.drawStart(); }
          else this.setState('recover');
        }
        break;
      }
      case 'recover': this.halt(dt); if (this.st > (this.phase2 ? 1.1 : 1.45)) { this.setState('idle'); this.cd = 0.9; } break;
      case 'crescent': {
        this.halt(dt); this.turnTo(a, 3, dt);
        if (this.st > 0.7) {
          const n = this.phase2 ? 7 : 5;
          for (let i = 0; i < n; i++) Game.bullets.push(new Bullet(this.x, this.y, this.face + (i - (n - 1) / 2) * 0.24, 330, { kind: 'crescent', r: 12, owner: this }));
          SFX.swing(); SFX.arrow(); this.setState('idle'); this.cd = 1.3;
        }
        break;
      }
      case 'summon': {
        this.halt(dt);
        if (this.st > 0.8) {
          for (let i = 0; i < 2; i++) { const s = World.freeSpot(200); Game.spawnEnemy(chance(0.5) ? 'grunt' : 'archer', s.x, s.y); }
          this.setState('idle'); this.cd = 1.0;
        }
        break;
      }
    }
  }
  drawTele(ctx) {
    if (this.state === 'draw') {
      const T = this.strokesLeft === 0 && this.phase2 ? 0.55 : 0.95;
      brushStroke(ctx, this.path.pts, { w: 9, color: PAL.red, alpha: 0.55, seed: this.seed, upto: clamp(this.st / (T * 0.7), 0, 1), dry: 4 });
    }
    if (this.state === 'dash') brushStroke(ctx, this.path.pts, { w: 9, color: PAL.red, alpha: 0.35, seed: this.seed });
    if (this.state === 'crescent') this.wedge(ctx, 120, 1.6, this.st / 0.7, 0.25);
    if (this.state === 'recover') { ctx.fillStyle = PAL.red; ctx.font = `bold 26px ${FONT_JP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('隙', this.x, this.y - 42); }
    if (this.state === 'summon') { ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.globalAlpha = this.st; ctx.beginPath(); ctx.arc(this.x, this.y, 30 + this.st * 60, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  drawBody(ctx, x, y) {
    // kırmızı ay halesi
    ctx.globalAlpha = 0.18; ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(x, y, this.r * 2.1, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    const kneel = this.state === 'recover';
    this.blob(ctx, x, y + (kneel ? 4 : 0), this.r * (kneel ? 0.9 : 1));
    // geniş şapka
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.ellipse(x, y - 12 + (kneel ? 6 : 0), 28, 9, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - 12 + (kneel ? 6 : 0), 22, 6, 0, 0, TAU); ctx.stroke();
    // pelerin
    ctx.fillStyle = PAL.red;
    ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.quadraticCurveTo(x - Math.cos(this.face) * 30, y - Math.sin(this.face) * 30 + 10, x - Math.cos(this.face) * 38 + Math.sin(this.t * 5) * 5, y - Math.sin(this.face) * 38 + 14); ctx.lineTo(x + 6, y + 8); ctx.fill();
    // nodachi
    const fx = Math.cos(this.face + (kneel ? 1.2 : 0)), fy = Math.sin(this.face + (kneel ? 1.2 : 0));
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + fx * 12, y + fy * 12); ctx.lineTo(x + fx * 56, y + fy * 56); ctx.stroke();
    ctx.strokeStyle = PAL.paper; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + fx * 20, y + fy * 20); ctx.lineTo(x + fx * 54, y + fy * 54); ctx.stroke();
    this.eyes(ctx, x, y, PAL.red, 5, 7);
  }
}

// ------------------------------------------------------------
//  II. Mürekkep Hokkası — sadece çember onu yaralar
// ------------------------------------------------------------
class BossInkwell extends Boss {
  constructor(x, y) {
    super(x, y); this.name = 'Mürekkep Hokkası'; this.kanji = '墨壺'; this.r = 56; this.hp = this.maxHp = 6;
    this.setState('idle'); this.cd = 1.5; this.cycle = 0; this.globs = []; this.chips = 0; this.tx = x; this.ty = y; this.shrink = 1;
    this.tent = []; for (let i = 0; i < 8; i++) this.tent.push(i / 8 * TAU + rand(-0.25, 0.25));
  }
  get phase2() { return this.hp <= 3; }
  onSlash(ang, sid, src) {
    if (!this.active || this.lastStroke === sid || this.untouchable()) return 'none';
    this.lastStroke = sid;
    this.chips++;
    SFX.absorb(); Game.shake(4);
    Particles.burst(src.x, src.y, 16, { color: PAL.ink, smin: 100, smax: 380, rmin: 2, rmax: 6, stain: true });
    if (this.chips >= 4) { this.chips = 0; return this.damage(1, ang, src); }
    if (!Game.tips.inkwell) { Game.tips.inkwell = true; Floaters.add(this.x, this.y - 90, 'Çok derin... etrafını ÇEMBERLE sar!', { color: PAL.red, size: 22, max: 2.6, vy: -15 }); }
    else Floaters.add(src.x, src.y - 24, `${this.chips}/4`, { size: 18, color: PAL.ink });
    return 'none';
  }
  onHurt(ang) { super.onHurt(ang); this.setState('reel'); this.iframes = 0.9; }
  ai(dt) {
    this.iframes -= dt;
    const p = this.tgt();
    this.face = angTo(this.x, this.y, p.x, p.y);
    // yavaş süzülme
    if (dist(this.x, this.y, this.tx, this.ty) < 20 || chance(dt * 0.15)) { this.tx = rand(380, W - 380); this.ty = rand(230, H - 230); }
    const sp = this.phase2 ? 60 : 32;
    if (this.state !== 'reel') this.steer(this.tx, this.ty, sp, dt);
    this.shrink = damp(this.shrink, 0.75 + 0.25 * this.hp / this.maxHp, 3, dt);
    this.r = 56 * this.shrink;
    // glob'lar
    for (let i = this.globs.length - 1; i >= 0; i--) {
      const g = this.globs[i]; g.t += dt;
      if (g.t >= g.max) {
        this.globs.splice(i, 1);
        Game.room.puddles.push({ x: g.x1, y: g.y1, r: 72, life: 9, max: 9, seed: randi(1, 9999) });
        for (let k = 0; k < 6; k++) Game.bullets.push(new Bullet(g.x1, g.y1, k / 6 * TAU + rand(0, 1), 150, { r: 5, owner: this }));
        SFX.absorb();
        const pl = Game.player; if (dist(pl.x, pl.y, g.x1, g.y1) < 50) pl.hurt(this);
      }
    }
    switch (this.state) {
      case 'idle':
        this.cd -= dt;
        if (this.cd <= 0) {
          const opts = this.phase2 ? ['rings', 'spawn', 'globs', 'spiral'] : ['rings', 'spawn', 'globs'];
          this.setState(opts[this.cycle++ % opts.length]); this.shots = 0; SFX.warn();
        }
        break;
      case 'rings':
        if (this.st > 0.5 + this.shots * 0.45 && this.shots < 3) {
          const n = 14 + Game.chapter * 2, off = this.shots * 0.22;
          for (let i = 0; i < n; i++) Game.bullets.push(new Bullet(this.x, this.y, off + i / n * TAU, 150, { r: 6, owner: this }));
          this.shots++; SFX.shoot();
        }
        if (this.shots >= 3 && this.st > 1.9) { this.setState('idle'); this.cd = 1.2; }
        break;
      case 'spawn':
        if (this.st > 0.9) {
          const n = this.phase2 ? 3 : 2;
          for (let i = 0; i < n; i++) { const s = World.freeSpot(200); Game.spawnEnemy(pick(['grunt', 'bomber', 'twin', 'monk']), s.x, s.y); }
          this.setState('idle'); this.cd = 1.8;
        }
        break;
      case 'globs':
        if (this.st > 0.4 + this.shots * 0.25 && this.shots < 4) {
          const tx = this.shots === 0 ? p.x : clamp(p.x + rand(-260, 260), 80, W - 80), ty = this.shots === 0 ? p.y : clamp(p.y + rand(-200, 200), 80, H - 80);
          this.globs.push({ x0: this.x, y0: this.y, x1: tx, y1: ty, t: 0, max: 1.0 });
          this.shots++; SFX.shoot();
        }
        if (this.shots >= 4 && this.st > 1.6) { this.setState('idle'); this.cd = 1.3; }
        break;
      case 'spiral':
        if (this.st < 3.2) {
          this.spT = (this.spT || 0) + dt;
          while (this.spT > 0.09) { this.spT -= 0.09; const b = this.st * 2.2; for (let k = 0; k < 4; k++) Game.bullets.push(new Bullet(this.x, this.y, b + k * TAU / 4, 170, { r: 5, owner: this })); SFX.shoot(); }
        } else { this.setState('idle'); this.cd = 1.4; }
        break;
      case 'reel':
        this.halt(dt); if (this.st > 1.1) { this.setState('idle'); this.cd = 0.8; }
        break;
    }
  }
  drawTele(ctx) {
    for (const g of this.globs) {
      const k = g.t / g.max;
      ctx.strokeStyle = PAL.red; ctx.globalAlpha = 0.5 + 0.4 * k; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(g.x1, g.y1, 50 * (1 - k * 0.3), 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.15 * k; ctx.fillStyle = PAL.red; ctx.fill(); ctx.globalAlpha = 1;
      const x = lerp(g.x0, g.x1, k), y = lerp(g.y0, g.y1, k) - Math.sin(k * Math.PI) * 160;
      inkBlob(ctx, x, y, 11, g.t * 30 | 0, PAL.ink, 1);
    }
  }
  drawBody(ctx, x, y) {
    const r = this.r;
    // dokunaçlar
    for (let i = 0; i < this.tent.length; i++) {
      const a0 = this.tent[i] + this.t * 0.3, pts = [];
      for (let k = 0; k <= 10; k++) {
        const L = r * 0.8 + k * 9, a = a0 + Math.sin(this.t * 2 + i + k * 0.4) * 0.35;
        pts.push({ x: x + Math.cos(a) * L, y: y + Math.sin(a) * L });
      }
      brushStroke(ctx, pts, { w: 12, color: PAL.ink, alpha: 0.85, seed: i + 1, taperIn: 1, taperOut: 80 });
    }
    // gövde
    ctx.globalAlpha = 0.25; ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    this.blob(ctx, x, y, r);
    // yüzey yansımaları
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x - r * 0.15, y - r * 0.2, r * 0.6, 3.6, 4.6); ctx.stroke();
    // halka dalgaları
    for (let i = 0; i < 2; i++) {
      const k = (this.t * 0.6 + i * 0.5) % 1;
      ctx.strokeStyle = PAL.ink; ctx.globalAlpha = 0.4 * (1 - k); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r * (1.1 + k * 0.8), 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // göz
    const fx = Math.cos(this.face) * r * 0.25, fy = Math.sin(this.face) * r * 0.25;
    const open = this.state === 'reel' ? 0.2 : 1;
    ctx.fillStyle = PAL.paper; ctx.beginPath(); ctx.ellipse(x + fx * 0.5, y + fy * 0.5, r * 0.36, r * 0.24 * open, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(x + fx, y + fy, r * 0.13 * (open > 0.5 ? 1 : 0.4), 0, TAU); ctx.fill();
    // çip göstergesi
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i < this.chips ? PAL.red : 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x - 18 + i * 12, y + r + 14, 3.5, 0, TAU); ctx.fill(); }
  }
}

// ------------------------------------------------------------
//  III. Hattat — bu dünyayı çizen el
// ------------------------------------------------------------
class BossHand extends Boss {
  constructor(x, y) {
    super(x, y); this.name = 'Hattat'; this.kanji = '書'; this.r = 22; this.hp = this.maxHp = 12;
    this.setState('hover'); this.cd = 1.6; this.cycle = 0; this.lift = 0; this.tx = x; this.ty = y;
    this.drops = []; this.stroke = null; this.enso = null; this.spawnT = this.spawnMax = 2.0;
  }
  get phase() { return this.hp > 8 ? 1 : this.hp > 4 ? 2 : 3; }
  untouchable() { return this.iframes > 0 || this.lift > 0.5; }
  onHurt(ang) { super.onHurt(ang); this.vx = Math.cos(ang) * 500; this.vy = Math.sin(ang) * 500; if (this.state === 'tired') this.st = Math.max(this.st, 0.8); }
  makeStroke() {
    const p = Game.player;
    // oyuncunun yakınından geçen kanji benzeri bir darbe
    const horiz = chance(0.5);
    let ax, ay, bx, by;
    if (horiz) { ay = clamp(p.y + rand(-60, 60), 90, H - 90); ax = rand(80, 300); bx = rand(W - 300, W - 80); by = clamp(ay + rand(-120, 120), 80, H - 80); if (chance(.5)) { const t = ax; ax = bx; bx = t; } }
    else { ax = clamp(p.x + rand(-80, 80), 90, W - 90); ay = rand(70, 180); by = rand(H - 180, H - 70); bx = clamp(ax + rand(-200, 200), 80, W - 80); if (chance(.5)) { const t = ay; ay = by; by = t; } }
    ax = clamp(ax, 90, W - 90); bx = clamp(bx, 90, W - 90); ay = clamp(ay, 95, H - 95); by = clamp(by, 95, H - 95);
    const cx = clamp((ax + bx) / 2 + rand(-120, 120), 110, W - 110), cy = clamp((ay + by) / 2 + rand(-120, 120), 110, H - 110);
    const pts = []; const n = 60;
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push({ x: u * u * ax + 2 * u * t * cx + t * t * bx, y: u * u * ay + 2 * u * t * cy + t * t * by }); }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    return { pts, cum, L: cum[cum.length - 1], d: 0, si: 0, lastCap: 0 };
  }
  ai(dt) {
    this.iframes -= dt;
    const p = Game.player;
    // damlalar
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]; d.t -= dt;
      if (d.t <= 0) {
        this.drops.splice(i, 1);
        Game.stainCtx.globalAlpha = 1; splatter(Game.stainCtx, d.x, d.y, rand(0, TAU), 14, PAL.ink, randi(1, 9999));
        Particles.burst(d.x, d.y, 10, { color: PAL.ink, smin: 80, smax: 260, rmin: 2, rmax: 4 });
        if (dist(p.x, p.y, d.x, d.y) < d.r + p.hitR) p.hurt(this);
        if (this.phase >= 2) for (let k = 0; k < 5; k++) Game.bullets.push(new Bullet(d.x, d.y, k / 5 * TAU + rand(0, 1), 140, { r: 5, owner: this }));
        SFX.absorb();
      }
    }
    switch (this.state) {
      case 'hover': {
        this.lift = damp(this.lift, 0, 6, dt);
        if (dist(this.x, this.y, this.tx, this.ty) < 30 || chance(dt * 0.5)) { this.tx = clamp(p.x + rand(-300, 300), 120, W - 120); this.ty = clamp(p.y + rand(-220, 120), 100, H - 120); }
        this.steer(this.tx, this.ty, 170, dt);
        this.cd -= dt;
        if (this.cd <= 0) {
          const ph = this.phase;
          const opts = ph === 1 ? ['write', 'write', 'rain'] : ph === 2 ? ['write', 'rain', 'write'] : ['enso', 'write', 'rain', 'write'];
          const s = opts[this.cycle++ % opts.length];
          if (s === 'write') { this.stroke = this.makeStroke(); this.setState('approach'); }
          else if (s === 'rain') { this.setState('rise'); }
          else { this.enso = { cx: p.x, cy: p.y, r: 175, k: 0 }; this.setState('ensoGo'); Floaters.add(W / 2, 120, 'Hattat seni çembere alıyor — DIŞARI ÇIK!', { color: PAL.red, size: 24, max: 2.4, vy: 0 }); SFX.warn(); }
        }
        break;
      }
      case 'approach': { // darbe başlangıcına git
        const s0 = this.stroke.pts[0]; const d = dist(this.x, this.y, s0.x, s0.y);
        const sp = Math.min(d, 900 * dt); if (d > 1) { this.x += (s0.x - this.x) / d * sp; this.y += (s0.y - this.y) / d * sp; }
        this.lift = damp(this.lift, 0.6, 8, dt);
        if (d < 4) { this.setState('write'); SFX.drawStart(); }
        break;
      }
      case 'write': {
        this.lift = damp(this.lift, 0, 12, dt);
        if (this.st < 0.45) break; // fırçayı bastırma anı
        const S = this.stroke, speed = this.phase === 3 ? 640 : this.phase === 2 ? 560 : 480;
        S.d = Math.min(S.L, S.d + speed * dt);
        while (S.si < S.pts.length - 2 && S.cum[S.si + 1] < S.d) S.si++;
        const i = S.si, seg = (S.cum[i + 1] - S.cum[i]) || 1, t = clamp((S.d - S.cum[i]) / seg, 0, 1);
        const nx = S.pts[i].x + (S.pts[i + 1].x - S.pts[i].x) * t, ny = S.pts[i].y + (S.pts[i + 1].y - S.pts[i].y) * t;
        if (S.lx == null) { S.lx = this.x; S.ly = this.y; }
        if (S.d - S.lastCap > 16 || S.d >= S.L) {
          Game.room.caps.push({ ax: S.lx, ay: S.ly, bx: nx, by: ny, r: 11, wet: 1.0, life: 6.5, max: 6.5, solid: false, boss: true, kind: 'boss', seed: randi(1, 9999) });
          S.lastCap = S.d; S.lx = nx; S.ly = ny;
        }
        this.x = nx; this.y = ny;
        if (S.d >= S.L) {
          if (this.phase >= 2) { for (let k = 0; k < 2; k++) { const q = S.pts[randi(10, S.pts.length - 10)]; const s = World.inWall(q.x, q.y + 40, 14) ? World.freeSpot(180) : { x: q.x, y: q.y + 40 }; Game.spawnEnemy(pick(['grunt', 'wraith', 'archer', 'twin']), s.x, s.y); } }
          this.setState('pause');
        }
        break;
      }
      case 'pause': this.halt(dt); if (this.st > 0.9) { this.setState('hover'); this.cd = this.phase === 3 ? 0.6 : 1.0; } break;
      case 'rise': {
        this.lift = damp(this.lift, 1, 5, dt);
        if (this.st > 0.5 && !this.rained) {
          this.rained = true; const n = 9 + this.phase * 3;
          for (let i = 0; i < n; i++) {
            const tgt = i % 3 === 0;
            this.drops.push({ x: tgt ? clamp(p.x + rand(-30, 30), 50, W - 50) : rand(70, W - 70), y: tgt ? clamp(p.y + rand(-30, 30), 50, H - 50) : rand(70, H - 70), r: 42, t: 0.9 + i * 0.14, max: 0.9 + i * 0.14 });
          }
        }
        if (this.st > 2.6) { this.rained = false; this.x = rand(200, W - 200); this.y = rand(150, H - 150); this.setState('hover'); this.cd = 0.8; }
        break;
      }
      case 'ensoGo': { // çember başlangıcına git
        const E = this.enso; const sx = E.cx + Math.cos(-Math.PI / 2) * E.r, sy = E.cy + Math.sin(-Math.PI / 2) * E.r;
        const d = dist(this.x, this.y, sx, sy); const sp = Math.min(d, 1100 * dt);
        if (d > 1) { this.x += (sx - this.x) / d * sp; this.y += (sy - this.y) / d * sp; }
        if (d < 4) this.setState('ensoDraw');
        break;
      }
      case 'ensoDraw': {
        const E = this.enso; E.k = Math.min(1, this.st / 2.3);
        const a = -Math.PI / 2 + E.k * TAU;
        this.x = E.cx + Math.cos(a) * E.r; this.y = E.cy + Math.sin(a) * E.r;
        if (chance(0.6)) Particles.add({ type: 'dot', x: this.x, y: this.y, size: rand(2, 4), max: 0.8, color: PAL.red, drag: 5 });
        if (E.k >= 1) {
          SFX.enso(); Game.flash = 0.6; Game.shake(16);
          Game.stainCtx.globalAlpha = 1; ensoStroke(Game.stainCtx, E.cx, E.cy, E.r, 16, PAL.red, randi(1, 999), 1, 0.7);
          if (dist(p.x, p.y, E.cx, E.cy) < E.r) p.hurt(this);
          for (const e of Game.enemies) if (!e.isBoss && !e.dead && dist(e.x, e.y, E.cx, E.cy) < E.r) e.kill(0, this);
          for (const b of Game.bullets) if (dist(b.x, b.y, E.cx, E.cy) < E.r) b.dead = true;
          this.enso = null; this.setState('tired');
        }
        break;
      }
      case 'tired': this.halt(dt); if (this.st > 1.8) { this.setState('hover'); this.cd = 0.8; } break;
    }
  }
  drawTele(ctx) {
    for (const d of this.drops) {
      const k = 1 - d.t / d.max;
      ctx.strokeStyle = PAL.red; ctx.globalAlpha = 0.3 + 0.6 * k; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.25 * k; ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(d.x, d.y, d.r * k, 0, TAU); ctx.fill();
      // düşen damla
      if (d.t < 0.35) { ctx.globalAlpha = 1; ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.ellipse(d.x, d.y - d.t * 900, 5, 10, 0, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    if (this.state === 'approach' || (this.state === 'write' && this.stroke)) {
      ctx.globalAlpha = 0.25; brushStroke(ctx, this.stroke.pts, { w: 22, color: PAL.red, alpha: 0.18, seed: 4 }); ctx.globalAlpha = 1;
    }
    if (this.enso) {
      const E = this.enso;
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.globalAlpha = 0.4; ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.arc(E.cx, E.cy, E.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.08 + 0.12 * E.k; ctx.fillStyle = PAL.red; ctx.fill(); ctx.globalAlpha = 1;
      if (E.k > 0) ensoStroke(ctx, E.cx, E.cy, E.r, 14, PAL.red, 77, E.k, 0.9, -Math.PI / 2);
    }
    if (this.state === 'tired' || this.state === 'pause') { ctx.fillStyle = PAL.red; ctx.font = `bold 26px ${FONT_JP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('隙', this.x, this.y - 50); }
  }
  draw(ctx) {
    if (this.spawnT > 0) {
      const k = 1 - this.spawnT / this.spawnMax;
      this.drawBrush(ctx, this.x, this.y - (1 - easeOutCubic(k)) * 600, 1);
      return;
    }
    this.drawTele(ctx);
    this.drawBrush(ctx, this.x, this.y, this.lift);
  }
  drawBrush(ctx, x, y, lift) {
    const oy = -lift * 70;
    // gölge
    ctx.globalAlpha = 0.25 - lift * 0.1; ctx.fillStyle = PAL.ink;
    ctx.beginPath(); ctx.ellipse(x, y + 6, 26 + lift * 20, 9 + lift * 6, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    y += oy;
    const lean = 0.28 + Math.sin(this.t * 1.3) * 0.05;
    const hx = x + Math.sin(lean) * 900, hy = y - Math.cos(lean) * 900;
    // sap
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 20; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(x + Math.sin(lean) * 50, y - Math.cos(lean) * 50); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x + Math.sin(lean) * 50 + 6, y - Math.cos(lean) * 50); ctx.lineTo(hx + 6, hy); ctx.stroke();
    // boğumlar
    ctx.strokeStyle = '#3c2714'; ctx.lineWidth = 22;
    for (const k of [140, 330, 520]) { ctx.beginPath(); ctx.moveTo(x + Math.sin(lean) * k, y - Math.cos(lean) * k); ctx.lineTo(x + Math.sin(lean) * (k + 5), y - Math.cos(lean) * (k + 5)); ctx.stroke(); }
    // el (soluk, dev): sapı kavrayan parmaklar
    const gx = x + Math.sin(lean) * 330, gy = y - Math.cos(lean) * 330;
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(lean);
    ctx.fillStyle = 'rgba(40,25,15,0.18)'; ctx.beginPath(); ctx.ellipse(14, 10, 92, 70, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e0cdb0'; ctx.strokeStyle = 'rgba(60,40,20,0.65)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(52, -30, 62, 78, 0.15, 0, TAU); ctx.fill(); ctx.stroke(); // avuç
    for (let i = 0; i < 4; i++) { // parmaklar
      const fy = -58 + i * 30;
      ctx.beginPath(); ctx.moveTo(48, fy); ctx.quadraticCurveTo(-38, fy - 6, -36, fy + 12); ctx.quadraticCurveTo(-28, fy + 26, 48, fy + 22); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, fy + 2); ctx.lineTo(-14, fy + 18); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(30, 40); ctx.quadraticCurveTo(-30, 56, -22, 82); ctx.quadraticCurveTo(-4, 92, 44, 62); ctx.closePath(); ctx.fill(); ctx.stroke(); // başparmak
    ctx.restore();
    // kıllar
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(lean) * 55 - 13, y - Math.cos(lean) * 55);
    ctx.quadraticCurveTo(x - 16, y - 10, x, y + 4);
    ctx.quadraticCurveTo(x + 16, y - 10, x + Math.sin(lean) * 55 + 13, y - Math.cos(lean) * 55);
    ctx.fill();
    ctx.fillStyle = this.hurtT > 0 ? '#fff' : PAL.red; ctx.beginPath(); ctx.arc(x + Math.sin(lean) * 28, y - Math.cos(lean) * 28, 5, 0, TAU); ctx.fill();
    if (this.iframes > 0) { ctx.globalAlpha = 0.4; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 10, 30, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  drawBody(ctx, x, y) { this.drawBrush(ctx, x, y, 0); }
}

const BOSSES = [BossRonin, BossInkwell, BossHand];
