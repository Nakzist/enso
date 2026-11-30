'use strict';
// ============================================================
//  Düşmanlar — mürekkepten doğan gölgeler
// ============================================================
class Enemy {
  constructor(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.r = 13; this.hp = 1; this.maxHp = 1;
    this.spawnT = 0.85; this.spawnMax = 0.85; this.dead = false; this.face = 0; this.state = 'chase'; this.st = 0;
    this.t = rand(0, 5); this.lastStroke = -1; this.seed = randi(1, 999999); this.speed = 95;
    this.elite = false; this.isBoss = false; this.hurtT = 0; this.cost = 1;
    this.dm = 1 + Game.chapter * 0.12; // zorluk çarpanı
  }
  get active() { return this.spawnT <= 0 && !this.dead; }
  tgt() { return Game.decoy || Game.player; }
  update(dt) {
    this.hurtT -= dt;
    if (this.spawnT > 0) { this.spawnT -= dt; if (this.spawnT <= 0) this.onSpawn(); return; }
    this.t += dt; this.st += dt; this.ai(dt);
  }
  ai() { }
  onSpawn() { }
  setState(s) { this.state = s; this.st = 0; }
  steer(tx, ty, speed, dt, flee = false) {
    let dx = tx - this.x, dy = ty - this.y; const d = Math.hypot(dx, dy) || 1;
    let vx = dx / d * speed * (flee ? -1 : 1), vy = dy / d * speed * (flee ? -1 : 1);
    for (const o of Game.enemies) {
      if (o === this || o.dead) continue;
      const ddx = this.x - o.x, ddy = this.y - o.y, dd = ddx * ddx + ddy * ddy, m = this.r + o.r + 8;
      if (dd < m * m && dd > 0.01) { const k = Math.sqrt(dd); vx += ddx / k * speed * 2 * (1 - k / m); vy += ddy / k * speed * 2 * (1 - k / m); }
    }
    this.vx = damp(this.vx, vx, 7, dt); this.vy = damp(this.vy, vy, 7, dt);
    this.x += this.vx * dt; this.y += this.vy * dt; World.pushOut(this, this.r);
  }
  halt(dt) { this.vx = damp(this.vx, 0, 10, dt); this.vy = damp(this.vy, 0, 10, dt); this.x += this.vx * dt; this.y += this.vy * dt; World.pushOut(this, this.r); }
  turnTo(a, rate, dt) { this.face += clamp(angDiff(this.face, a), -rate * dt, rate * dt); }
  blocks() { return false; }
  // yan etkisiz sorgu: (sx,sy) yönünden gelen kesik engellenir mi?
  blockCheck(sx, sy) { return false; }
  untouchable() { return false; }
  onSlash(ang, sid, src) {
    if (!this.active || this.untouchable()) return 'none';
    if (this.lastStroke === sid) return 'none';
    this.lastStroke = sid;
    if (this.blocks(src)) return 'block';
    return this.damage((this.elite || this.isBoss) ? Game.stats.bossDmg : 1, ang, src);
  }
  damage(n, ang, src) {
    if (this.dead) return 'none';
    this.hp -= n; this.hurtT = 0.2;
    if (this.hp <= 0) { this.kill(ang, src); return 'kill'; }
    this.onHurt(ang, src); return 'hit';
  }
  onHurt() { }
  kill(ang, src) { if (this.dead) return; this.dead = true; Game.onKill(this, ang, src); this.onDeath(ang); }
  onDeath() { }
  meleeHit(reach, arc) {
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y);
    if (d < reach + p.r) {
      const a = angTo(this.x, this.y, p.x, p.y);
      if (Math.abs(angDiff(this.face, a)) < arc / 2) {
        if (p === Game.decoy) { Game.decoy = null; Particles.burst(p.x, p.y, 10, { color: '#3b3550' }); return; }
        Game.player.hurt(this);
      }
    }
  }
  // ---------- çizim ----------
  draw(ctx) {
    if (this.spawnT > 0) { this.drawSpawn(ctx); return; }
    this.drawTele(ctx);
    this.drawBody(ctx, this.x, this.y, false);
  }
  drawTele() { }
  drawSpawn(ctx) {
    const k = 1 - this.spawnT / this.spawnMax;
    inkBlob(ctx, this.x, this.y + 4, this.r * 1.6 * easeOutCubic(k), this.seed, PAL.ink, 0.25 + 0.4 * k);
    ctx.strokeStyle = PAL.red; ctx.globalAlpha = 0.6 * k; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(this.x, this.y, this.r * 3 * (1 - k) + this.r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
  blob(ctx, x, y, r, alpha = 1, col) {
    const s = this.seed;
    ctx.globalAlpha = alpha * 0.22; ctx.fillStyle = col || PAL.ink;
    ctx.beginPath(); ctx.arc(x, y + 1, r * 1.22, 0, TAU); ctx.fill();
    ctx.globalAlpha = alpha; ctx.fillStyle = this.hurtT > 0 ? PAL.red : (col || PAL.ink);
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = i / 12 * TAU, rr = r * (1 + Math.sin(this.t * 5 + i * 1.7 + s) * 0.06 + Math.sin(i * 3.1 + s) * 0.05);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.fill(); ctx.globalAlpha = 1;
  }
  eyes(ctx, x, y, col = PAL.red, spread = 3.4, fwd = 5) {
    const fx = Math.cos(this.face), fy = Math.sin(this.face);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + fx * fwd - fy * spread, y + fy * fwd + fx * spread - 1, 1.8, 0, TAU);
    ctx.arc(x + fx * fwd + fy * spread, y + fy * fwd - fx * spread - 1, 1.8, 0, TAU);
    ctx.fill();
  }
  wedge(ctx, reach, arc, k, alpha = 0.3) {
    ctx.globalAlpha = alpha * (0.4 + 0.6 * k); ctx.fillStyle = PAL.red;
    ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.arc(this.x, this.y, reach * (0.3 + 0.7 * k), this.face - arc / 2, this.face + arc / 2); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.strokeStyle = PAL.red; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(this.x, this.y, reach, this.face - arc / 2, this.face + arc / 2); ctx.stroke(); ctx.globalAlpha = 1;
  }
}

// ---------- Aşigaru: mızraklı piyade ----------
class Grunt extends Enemy {
  constructor(x, y) { super(x, y); this.speed = 92 * this.dm; this.reach = 64; this.arc = 1.1; }
  ai(dt) {
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    if (this.state === 'chase') {
      this.turnTo(a, 6, dt); this.steer(p.x, p.y, this.speed, dt);
      if (d < this.reach + 8 && this.st > 0.3) { this.setState('wind'); SFX.warn(); }
    } else if (this.state === 'wind') {
      this.turnTo(a, 2.2, dt); this.halt(dt);
      if (this.st > 0.52 / this.dm) { this.setState('strike'); SFX.swing(); this.meleeHit(this.reach, this.arc); this.x += Math.cos(this.face) * 10; this.y += Math.sin(this.face) * 10; }
    } else if (this.state === 'strike') {
      this.halt(dt); if (this.st > 0.55) this.setState('chase');
    }
  }
  drawTele(ctx) {
    if (this.state === 'wind') this.wedge(ctx, this.reach, this.arc, this.st / (0.52 / this.dm));
    if (this.state === 'strike' && this.st < 0.12) {
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.globalAlpha = 1 - this.st / 0.12;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.reach * 0.9, this.face - this.arc / 2, this.face + this.arc / 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  drawBody(ctx, x, y) {
    const fx = Math.cos(this.face), fy = Math.sin(this.face);
    // mızrak
    const thrust = this.state === 'strike' ? Math.max(0, 1 - this.st * 5) * 14 : this.state === 'wind' ? -6 : 0;
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - fx * 10, y - fy * 10); ctx.lineTo(x + fx * (34 + thrust), y + fy * (34 + thrust)); ctx.stroke();
    ctx.fillStyle = PAL.ink; ctx.beginPath();
    const tx = x + fx * (34 + thrust), ty = y + fy * (34 + thrust);
    ctx.moveTo(tx + fx * 9, ty + fy * 9); ctx.lineTo(tx - fy * 3, ty + fx * 3); ctx.lineTo(tx + fy * 3, ty - fx * 3); ctx.fill();
    this.blob(ctx, x, y, this.r);
    // jingasa
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.ellipse(x, y - 8, 17, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(x, y - 10, 2.2, 0, TAU); ctx.fill();
    this.eyes(ctx, x, y);
  }
}

// ---------- Okçu ----------
class Archer extends Enemy {
  constructor(x, y) { super(x, y); this.r = 12; this.speed = 85 * this.dm; this.cd = rand(1.0, 2.0); this.strafe = chance(0.5) ? 1 : -1; this.lock = 0; }
  ai(dt) {
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    if (this.state === 'chase') {
      this.turnTo(a, 5, dt);
      let tx = p.x, ty = p.y, flee = false;
      if (d < 260) flee = true;
      else if (d < 430) { tx = this.x - Math.sin(a) * 100 * this.strafe; ty = this.y + Math.cos(a) * 100 * this.strafe; }
      this.steer(tx, ty, this.speed, dt, flee);
      if (chance(dt * 0.4)) this.strafe *= -1;
      this.cd -= dt;
      if (this.cd <= 0 && d < 700) { this.setState('aim'); }
    } else if (this.state === 'aim') {
      this.halt(dt);
      const T = 0.8 / this.dm;
      if (this.st < T - 0.22) this.face = a; else if (this.st - dt < T - 0.22) SFX.warn();
      if (this.st > T) {
        Game.bullets.push(new Bullet(this.x + Math.cos(this.face) * 14, this.y + Math.sin(this.face) * 14, this.face, 700 * Math.min(1.25, this.dm), { kind: 'arrow', r: 5, owner: this }));
        SFX.arrow(); this.cd = rand(1.6, 2.6) / this.dm; this.setState('chase');
      }
    }
  }
  drawTele(ctx) {
    if (this.state !== 'aim') return;
    const T = 0.8 / this.dm, k = this.st / T, locked = this.st > T - 0.22;
    const bt = World.blockT(this.x, this.y, this.x + Math.cos(this.face) * 1400, this.y + Math.sin(this.face) * 1400, 0);
    const L = bt >= 0 ? 1400 * bt : 1400;
    ctx.strokeStyle = PAL.red; ctx.globalAlpha = locked ? 0.9 : 0.25 + 0.3 * k; ctx.lineWidth = locked ? 2.2 : 1;
    ctx.setLineDash(locked ? [] : [8, 8]);
    ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + Math.cos(this.face) * L, this.y + Math.sin(this.face) * L); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  drawBody(ctx, x, y) {
    const fx = Math.cos(this.face), fy = Math.sin(this.face);
    this.blob(ctx, x, y, this.r);
    // yay
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x + fx * 4, y + fy * 4, 20, this.face - 1.1, this.face + 1.1); ctx.stroke();
    const pull = this.state === 'aim' ? Math.min(1, this.st * 2) * 10 : 0;
    ctx.lineWidth = 0.8; ctx.beginPath();
    ctx.moveTo(x + fx * 4 + Math.cos(this.face - 1.1) * 20, y + fy * 4 + Math.sin(this.face - 1.1) * 20);
    ctx.lineTo(x + fx * (4 - pull), y + fy * (4 - pull));
    ctx.lineTo(x + fx * 4 + Math.cos(this.face + 1.1) * 20, y + fy * 4 + Math.sin(this.face + 1.1) * 20); ctx.stroke();
    // başlık bandı
    ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, this.r - 3, this.face + 2.2, this.face + 4.1); ctx.stroke();
    this.eyes(ctx, x, y);
  }
}

// ---------- Kalkanlı ----------
class Shield extends Enemy {
  constructor(x, y) { super(x, y); this.r = 15; this.speed = 72 * this.dm; this.reach = 56; this.arc = 1.3; this.blockArc = 1.35; this.clangT = 0; }
  blockCheck(sx, sy) { return this.state !== 'stun' && Math.abs(angDiff(this.face, angTo(this.x, this.y, sx, sy))) < this.blockArc; }
  blocks(src) {
    const a = angTo(this.x, this.y, src.x, src.y);
    if (this.blockCheck(src.x, src.y)) {
      this.clangT = 0.25; this.setState('stun'); this.stunT = 0.5;
      Particles.burst(this.x + Math.cos(this.face) * 18, this.y + Math.sin(this.face) * 18, 14, { type: 'spark', color: PAL.red, smin: 200, smax: 500, rmin: 1.5, rmax: 2.5, lmax: 0.35, ang: a, spread: 1.6 });
      SFX.clang(); Game.shake(7);
      if (!Game.tips.shield) { Game.tips.shield = true; Floaters.add(this.x, this.y - 40, 'Arkadan dolan!', { color: PAL.red, size: 20, max: 1.8 }); }
      return true;
    }
    return false;
  }
  ai(dt) {
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    if (this.state === 'chase') {
      this.turnTo(a, 2.6 * this.dm, dt); this.steer(p.x, p.y, this.speed, dt);
      if (d < this.reach + 10 && this.st > 0.4) this.setState('wind');
    } else if (this.state === 'wind') {
      this.turnTo(a, 1.5, dt); this.halt(dt);
      if (this.st > 0.6 / this.dm) { this.setState('strike'); SFX.swing(); this.meleeHit(this.reach, this.arc); }
    } else if (this.state === 'strike') { this.halt(dt); if (this.st > 0.6) this.setState('chase'); }
    else if (this.state === 'stun') { this.turnTo(a, 1.2, dt); this.halt(dt); if (this.st > 0.5) this.setState('chase'); }
  }
  drawTele(ctx) { if (this.state === 'wind') this.wedge(ctx, this.reach, this.arc, this.st / (0.6 / this.dm)); }
  drawBody(ctx, x, y) {
    this.blob(ctx, x, y, this.r);
    // kalkan: kalın yay
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 7; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(x, y, this.r + 7, this.face - this.blockArc * 0.75, this.face + this.blockArc * 0.75); ctx.stroke();
    ctx.strokeStyle = this.clangT > 0 ? '#fff' : PAL.red; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, this.r + 7, this.face - 0.25, this.face + 0.25); ctx.stroke();
    ctx.lineCap = 'round';
    this.eyes(ctx, x, y, PAL.red, 4, 6);
    if (this.clangT > 0) this.clangT -= 1 / 60;
  }
}

// ---------- Oni (patlayan) ----------
class Bomber extends Enemy {
  constructor(x, y) { super(x, y); this.r = 16; this.speed = 120 * this.dm; this.blastR = 105; }
  ai(dt) {
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    this.face = a;
    if (this.state === 'chase') {
      this.steer(p.x, p.y, this.speed, dt);
      if (d < 72) { this.setState('fuse'); SFX.warn(); }
    } else if (this.state === 'fuse') {
      this.halt(dt);
      if (this.st > 0.8) { this.dead = true; Game.explode(this.x, this.y, this.blastR, 0, this); }
    }
  }
  onDeath() { Game.explode(this.x, this.y, this.blastR, 0.32, this); }
  drawTele(ctx) {
    if (this.state === 'fuse') {
      const k = this.st / 0.8;
      ctx.globalAlpha = 0.15 + 0.25 * k; ctx.fillStyle = PAL.red;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.blastR * k, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.7; ctx.strokeStyle = PAL.red; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(this.x, this.y, this.blastR, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  drawBody(ctx, x, y, corpse) {
    const pulse = this.state === 'fuse' ? (Math.sin(this.st * 40) > 0 ? 1 : 0) : 0;
    const r = this.r * (1 + (this.state === 'fuse' ? this.st * 0.3 : 0));
    // boynuzlar
    ctx.fillStyle = PAL.ink;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(x + s * 6, y - r + 4); ctx.quadraticCurveTo(x + s * 16, y - r - 4, x + s * 13, y - r - 14); ctx.lineTo(x + s * 11, y - r + 3); ctx.fill();
    }
    this.blob(ctx, x, y, r);
    ctx.fillStyle = pulse ? '#fff' : PAL.red;
    ctx.beginPath(); ctx.arc(x, y + 3, r * 0.42, 0, TAU); ctx.fill();
    ctx.fillStyle = PAL.paper;
    ctx.beginPath(); ctx.arc(x - 5, y - 4, 2.4, 0, TAU); ctx.arc(x + 5, y - 4, 2.4, 0, TAU); ctx.fill();
  }
}

// ---------- Keşiş (büyücü) ----------
class Monk extends Enemy {
  constructor(x, y) { super(x, y); this.r = 13; this.speed = 55; this.cd = rand(1.2, 2.2); this.mode = 0; }
  ai(dt) {
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    this.turnTo(a, 3, dt);
    if (this.state === 'chase') {
      if (d < 300) this.steer(p.x, p.y, this.speed, dt, true);
      else if (d > 480) this.steer(p.x, p.y, this.speed, dt);
      else this.halt(dt);
      this.cd -= dt;
      if (this.cd <= 0) this.setState('cast');
    } else if (this.state === 'cast') {
      this.halt(dt);
      if (this.st > 0.75) {
        const m = this.mode++ % 3;
        if (m === 0 || m === 2) {
          const n = 10 + Game.chapter * 2, off = rand(0, TAU);
          for (let i = 0; i < n; i++) Game.bullets.push(new Bullet(this.x, this.y, off + i / n * TAU, 135 * this.dm, { r: 6, owner: this }));
        } else {
          for (let i = -2; i <= 2; i++) Game.bullets.push(new Bullet(this.x, this.y, a + i * 0.2, 190 * this.dm, { r: 5, owner: this }));
        }
        SFX.shoot(); this.cd = rand(2.4, 3.2) / this.dm; this.setState('chase');
      }
    }
  }
  drawTele(ctx) {
    if (this.state === 'cast') {
      const k = this.st / 0.75;
      ctx.strokeStyle = PAL.red; ctx.globalAlpha = 0.7 * k; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(this.x, this.y, 40 * (1 - k) + this.r + 4, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  drawBody(ctx, x, y) {
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.arc(x, y, this.r + 7 + Math.sin(this.t * 3) * 1.5, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    this.blob(ctx, x, y, this.r);
    // tespih
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI + this.face + Math.PI / 2;
      ctx.fillStyle = i === 4 ? PAL.red : PAL.ink;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * (this.r + 2), y + Math.sin(a) * (this.r + 2), 2.2, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = PAL.paper; ctx.fillRect(x - 5, y - 3, 10, 1.6);
  }
}

// ---------- Hayalet ----------
class Wraith extends Enemy {
  constructor(x, y) { super(x, y); this.r = 12; this.speed = 80 * this.dm; this.setState('visible'); this.lungeA = 0; }
  untouchable() { return this.state === 'phased' || this.state === 'fade'; }
  ai(dt) {
    const p = this.tgt(); const a = angTo(this.x, this.y, p.x, p.y);
    switch (this.state) {
      case 'visible': this.turnTo(a, 4, dt); this.steer(p.x, p.y, this.speed, dt); if (this.st > 1.7) this.setState('fade'); break;
      case 'fade': this.halt(dt); if (this.st > 0.3) { this.setState('phased'); const ang = rand(0, TAU); this.tx = p.x + Math.cos(ang) * 150; this.ty = p.y + Math.sin(ang) * 150; } break;
      case 'phased': {
        const d = dist(this.x, this.y, this.tx, this.ty);
        if (d > 5) { const s = Math.min(d, 600 * dt); this.x += (this.tx - this.x) / d * s; this.y += (this.ty - this.y) / d * s; World.pushOut(this, this.r); }
        if (this.st > 0.9) this.setState('appear'); break;
      }
      case 'appear': this.face = a; if (this.st > 0.2) { this.setState('wind'); SFX.warn(); } break;
      case 'wind': if (this.st < 0.3) this.face = a; if (this.st > 0.5 / this.dm) { this.setState('lunge'); this.lungeA = this.face; } break;
      case 'lunge': {
        const s = 680 * dt; this.x += Math.cos(this.lungeA) * s; this.y += Math.sin(this.lungeA) * s; World.pushOut(this, this.r);
        const pl = this.tgt();
        if (dist(this.x, this.y, pl.x, pl.y) < this.r + pl.r) { if (pl === Game.decoy) Game.decoy = null; else Game.player.hurt(this); }
        if (this.st > 0.32) this.setState('visible'); break;
      }
    }
  }
  drawTele(ctx) {
    if (this.state === 'wind') {
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.globalAlpha = 0.3 + this.st;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + Math.cos(this.face) * 220, this.y + Math.sin(this.face) * 220); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  drawBody(ctx, x, y, corpse) {
    let al = 0.85;
    if (!corpse) {
      if (this.state === 'fade') al = 0.85 * (1 - this.st / 0.3) + 0.1;
      else if (this.state === 'phased') al = 0.1;
      else if (this.state === 'appear') al = 0.1 + this.st / 0.2 * 0.75;
    }
    // kuyruk
    ctx.globalAlpha = al * 0.5; ctx.fillStyle = PAL.ink;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath(); ctx.arc(x - Math.cos(this.face) * i * 7 + Math.sin(this.t * 6 + i) * 3, y - Math.sin(this.face) * i * 7 + 3, this.r * (1 - i * 0.17), 0, TAU); ctx.fill();
    }
    this.blob(ctx, x, y, this.r, al, '#2a2738');
    ctx.globalAlpha = al; this.eyes(ctx, x, y, '#fff', 3.2, 5); ctx.globalAlpha = 1;
  }
}

// ---------- İkizler (bağlı) ----------
class Twin extends Enemy {
  constructor(x, y) { super(x, y); this.r = 12; this.speed = 82 * this.dm; this.partner = null; this.revive = null; this.reach = 54; this.arc = 1.2; this.cost = 1.5; }
  ai(dt) {
    if (this.revive) {
      this.revive.t -= dt;
      if (this.revive.t <= 0) {
        const n = new Twin(this.revive.x, this.revive.y); n.spawnT = n.spawnMax = 0.4; n.partner = this; this.partner = n;
        Game.enemies.push(n); Floaters.add(n.x, n.y - 30, '復', { color: PAL.red, size: 30 }); SFX.spawn(); this.revive = null;
      }
    }
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    if (this.state === 'chase') {
      this.turnTo(a, 5, dt);
      // ortaklarıyla oyuncuyu sıkıştırmaya çalışırlar
      let tx = p.x, ty = p.y;
      if (this.partner && !this.partner.dead && d > 120) { const pa = angTo(p.x, p.y, this.partner.x, this.partner.y) + Math.PI; tx = p.x + Math.cos(pa) * 90; ty = p.y + Math.sin(pa) * 90; }
      this.steer(tx, ty, this.speed, dt);
      if (d < this.reach + 8 && this.st > 0.3) this.setState('wind');
    } else if (this.state === 'wind') {
      this.turnTo(a, 2, dt); this.halt(dt);
      if (this.st > 0.5 / this.dm) { this.setState('strike'); SFX.swing(); this.meleeHit(this.reach, this.arc); }
    } else if (this.state === 'strike') { this.halt(dt); if (this.st > 0.5) this.setState('chase'); }
  }
  onDeath() {
    const pt = this.partner;
    if (pt && !pt.dead) pt.revive = { x: this.x, y: this.y, t: 1.6 };
    this.revive = null;
  }
  drawTele(ctx) {
    if (this.state === 'wind') this.wedge(ctx, this.reach, this.arc, this.st / (0.5 / this.dm));
    const pt = this.partner;
    if (pt && !pt.dead && pt.spawnT <= 0 && this.seed < pt.seed) {
      ctx.strokeStyle = PAL.red; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5; ctx.setLineDash([3, 6]);
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(pt.x, pt.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    if (this.revive) {
      const k = 1 - this.revive.t / 1.6;
      ctx.strokeStyle = PAL.red; ctx.lineWidth = 3; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.arc(this.revive.x, this.revive.y, 16, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.setLineDash([3, 6]); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.4;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.revive.x, this.revive.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
  }
  drawBody(ctx, x, y) {
    this.blob(ctx, x, y, this.r);
    // maske
    ctx.fillStyle = PAL.paper; ctx.beginPath(); ctx.ellipse(x + Math.cos(this.face) * 3, y + Math.sin(this.face) * 3 - 1, 6, 7, this.face, 0, TAU); ctx.fill();
    this.eyes(ctx, x, y, PAL.ink, 2.6, 5);
    ctx.strokeStyle = PAL.red; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 4, y + 3); ctx.lineTo(x + 4, y + 3); ctx.stroke();
    // katana
    const fx = Math.cos(this.face + 0.7), fy = Math.sin(this.face + 0.7);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + fx * 8, y + fy * 8); ctx.lineTo(x + fx * 26, y + fy * 26); ctx.stroke();
  }
}

// ---------- Seçkin ronin ----------
class Elite extends Enemy {
  constructor(x, y) { super(x, y); this.r = 15; this.hp = this.maxHp = 2; this.elite = true; this.speed = 115 * this.dm; this.orbit = chance(.5) ? 1 : -1; this.cd = rand(0.8, 1.6); this.cost = 4; this.iframes = 0; }
  blockCheck(sx, sy) { return this.state === 'stalk' && Math.abs(angDiff(this.face, angTo(this.x, this.y, sx, sy))) < 1.2; }
  blocks(src) {
    const a = angTo(this.x, this.y, src.x, src.y);
    if (this.blockCheck(src.x, src.y)) {
      Particles.burst(this.x + Math.cos(this.face) * 16, this.y + Math.sin(this.face) * 16, 14, { type: 'spark', color: PAL.red, smin: 200, smax: 500, rmin: 1.5, rmax: 2.5, lmax: 0.35, ang: a, spread: 1.6 });
      SFX.clang(); Game.shake(7); this.setState('aim'); return true;
    }
    return false;
  }
  untouchable() { return this.iframes > 0; }
  onHurt(ang) {
    this.iframes = 0.35; this.setState('stalk'); this.cd = 1.0;
    this.vx = Math.cos(ang) * 500; this.vy = Math.sin(ang) * 500;
    Floaters.add(this.x, this.y - 30, '!', { color: PAL.red, size: 30 });
  }
  ai(dt) {
    this.iframes -= dt;
    const p = this.tgt(); const d = dist(this.x, this.y, p.x, p.y), a = angTo(this.x, this.y, p.x, p.y);
    if (this.state === 'stalk' || this.state === 'chase') {
      this.state = 'stalk';
      this.turnTo(a, 7, dt);
      const tx = p.x - Math.cos(a + this.orbit * 0.9) * 220, ty = p.y - Math.sin(a + this.orbit * 0.9) * 220;
      this.steer(tx, ty, this.speed, dt);
      this.cd -= dt;
      if (this.cd <= 0 && d < 520) { this.setState('aim'); SFX.warn(); }
    } else if (this.state === 'aim') {
      this.halt(dt);
      if (this.st < 0.45) { this.face = a; }
      if (this.st > 0.62 / this.dm) {
        this.setState('dash'); this.dashA = this.face;
        const bt = World.blockT(this.x, this.y, this.x + Math.cos(this.face) * 420, this.y + Math.sin(this.face) * 420, this.r);
        this.dashL = bt >= 0 ? 420 * bt : 420; this.dashD = 0; SFX.dash();
      }
    } else if (this.state === 'dash') {
      const s = 1350 * dt; this.dashD += s;
      this.x += Math.cos(this.dashA) * s; this.y += Math.sin(this.dashA) * s;
      const pl = this.tgt();
      if (dist(this.x, this.y, pl.x, pl.y) < this.r + pl.r + 4) { if (pl === Game.decoy) Game.decoy = null; else Game.player.hurt(this); }
      if (this.dashD >= this.dashL) { World.pushOut(this, this.r); this.setState('recover'); }
    } else if (this.state === 'recover') {
      this.halt(dt); if (this.st > 0.85) { this.setState('stalk'); this.cd = rand(1.2, 2.0) / this.dm; this.orbit *= -1; }
    }
  }
  drawTele(ctx) {
    if (this.state === 'aim') {
      const T = 0.62 / this.dm, k = this.st / T;
      const bt = World.blockT(this.x, this.y, this.x + Math.cos(this.face) * 420, this.y + Math.sin(this.face) * 420, this.r);
      const L = bt >= 0 ? 420 * bt : 420;
      ctx.strokeStyle = PAL.red; ctx.globalAlpha = 0.25 + 0.6 * k; ctx.lineWidth = 2 + 10 * k * k;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + Math.cos(this.face) * L, this.y + Math.sin(this.face) * L); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (this.state === 'recover') { ctx.fillStyle = PAL.red; ctx.font = `bold 18px ${FONT_JP}`; ctx.textAlign = 'center'; ctx.fillText('隙', this.x, this.y - 30); }
  }
  drawBody(ctx, x, y) {
    ctx.globalAlpha = this.iframes > 0 ? 0.5 : 1;
    this.blob(ctx, x, y, this.r);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = PAL.red; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 10, y - 9); ctx.lineTo(x + 10, y + 9); ctx.stroke();
    const fx = Math.cos(this.face), fy = Math.sin(this.face);
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + fx * 10, y + fy * 10); ctx.lineTo(x + fx * 38, y + fy * 38); ctx.stroke();
    ctx.strokeStyle = PAL.paper; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x + fx * 16, y + fy * 16); ctx.lineTo(x + fx * 36, y + fy * 36); ctx.stroke();
    // topuz
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(x - fx * 6, y - fy * 6 - 10, 5, 0, TAU); ctx.fill();
    this.eyes(ctx, x, y, PAL.paper);
    // can noktaları
    for (let i = 0; i < this.maxHp; i++) { ctx.fillStyle = i < this.hp ? PAL.red : 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.arc(x - 5 + i * 10, y + this.r + 8, 3, 0, TAU); ctx.fill(); }
  }
}

const ENEMY_TYPES = {
  grunt: { cls: Grunt, cost: 1, from: [0, 0] },
  shield: { cls: Shield, cost: 2, from: [0, 1] },
  archer: { cls: Archer, cost: 2, from: [0, 2] },
  bomber: { cls: Bomber, cost: 2, from: [0, 3] },
  monk: { cls: Monk, cost: 3, from: [1, 0] },
  twin: { cls: Twin, cost: 3, from: [1, 1] },
  wraith: { cls: Wraith, cost: 3, from: [1, 2] },
  elite: { cls: Elite, cost: 5, from: [2, 0] },
};
