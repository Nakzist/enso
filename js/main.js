'use strict';
// ============================================================
//  ENSŌ — oyun durumu ve ana döngü
// ============================================================
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: false });
const view = { scale: 1, ox: 0, oy: 0, dpr: 1 };

const Game = {
  state: 'title', t: 0, sceneT: 0, paused: false,
  chapter: 0, roomIdx: 0, run: null, room: null, player: null, stats: null,
  enemies: [], bullets: [], corpses: [], trails: [], echoes: [], explosions: [], slashFx: [],
  stain: null, stainCtx: null, roomBg: null, papers: [],
  timeScale: 1, hitstop: 0, slowmo: 0, shakeA: 0, flash: 0, redFlash: 0, decoy: null,
  strokeCounter: 0, tips: {}, roomStats: null, waveIdx: 0, waveTimer: 0, boss: null,
  showFps: false, fps: 60, painting: null, choices: null, hover: -1, meta: null,
  bossBanner: 0, endingLines: null,

  init() {
    for (let i = 0; i < 3; i++) this.papers.push(makePaper(PALETTES[i], 11 + i * 7));
    this.makeLayers(false);
    this.loadMeta();
    this.toTitle();
  },
  // ekran çözünürlüğünde katmanlar: her karede 1:1 kopyalanır (ölçekleme yok → hızlı)
  makeLayers(keep) {
    const vs = view.scale, w = Math.max(1, Math.round(W * vs)), h = Math.max(1, Math.round(H * vs));
    const old = this.floor;
    this.floor = makeCanvas(w, h); this.stain = this.floor; this.stainCtx = this.floor.getContext('2d');
    if (old && keep) this.stainCtx.drawImage(old, 0, 0, w, h);
    this.stainCtx.setTransform(vs, 0, 0, vs, 0, 0);
    this.paperCache = [];
  },
  paperDisp(i) {
    if (!this.paperCache[i]) {
      const vs = view.scale, c = makeCanvas(Math.max(1, Math.round(W * vs)), Math.max(1, Math.round(H * vs)));
      c.getContext('2d').drawImage(this.papers[i], 0, 0, c.width, c.height); this.paperCache[i] = c;
    }
    return this.paperCache[i];
  },
  loadMeta() {
    try { this.meta = JSON.parse(localStorage.getItem('enso_meta')) || null; } catch (e) { this.meta = null; }
    if (!this.meta) this.meta = { runs: 0, wins: 0, best: 0, kills: 0, lastThumb: null };
  },
  saveMeta() { try { localStorage.setItem('enso_meta', JSON.stringify(this.meta)); } catch (e) { } },

  toTitle() {
    this.state = 'title'; this.sceneT = 0; PAL = PALETTES[0]; Ambient.reset(); SFX.setMood(0.2); SFX.setMuffle(0);
    this.titleImg = null;
    if (this.meta.lastThumb) { const im = new Image(); im.src = this.meta.lastThumb; this.titleImg = im; }
  },
  newRun() {
    const stats = baseStats();
    this.stats = stats;
    this.run = { stats, owned: {}, seals: [], gallery: [], kills: 0, time: 0, loop: 0, roomsCleared: 0 };
    this.player = new Player(stats);
    this.chapter = 0; this.roomIdx = 0; this.tips = {};
    this.meta.runs++; this.saveMeta();
    this.toChapterCard();
  },
  toChapterCard() {
    this.state = 'chapter'; this.sceneT = 0; PAL = PALETTES[this.chapter]; Ambient.reset(); SFX.setMood(0.25); SFX.setMuffle(0);
    SFX.gong();
  },
  newStroke() { return ++this.strokeCounter; },

  // ---------------- oda ----------------
  startRoom() {
    const kind = this.roomIdx < ROOMS_PER_CHAPTER ? 'combat' : this.roomIdx === ROOMS_PER_CHAPTER ? 'shrine' : 'boss';
    PAL = PALETTES[this.chapter];
    if (kind === 'shrine') { this.toShrine(); return; }
    this.room = buildRoom(this.chapter, this.roomIdx, kind);
    this.enemies = []; this.bullets = []; this.corpses = []; this.trails = []; this.echoes = []; this.explosions = []; this.slashFx = [];
    Particles.list = []; Floaters.list = []; this.decoy = null; this.boss = null;
    this.timeScale = 1; this.hitstop = 0; this.slowmo = 0; this.flash = 0; this.redFlash = 0;
    this.buildRoomBg();
    const s = this.stainCtx;
    this.player.resetRoom(150, H / 2);
    this.roomStats = { strokes: [], ensos: 0, ensos2: [], kills: 0, killsAt: [], hits: 0, hitsAt: [], maxCombo: 0, time: 0, par: 18 + this.chapter * 6 + this.roomIdx * 3, shieldUsed: false, healUsed: false, kind };
    this.waveIdx = 0; this.waveTimer = 0.7;
    // öğretici yazı yere boyanır
    const tut = TUTORIAL[`${this.chapter}-${this.roomIdx}`];
    if (tut && kind === 'combat') {
      s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillStyle = PAL.ink;
      s.globalAlpha = 0.42; s.font = `italic 26px ${FONT_TITLE}`; s.fillText(tut[0], W / 2, H - 92);
      s.globalAlpha = 0.32; s.font = `italic 21px ${FONT_TITLE}`; s.fillText(tut[1], W / 2, H - 60);
      s.globalAlpha = 1;
    }
    if (kind === 'boss') {
      const B = BOSSES[this.chapter];
      const b = new B(this.chapter === 2 ? W * 0.62 : W * 0.7, H / 2);
      this.enemies.push(b); this.boss = b; this.bossBanner = 3.2;
      SFX.setMood(1.2); SFX.gong();
    } else SFX.setMood(1.0);
    this.state = 'play'; this.sceneT = 0;
  },
  buildRoomBg() {
    const c = this.stainCtx, vs = view.scale;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.paperDisp(this.chapter), 0, 0);
    c.setTransform(vs, 0, 0, vs, 0, 0);
    const R = this.room;
    // arena çerçevesi: kalın fırça
    const fr = [{ x: ARENA.x0 - 4, y: ARENA.y0 - 4 }, { x: ARENA.x1 + 4, y: ARENA.y0 - 2 }];
    brushStroke(c, fr, { w: 9, color: PAL.ink, alpha: 0.75, seed: 1, dry: 5 });
    brushStroke(c, [{ x: ARENA.x1 + 3, y: ARENA.y0 - 6 }, { x: ARENA.x1 + 5, y: ARENA.y1 + 4 }], { w: 9, color: PAL.ink, alpha: 0.75, seed: 2, dry: 5 });
    brushStroke(c, [{ x: ARENA.x1 + 6, y: ARENA.y1 + 3 }, { x: ARENA.x0 - 4, y: ARENA.y1 + 5 }], { w: 9, color: PAL.ink, alpha: 0.75, seed: 3, dry: 5 });
    brushStroke(c, [{ x: ARENA.x0 - 3, y: ARENA.y1 + 6 }, { x: ARENA.x0 - 5, y: ARENA.y0 - 6 }], { w: 9, color: PAL.ink, alpha: 0.75, seed: 4, dry: 5 });
    // çerçeve dışını hafif karart
    c.fillStyle = PAL.wash + '0.08)';
    c.fillRect(0, 0, W, ARENA.y0 - 6); c.fillRect(0, ARENA.y1 + 6, W, H); c.fillRect(0, 0, ARENA.x0 - 6, H); c.fillRect(ARENA.x1 + 6, 0, W, H);
    // kayalar: mürekkep yıkaması
    for (const r of R.rocks) {
      inkBlob(c, r.x + 4, r.y + 6, r.r * 1.15, r.seed + 5, PAL.ink, 0.12);
      inkBlob(c, r.x, r.y, r.r, r.seed, PAL.ink, 0.55);
      inkBlob(c, r.x - r.r * 0.2, r.y - r.r * 0.2, r.r * 0.55, r.seed + 1, PAL.paper, 0.12);
      ensoStroke(c, r.x, r.y, r.r * 0.98, 4, PAL.ink, r.seed, 0.7, 0.8, rand(0, TAU));
      // yosun noktaları
      const Rn = mulberry32(r.seed);
      for (let i = 0; i < 6; i++) { const a = Rn() * TAU; c.fillStyle = PAL.ink; c.globalAlpha = 0.8; c.beginPath(); c.arc(r.x + Math.cos(a) * r.r * 0.9, r.y + Math.sin(a) * r.r * 0.9, 1.5 + Rn() * 2, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
    }
    // bambu çitler
    for (const q of R.rects) {
      const vert = q.h > q.w;
      const n = vert ? Math.max(2, Math.round(q.w / 9)) : Math.max(2, Math.round(q.h / 9));
      c.fillStyle = PAL.ink; c.globalAlpha = 0.12; c.fillRect(q.x + 3, q.y + 4, q.w, q.h); c.globalAlpha = 1;
      for (let i = 0; i < n; i++) {
        const off = (i + 0.5) / n;
        const pts = vert ? [{ x: q.x + q.w * off, y: q.y }, { x: q.x + q.w * off, y: q.y + q.h }] : [{ x: q.x, y: q.y + q.h * off }, { x: q.x + q.w, y: q.y + q.h * off }];
        brushStroke(c, pts, { w: 8, color: PAL.ink, alpha: 0.7, seed: q.seed + i, taperIn: 3, taperOut: 6 });
        // boğumlar
        const L = vert ? q.h : q.w;
        for (let k = 28; k < L; k += 34) {
          c.fillStyle = PAL.paper; c.globalAlpha = 0.8;
          if (vert) c.fillRect(q.x + q.w * off - 4, q.y + k, 8, 1.5); else c.fillRect(q.x + k, q.y + q.h * off - 4, 1.5, 8);
        }
        c.globalAlpha = 1;
      }
      // bağ ipi
      c.strokeStyle = PAL.red; c.lineWidth = 2;
      if (vert) { c.beginPath(); c.moveTo(q.x - 2, q.y + q.h * 0.3); c.lineTo(q.x + q.w + 2, q.y + q.h * 0.3); c.moveTo(q.x - 2, q.y + q.h * 0.7); c.lineTo(q.x + q.w + 2, q.y + q.h * 0.7); c.stroke(); }
      else { c.beginPath(); c.moveTo(q.x + q.w * 0.3, q.y - 2); c.lineTo(q.x + q.w * 0.3, q.y + q.h + 2); c.moveTo(q.x + q.w * 0.7, q.y - 2); c.lineTo(q.x + q.w * 0.7, q.y + q.h + 2); c.stroke(); }
    }
  },
  spawnEnemy(type, x, y) {
    const E = new ENEMY_TYPES[type].cls(x, y);
    this.enemies.push(E); SFX.spawn(); return E;
  },
  spawnWave() {
    const wave = this.room.waves[this.waveIdx++];
    let pendingTwin = null;
    for (const type of wave) {
      const s = World.freeSpot(260);
      const e = this.spawnEnemy(type, s.x, s.y);
      e.spawnT = e.spawnMax = 0.85 + Math.random() * 0.4;
      if (type === 'twin') {
        if (pendingTwin) {
          e.partner = pendingTwin; pendingTwin.partner = e;
          // ikiz yakınında doğsun
          const a = rand(0, TAU); const nx = pendingTwin.x + Math.cos(a) * 90, ny = pendingTwin.y + Math.sin(a) * 90;
          if (!World.inWall(nx, ny, 16)) { e.x = nx; e.y = ny; }
          pendingTwin = null;
        } else pendingTwin = e;
      }
    }
    this.waveTimer = 9;
  },

  // ---------------- savaş olayları ----------------
  sweep(ax, ay, bx, by, sid, src, slashR) {
    const ang = angTo(ax, ay, bx, by);
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (distToSeg(e.x, e.y, ax, ay, bx, by) < e.r + slashR) {
        const r = e.onSlash(ang, sid, src);
        if (r === 'block') return 'block';
      }
    }
    for (const b of this.bullets) {
      if (b.enemy && !b.dead && distToSeg(b.x, b.y, ax, ay, bx, by) < b.r + slashR) this.cutBullet(b, ang, src);
    }
    return 'none';
  },
  cutBullet(b, ang, src) {
    b.dead = true; SFX.cut();
    Particles.burst(b.x, b.y, 6, { type: 'spark', color: PAL.red, smin: 150, smax: 400, rmin: 1, rmax: 2, lmax: 0.25, ang: ang + Math.PI / 2, spread: 0.6 });
    Particles.burst(b.x, b.y, 6, { type: 'spark', color: PAL.red, smin: 150, smax: 400, rmin: 1, rmax: 2, lmax: 0.25, ang: ang - Math.PI / 2, spread: 0.6 });
    const p = this.player; p.ink = Math.min(this.stats.maxInk, p.ink + this.stats.bulletRefund);
    if (this.stats.ricochet) {
      let a = Math.atan2(-b.vy, -b.vx);
      if (b.owner && !b.owner.dead) a = angTo(b.x, b.y, b.owner.x, b.owner.y);
      const nb = new Bullet(b.x, b.y, a, 720, { enemy: false, kind: b.kind, r: Math.max(5, b.r), life: 2 });
      nb.sid = this.newStroke(); this.bullets.push(nb);
    }
  },
  onKill(e, ang, src) {
    const rs = this.roomStats; rs.kills++; this.run.kills++;
    rs.killsAt.push({ x: e.x, y: e.y, ang, r: e.r, seed: e.seed });
    this.corpses.push(new Corpse(e, ang));
    const s = this.stainCtx;
    splatter(s, e.x, e.y, ang, e.r * 0.85, PAL.ink, e.seed);
    for (let i = 0; i < 4; i++) { s.globalAlpha = 0.8; s.fillStyle = PAL.red; s.beginPath(); s.arc(e.x + Math.cos(ang) * rand(10, 50) + rand(-8, 8), e.y + Math.sin(ang) * rand(10, 50) + rand(-8, 8), rand(1.5, 4), 0, TAU); s.fill(); }
    s.globalAlpha = 1;
    Particles.burst(e.x, e.y, 14, { color: PAL.ink, ang, spread: 1.2, smin: 150, smax: 520, rmin: 2, rmax: 5, lmin: 0.3, lmax: 0.7, stain: true });
    Particles.burst(e.x, e.y, 6, { color: PAL.red, ang, spread: 1.6, smin: 100, smax: 380, rmin: 1.5, rmax: 3.5, stain: true });
    this.slashFx.push({ x: e.x, y: e.y, ang, t: 0, r: e.r });
    this.shake(4);
    const pl = this.player;
    const fromPlayer = src === pl || (src && (src.isEcho || src.isTrail || src.friendlyBlast)) || (src instanceof Bullet && !src.enemy);
    if (fromPlayer) {
      pl.ink = Math.min(this.stats.maxInk, pl.ink + this.stats.killRefund);
      if (src === pl || (src && src.isEcho)) { pl.combo++; }
      SFX.kill(pl.combo);
      if (this.stats.explodeChance > 0 && chance(this.stats.explodeChance) && !(e instanceof Bomber)) this.explode(e.x, e.y, 85, 0.12, null, true);
    } else SFX.kill(0);
  },
  explode(x, y, r, delay, owner, friendly = false) {
    this.explosions.push({ x, y, r, t: delay, friendly, owner });
  },
  updateExplosions(wdt) {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const X = this.explosions[i]; X.t -= wdt;
      if (X.t > 0) continue;
      this.explosions.splice(i, 1);
      SFX.explode(); this.shake(13); this.flash = Math.max(this.flash, 0.15);
      Particles.add({ type: 'ring', x: X.x, y: X.y, r0: 10, r1: X.r, size: 10, max: 0.45, color: X.friendly ? PAL.ink : PAL.red, alpha: 0.9 });
      Particles.burst(X.x, X.y, 26, { color: PAL.ink, smin: 200, smax: 600, rmin: 2, rmax: 6, stain: true });
      const s = this.stainCtx; inkBlob(s, X.x, X.y, X.r * 0.55, randi(1, 9999), PAL.ink, 0.5);
      splatter(s, X.x, X.y, rand(0, TAU), X.r * 0.35, X.friendly ? PAL.ink : PAL.red, randi(1, 9999));
      for (const e of this.enemies) {
        if (e.dead || e.spawnT > 0 || e.isBoss) continue;
        if (dist(e.x, e.y, X.x, X.y) < X.r + e.r) {
          const a = angTo(X.x, X.y, e.x, e.y), src = X.friendly ? { x: X.x, y: X.y, friendlyBlast: true } : X.owner;
          if (e.elite) e.damage(1, a, src); else e.kill(a, src);
        }
      }
      for (const b of this.bullets) if (b.enemy && dist(b.x, b.y, X.x, X.y) < X.r) b.dead = true;
      const p = this.player;
      if (!X.friendly && dist(p.x, p.y, X.x, X.y) < X.r + p.hitR) p.hurt(X.owner);
    }
  },
  applyEnso(poly, sid) {
    const rs = this.roomStats; rs.ensos++; rs.ensos2.push(poly.map(q => ({ x: q.x, y: q.y })));
    const c = polyCentroid(poly);
    let rad = 0; for (const q of poly) rad = Math.max(rad, dist(q.x, q.y, c.x, c.y));
    let kills = 0;
    for (const e of this.enemies) {
      if (e.dead || e.spawnT > 0) continue;
      if (!pointInPoly(e.x, e.y, poly)) continue;
      if (e.isBoss) { e.ensoHit(sid, poly); kills++; }
      else if (!e.untouchable()) { e.kill(angTo(c.x, c.y, e.x, e.y), this.player); kills++; }
    }
    for (const b of this.bullets) {
      if (b.enemy && !b.dead && pointInPoly(b.x, b.y, poly)) {
        if (this.stats.voidEnso && b.owner && !b.owner.dead) { b.enemy = false; const a = angTo(b.x, b.y, b.owner.x, b.owner.y); b.vx = Math.cos(a) * 700; b.vy = Math.sin(a) * 700; b.sid = this.newStroke(); b.life = 2; }
        else b.dead = true;
      }
    }
    const closed = poly.concat([poly[0], poly[1] || poly[0]]);
    brushStroke(this.stainCtx, closed, { w: 12, color: PAL.red, alpha: 0.55, seed: sid, dry: 6 });
    this.stainCtx.globalAlpha = 0.07; this.stainCtx.fillStyle = PAL.red;
    this.stainCtx.beginPath(); this.stainCtx.moveTo(poly[0].x, poly[0].y); for (const q of poly) this.stainCtx.lineTo(q.x, q.y); this.stainCtx.closePath(); this.stainCtx.fill(); this.stainCtx.globalAlpha = 1;
    Particles.add({ type: 'ring', x: c.x, y: c.y, r0: rad * 0.3, r1: rad * 1.4, size: 14, max: 0.6, color: PAL.red, alpha: 0.8 });
    Particles.add({ type: 'ring', x: c.x, y: c.y, r0: rad * 1.2, r1: rad * 0.2, size: 4, max: 0.5, color: PAL.ink, alpha: 0.6 });
    this.flash = Math.max(this.flash, 0.35); this.shake(10); this.hitstop = Math.max(this.hitstop, 0.12);
    SFX.enso();
    Floaters.add(c.x, c.y, kills > 1 ? `ENSŌ ×${kills}` : 'ENSŌ', { color: PAL.red, size: 40 + Math.min(kills, 6) * 4, max: 1.3, vy: -20 });
    const p = this.player; p.ink = Math.min(this.stats.maxInk, p.ink + this.stats.ensoRefund);
    if (this.stats.petals) {
      for (let i = 0; i < 12; i++) { const b = new Bullet(c.x, c.y, i / 12 * TAU, 620, { enemy: false, kind: 'blade', r: 7, life: 0.9, pierce: true }); b.sid = this.newStroke(); b.multi = true; this.bullets.push(b); }
    }
  },
  endStroke(p, completed) {
    const rs = this.roomStats;
    rs.maxCombo = Math.max(rs.maxCombo, p.combo);
    if (p.combo >= 2) {
      const words = ['', '', 'İKİ KESİK', 'ÜÇ KESİK', 'DÖRT KESİK', 'BEŞ KESİK', 'ALTI KESİK', 'YEDİ KESİK'];
      Floaters.add(p.x, p.y - 40, words[p.combo] || `${p.combo} KESİK`, { color: p.combo >= 4 ? PAL.red : PAL.ink, size: 24 + Math.min(p.combo, 8) * 3, max: 1.2 });
    }
    if (p.combo > 0) this.hitstop = Math.max(this.hitstop, Math.min(0.2, 0.03 + p.combo * 0.03));
    if (this.stats.comboHeal && p.combo >= 4 && !rs.healUsed && p.hp < this.stats.maxHp) {
      rs.healUsed = true; p.hp++; SFX.heal(); Floaters.add(p.x, p.y - 70, '命 +1', { color: PAL.red, size: 26 });
    }
    if (this.stats.afterSlow) this.slowmo = Math.max(this.slowmo, 1.0);
    if (completed && this.stats.echo) this.echoes.push(new Echo(p.path.map(q => ({ x: q.x, y: q.y })), p.cum.slice(), this.stats.dashSpeed, this.stats.slashR));
  },
  addTrail(pts, color) {
    if (pts.length < 2) return;
    const copy = pts.map(q => ({ x: q.x, y: q.y }));
    this.trails.push({ pts: copy, t: 0, max: 0.9, color: color || PAL.ink, seed: randi(1, 9999) });
    brushStroke(this.stainCtx, copy, { w: 6, color: color || PAL.ink, alpha: 0.12, seed: randi(1, 999) });
    if (!color) {
      const st = this.stats;
      if (st.dryTrail || st.inkWall) {
        const tsid = this.newStroke();
        for (let i = 0; i < copy.length - 1; i += 2) {
          const a = copy[i], b = copy[Math.min(copy.length - 1, i + 2)];
          if (st.dryTrail) this.room.caps.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r: 7, life: 2, max: 2, kind: 'dry', solid: false, sid: tsid });
          if (st.inkWall) this.room.caps.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r: 6, life: 1.6, max: 1.6, kind: 'wall', bulletOnly: true });
        }
      }
    }
  },
  onPlayerHurt(p, src) {
    const rs = this.roomStats; rs.hits++; rs.hitsAt.push({ x: p.x, y: p.y, seed: randi(1, 9999) });
    SFX.hurt(); this.shake(16); this.hitstop = 0.2; this.redFlash = 0.5; this.slowmo = 0.6;
    splatter(this.stainCtx, p.x, p.y, rand(0, TAU), 14, PAL.red, randi(1, 9999));
    Particles.burst(p.x, p.y, 20, { color: PAL.red, smin: 100, smax: 400, rmin: 2, rmax: 4, stain: true });
    for (const b of this.bullets) if (b.enemy && dist(b.x, b.y, p.x, p.y) < 150) b.dead = true;
    if (p.hp <= 0) this.playerDie();
  },
  playerDie() {
    this.state = 'dying'; this.sceneT = 0; SFX.gong(); SFX.setMood(0.1);
    // yarım kalan son tablo da galeriye girer
    try {
      if (this.roomStats && (this.roomStats.strokes.length || this.roomStats.kills)) {
        const roomNo = this.roomIdx === ROOMS_PER_CHAPTER + 1 ? 'Boss' : `${this.roomIdx + 1}/${ROOMS_PER_CHAPTER}`;
        const d = Painting.build(this.roomStats, this.chapter, roomNo);
        d.grade = { k: '死', name: 'Son nefes' }; d.title = pick(['Son Nefes', 'Yarım Kalan Çizgi', 'Kuruyan Mürekkep']);
        this.run.gallery.push({ thumb: Painting.thumb(d, this.papers[this.chapter]), data: d });
      }
    } catch (e) { }
    this.meta.kills += this.run.kills;
    this.meta.best = Math.max(this.meta.best, this.chapter * 6 + this.roomIdx);
    this.saveMeta();
  },
  onBossDefeated(b, ang) {
    const rs = this.roomStats; rs.kills++; this.run.kills++;
    rs.killsAt.push({ x: b.x, y: b.y, ang, r: 40, seed: b.seed });
    this.hitstop = 0.35; this.shake(24); this.flash = 0.8; this.slowmo = 2.0;
    SFX.enso(); SFX.gong();
    const s = this.stainCtx;
    for (let i = 0; i < 4; i++) splatter(s, b.x + rand(-20, 20), b.y + rand(-20, 20), ang + rand(-0.5, 0.5), 30, i % 2 ? PAL.red : PAL.ink, randi(1, 9999));
    Particles.burst(b.x, b.y, 60, { color: PAL.ink, smin: 200, smax: 900, rmin: 2, rmax: 7, stain: true });
    Particles.burst(b.x, b.y, 30, { color: PAL.red, smin: 200, smax: 700, rmin: 2, rmax: 5, stain: true });
    Particles.add({ type: 'ring', x: b.x, y: b.y, r0: 10, r1: 400, size: 20, max: 0.9, color: PAL.red, alpha: 0.9 });
    if (!(b instanceof BossHand)) this.corpses.push(new Corpse(b, ang));
    Floaters.add(b.x, b.y - 60, '討', { color: PAL.red, size: 80, max: 2.2, vy: -10 });
    for (const e of this.enemies) if (!e.dead && e !== b) e.kill(rand(0, TAU), b);
    for (const bl of this.bullets) bl.dead = true;
    for (const c of this.room.caps) if (c.kind === 'boss') { c.wet = 0; c.life = Math.min(c.life, 1); }
    this.player.invuln = Math.max(this.player.invuln, 4);
    this.bossDeadT = 0;
  },

  // ---------------- akış ----------------
  roomClear() {
    this.state = 'clear'; this.sceneT = 0; this.slowmo = Math.max(this.slowmo, 1.2);
    SFX.setMood(0.3); SFX.heal();
    this.run.roomsCleared++;
  },
  toPainting() {
    const roomNo = this.roomIdx === ROOMS_PER_CHAPTER + 1 ? 'Boss' : `${this.roomIdx + 1}/${ROOMS_PER_CHAPTER}`;
    this.roomStats.time = this.roomStats.time;
    this.painting = Painting.build(this.roomStats, this.chapter, roomNo);
    this.painting.paper = this.papers[this.chapter];

    this.painting.stamped = false;
    this.state = 'painting'; this.sceneT = 0;
  },
  afterPainting() {
    const thumb = Painting.thumb(this.painting, this.papers[this.chapter]);
    this.run.gallery.push({ thumb, data: this.painting });
    const isBoss = this.roomIdx === ROOMS_PER_CHAPTER + 1;
    if (isBoss && this.chapter === 2) { this.toEnding(); return; }
    this.toUpgrade(isBoss ? 2 : 1, 'Bir mühür seç', () => {
      if (isBoss) { this.chapter++; this.roomIdx = 0; this.toChapterCard(); }
      else { this.roomIdx++; this.startRoom(); }
    });
  },
  toUpgrade(minR, header, then) {
    this.choices = rollUpgrades(this.run.owned, 3, minR).map(u => ({ kind: 'up', u }));
    if (!this.choices.length) { then(); return; }
    this.choiceHeader = header; this.afterChoice = then;
    this.state = 'upgrade'; this.sceneT = 0; this.hover = -1;
  },
  toShrine() {
    this.choices = [
      { kind: 'heal', name: 'Dinlen', k: '休', desc: 'Tüm canını yenile.', r: 1 },
      { kind: 'meditate', name: 'Meditasyon', k: '禅', desc: 'Nadir ya da efsane bir mühür seç.', r: 2 },
    ];
    this.choiceHeader = 'Tapınak — bir nefes al';
    this.afterChoice = () => { this.roomIdx++; this.startRoom(); };
    this.state = 'shrine'; this.sceneT = 0; this.hover = -1; SFX.setMood(0.15); SFX.gong();
    Ambient.reset();
  },
  choose(i) {
    const c = this.choices[i]; if (!c) return;
    SFX.pick();
    if (c.kind === 'up') {
      c.u.apply(this.stats, this.player);
      this.run.owned[c.u.id] = (this.run.owned[c.u.id] || 0) + 1; this.run.seals.push(c.u);
      this.player.hp = Math.min(this.player.hp, this.stats.maxHp);
      this.afterChoice();
    } else if (c.kind === 'heal') {
      this.player.hp = this.stats.maxHp; SFX.heal(); this.afterChoice();
    } else if (c.kind === 'meditate') {
      const then = this.afterChoice;
      this.toUpgrade(2, 'Meditasyon — bir mühür seç', then);
    }
  },
  toEnding() {
    this.state = 'ending'; this.sceneT = 0; SFX.setMood(0.15);
    this.endingLines = [
      'Fırça, titreyen elden kaydı.',
      'Bu dünyayı çizen el, ilk kez durdu.',
      'Her kesiğin bir çizgiydi.  Her çizgin bir resim.',
      'Kağıt boş.  Fırça artık sende.',
    ];
    this.meta.wins++; this.meta.kills += this.run.kills; this.meta.best = Math.max(this.meta.best, 18);
    // en iyi resim başlıkta yaşasın
    const best = this.run.gallery.slice().sort((a, b) => GRADES.indexOf(a.data.grade) - GRADES.indexOf(b.data.grade))[0];
    if (best) { try { this.meta.lastThumb = best.thumb.toDataURL('image/jpeg', 0.8); } catch (e) { } }
    this.saveMeta();
  },
  onBlur() { if (this.state === 'play') { this.paused = true; if (this.player && this.player.state === 'draw') this.player.cancelDraw(); } },
  shake(a) { this.shakeA = Math.max(this.shakeA, a); },

  // ---------------- güncelleme ----------------
  update(dt) {
    this.t += dt; this.sceneT += dt;
    Input.pollPad(dt);
    // gamepad: imleç oyuncuyla birlikte taşınır (çizim dışında)
    if (Input.padActive && this.player && this.state === 'play') {
      const p = this.player;
      if (this._lpx != null && p.state !== 'draw' && p.state !== 'dash') { Input.mx += p.x - this._lpx; Input.my += p.y - this._lpy; }
      this._lpx = p.x; this._lpy = p.y;
    }
    if (Input.hit('KeyM')) SFX.toggleMute();
    if (Input.hit('F3') || Input.hit('KeyF')) this.showFps = !this.showFps;
    SFX.updateMusic(dt);
    Floaters.update(dt);
    switch (this.state) {
      case 'title':
        Ambient.update(dt);
        if (Input.mPressed[0] || Input.hit('Enter') || Input.hit('Space')) { SFX.ui(); this.newRun(); }
        break;
      case 'chapter':
        Ambient.update(dt);
        if (this.sceneT > 1.2 && (Input.mPressed[0] || Input.hit('Enter') || Input.hit('Space'))) { SFX.ui(); this.startRoom(); }
        break;
      case 'play': case 'clear': case 'dying':
        this.updatePlay(dt); break;
      case 'painting':
        if (!this.painting.stamped && this.sceneT > 3.0) { this.painting.stamped = true; SFX.stamp(); }
        if (Input.hit('KeyP')) { Painting.save(this.painting, this.papers[this.chapter]); SFX.stamp(); this.savedT = this.t; }
        if (Input.mPressed[0] || Input.hit('Enter') || Input.hit('Space')) {
          if (this.sceneT < 3.3) { this.sceneT = 3.3; } else { SFX.ui(); this.afterPainting(); }
        }
        break;
      case 'upgrade': case 'shrine':
        Ambient.update(dt);
        this.hover = UI.choiceAt(Input.mx, Input.my, this.choices.length);
        if (this.sceneT > 0.4) {
          if (Input.mPressed[0] && this.hover >= 0) this.choose(this.hover);
          for (let i = 0; i < 3; i++) if (Input.hit('Digit' + (i + 1))) this.choose(i);
        }
        break;
      case 'ending':
        Ambient.update(dt);
        if (this.sceneT > 16 || (this.sceneT > 2 && Input.mPressed[0])) { this.state = 'victory'; this.sceneT = 0; SFX.gong(); }
        break;
      case 'dead': case 'victory':
        Ambient.update(dt);
        if (this.sceneT > 1.2) {
          if (Input.hit('KeyR') || Input.mPressed[0]) { SFX.ui(); this.newRun(); }
          else if (Input.hit('Escape')) this.toTitle();
        }
        if (Input.hit('KeyP') && this.run.gallery.length) { const g = this.run.gallery[this.run.gallery.length - 1]; Painting.save(g.data, this.papers[PALETTES.indexOf(g.data.pal)]); SFX.stamp(); this.savedT = this.t; }
        break;
    }
  },
  updatePlay(dt) {
    if (this.state === 'play' && Input.hit('Escape')) { this.paused = !this.paused; if (this.paused && this.player.state === 'draw') this.player.cancelDraw(); }
    if (this.paused) {
      if (Input.hit('KeyQ')) { this.paused = false; this.playerDie(); this.state = 'dead'; this.sceneT = 0; }
      if (Input.mPressed[0]) this.paused = false;
      SFX.setMuffle(0.7);
      return;
    }
    const p = this.player;
    // zaman ölçeği
    let target = 1;
    if (p.state === 'draw') target = this.stats.drawSlow;
    else if (p.state === 'dash') target = 0.12;
    else if (this.slowmo > 0) target = 0.3;
    if (this.state === 'dying') target = 0.15;
    this.timeScale = damp(this.timeScale, target, target < this.timeScale ? 22 : 7, dt);
    this.slowmo -= dt;
    SFX.setMuffle(this.state === 'play' ? clamp((1 - this.timeScale) * 1.1, 0, 1) : 0.3);
    let wdt = dt * this.timeScale;
    if (this.hitstop > 0) { this.hitstop -= dt; wdt = 0; }
    this.shakeA = Math.max(0, this.shakeA - dt * 60);
    this.flash = Math.max(0, this.flash - dt * 2.2); this.redFlash = Math.max(0, this.redFlash - dt * 1.5);
    this.bossBanner -= dt;
    if (this.state === 'play') this.roomStats.time += wdt;

    if (this.hitstop <= 0 || p.state === 'draw') {
      if (this.state !== 'dying') p.update(dt, wdt);
    }
    for (const e of this.echoes) e.update(dt, wdt);
    this.echoes = this.echoes.filter(e => !e.done || e.after.length);
    if (this.decoy) { this.decoy.t -= wdt; if (this.decoy.t <= 0) this.decoy = null; }
    for (const e of this.enemies) if (!e.dead) e.update(wdt);
    // mermiler
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.update(wdt);
      if (b.dead) continue;
      if (b.enemy) {
        if (dist(b.x, b.y, p.x, p.y) < b.r + p.hitR && p.state !== 'dash') { if (p.hurt(b.owner)) b.dead = true; }
        else if (this.decoy && dist(b.x, b.y, this.decoy.x, this.decoy.y) < b.r + 10) { b.dead = true; }
      } else {
        for (const e of this.enemies) {
          if (e.dead || e.spawnT > 0) continue;
          if (dist(b.x, b.y, e.x, e.y) < b.r + e.r) {
            const r = e.onSlash(Math.atan2(b.vy, b.vx), b.sid, b);
            if (!b.pierce && r !== 'none') { b.dead = true; break; }
            if (r === 'block') { b.dead = true; break; }
          }
        }
      }
    }
    this.bullets = this.bullets.filter(b => !b.dead);
    this.updateExplosions(wdt);
    // kapsüller (boss mürekkebi, kuru iz, duvar)
    const caps = this.room.caps; let solidNew = false;
    for (let i = caps.length - 1; i >= 0; i--) {
      const c = caps[i]; c.life -= wdt;
      if (c.kind === undefined && c.boss) c.kind = 'boss';
      if (c.kind === 'boss' && c.wet > 0) {
        c.wet -= wdt;
        if (distToSeg(p.x, p.y, c.ax, c.ay, c.bx, c.by) < c.r + p.hitR) p.hurt(this.boss);
        if (c.wet <= 0) { c.solid = true; solidNew = true; }
      } else if (c.kind === 'dry') {
        for (const e of this.enemies) if (!e.dead && e.spawnT <= 0 && !e.isBoss && !e.untouchable() && e.lastStroke !== c.sid && distToSeg(e.x, e.y, c.ax, c.ay, c.bx, c.by) < c.r + e.r) {
          e.lastStroke = c.sid; e.damage(1, angTo(c.ax, c.ay, c.bx, c.by), { x: c.ax, y: c.ay, isTrail: true });
        }
      }
      if (c.life <= 0) caps.splice(i, 1);
    }
    if (solidNew) { World.pushOut(p, p.r); for (const e of this.enemies) if (!e.dead && !(e instanceof BossHand)) World.pushOut(e, e.r); }
    for (let i = this.room.puddles.length - 1; i >= 0; i--) { const q = this.room.puddles[i]; q.life -= wdt; if (q.life <= 0) this.room.puddles.splice(i, 1); }
    // cesetler / izler / fx
    this.corpses = this.corpses.filter(c => c.update(wdt));
    for (const t of this.trails) t.t += dt;
    this.trails = this.trails.filter(t => t.t < t.max);
    for (const f of this.slashFx) f.t += dt;
    this.slashFx = this.slashFx.filter(f => f.t < 0.3);
    Particles.update(wdt);
    Ambient.update(wdt);
    this.enemies = this.enemies.filter(e => !e.dead);

    // dalgalar ve oda bitişi
    if (this.state === 'play') {
      const R = this.room;
      if (R.kind === 'combat') {
        const alive = this.enemies.length;
        this.waveTimer -= wdt;
        if (this.waveIdx < R.waves.length && (this.waveTimer <= 0 || (alive <= 1 && this.waveTimer < 8.2 && this.waveIdx > 0) || (this.waveIdx === 0 && this.waveTimer <= 0))) this.spawnWave();
        if (this.waveIdx >= R.waves.length && alive === 0 && this.explosions.length === 0) this.roomClear();
      } else if (R.kind === 'boss') {
        if (this.boss && this.boss.dead) {
          this.bossDeadT += dt;
          if (this.bossDeadT > 1.6 && this.explosions.length === 0) this.roomClear();
        }
      }
    } else if (this.state === 'clear') {
      if (this.sceneT > 1.5) this.toPainting();
    } else if (this.state === 'dying') {
      if (this.sceneT > 2.2) { this.state = 'dead'; this.sceneT = 0; }
    }
  },
};

// ============================================================
//  Çizim
// ============================================================
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const ww = window.innerWidth, wh = window.innerHeight;
  canvas.width = Math.round(ww * dpr); canvas.height = Math.round(wh * dpr);
  canvas.style.width = ww + 'px'; canvas.style.height = wh + 'px';
  const s = Math.min(ww / W, wh / H);
  view.scale = s * dpr; view.ox = (ww - W * s) / 2 * dpr; view.oy = (wh - H * s) / 2 * dpr; view.dpr = dpr;
  Input.setView(s, (ww - W * s) / 2, (wh - H * s) / 2);
  if (Game.papers.length) Game.makeLayers(true);
}
window.addEventListener('resize', resize);

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d0b09'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  const G = Game;
  switch (G.state) {
    case 'title': UI.drawTitle(ctx); break;
    case 'chapter': UI.drawChapter(ctx); break;
    case 'play': case 'clear': case 'dying': renderWorld(ctx); UI.drawHUD(ctx); if (G.paused) UI.drawPause(ctx); break;
    case 'painting': renderWorld(ctx); UI.drawPainting(ctx); break;
    case 'upgrade': case 'shrine': UI.drawChoices(ctx); break;
    case 'ending': UI.drawEnding(ctx); break;
    case 'dead': case 'victory': UI.drawGameOver(ctx); break;
  }
  Floaters.list.length && (G.state !== 'play' && G.state !== 'clear' && G.state !== 'dying') && Floaters.draw(ctx);
  UI.drawCursor(ctx);
  if (G.showFps) { ctx.fillStyle = '#000'; ctx.globalAlpha = 0.6; ctx.fillRect(W - 92, H - 30, 86, 24); ctx.globalAlpha = 1; ctx.fillStyle = '#0f0'; ctx.font = '14px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(`${G.fps.toFixed(0)} FPS`, W - 84, H - 18); }
  ctx.restore();
}

function renderWorld(c) {
  const G = Game, p = G.player;
  c.save();
  if (G.shakeA > 0.1) c.translate(rand(-1, 1) * G.shakeA * 0.6, rand(-1, 1) * G.shakeA * 0.6);
  c.drawImage(G.floor, 0, 0, W, H);
  // su birikintileri
  for (const q of G.room.puddles) {
    const k = Math.min(1, q.life / 1.5, (q.max - q.life) * 4);
    inkBlob(c, q.x, q.y, q.r, q.seed, PAL.ink, 0.35 * k);
    c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 2; c.globalAlpha = k;
    c.beginPath(); c.arc(q.x, q.y, q.r * (0.5 + 0.3 * Math.sin(G.t * 2 + q.seed)), 0, TAU); c.stroke(); c.globalAlpha = 1;
  }
  // kapsüller
  c.lineCap = 'round';
  {
    // tek yol halinde çiz: üst üste binen yarı saydam boncuk görüntüsü olmasın
    const wet = [], dry = [], fade = [], ptrail = [], wall = [];
    for (const cp of G.room.caps) {
      if (cp.kind === 'boss') { if (cp.wet > 0) wet.push(cp); else if (cp.life > 0.8) dry.push(cp); else fade.push(cp); }
      else if (cp.kind === 'dry') ptrail.push(cp); else if (cp.kind === 'wall') wall.push(cp);
    }
    const sg = (list, w, col, a) => {
      if (!list.length) return; c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      for (const cp of list) { c.moveTo(cp.ax, cp.ay); c.lineTo(cp.bx, cp.by); } c.stroke();
    };
    sg(wall, 12, PAL.ink, 0.28);
    sg(ptrail, 12, '#2b2440', 0.4);
    sg(dry, 22, '#4a4440', 1);
    for (const cp of fade) sg([cp], 22 * Math.max(0, cp.life / 0.8), '#4a4440', 1);
    sg(wet, 34, PAL.red, 0.3 + 0.15 * Math.sin(G.t * 20));
    sg(wet, 22, PAL.ink, 1);
    c.globalAlpha = 1;
  }
  // izler
  for (const t of G.trails) brushStroke(c, t.pts, { w: 9, color: t.color, alpha: 1 - t.t / t.max, seed: t.seed, dry: 4 });
  for (const cr of G.corpses) cr.draw(c);
  for (const e of G.enemies) e.draw(c);
  for (const b of G.bullets) b.draw(c);
  if (G.decoy) { c.globalAlpha = 0.5 + 0.2 * Math.sin(G.t * 12); c.fillStyle = '#3b3550'; c.beginPath(); c.arc(G.decoy.x, G.decoy.y, 11, 0, TAU); c.fill(); c.globalAlpha = 1; }
  for (const e of G.echoes) e.draw(c);
  // kesik çizgileri
  for (const f of G.slashFx) {
    const k = f.t / 0.3, L = f.r * 3.5;
    c.strokeStyle = k < 0.3 ? '#fff' : PAL.red; c.globalAlpha = 1 - k; c.lineWidth = 4 * (1 - k) + 1;
    c.beginPath(); c.moveTo(f.x - Math.cos(f.ang) * L, f.y - Math.sin(f.ang) * L); c.lineTo(f.x + Math.cos(f.ang) * L, f.y + Math.sin(f.ang) * L); c.stroke();
  }
  c.globalAlpha = 1;
  Particles.draw(c);
  // zaman yavaşlama örtüsü
  const slow = clamp(1 - G.timeScale, 0, 1);
  if (slow > 0.02) {
    c.fillStyle = PAL.paper; c.globalAlpha = slow * 0.38; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    if (p.state === 'draw') {
      // mürekkep kenar yıkaması
      const g = c.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, PAL.wash + (0.35 * slow) + ')');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // düşmanları yine okunur kıl: tehlike işaretlerini tekrar çiz
      for (const e of G.enemies) if (e.spawnT <= 0) { c.globalAlpha = 0.6; e.drawTele(c); c.globalAlpha = 1; }
      for (const b of G.bullets) if (b.enemy) b.draw(c);
    }
  }
  p.drawPath(c);
  if (G.state !== 'dying' || G.sceneT < 0.1) p.draw(c);
  else { // ölüm: mürekkep dağılır
    const k = Math.min(1, G.sceneT / 1.5);
    inkBlob(c, p.x, p.y, 12 + k * 30, 77, PAL.red, 0.6 * (1 - k * 0.5));
  }
  Ambient.draw(c);
  Floaters.draw(c);
  c.restore();
  if (G.flash > 0) { c.fillStyle = '#fff8ec'; c.globalAlpha = Math.min(0.7, G.flash); c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  if (G.redFlash > 0) {
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(170,20,10,${G.redFlash * 0.7})`);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
}

// ============================================================
//  Döngü
// ============================================================
let lastT = performance.now(), fpsAcc = 0, fpsN = 0;
function frame(now) {
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.1) dt = 0.1;
  fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { Game.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  // 1/60'tan uzun kareleri böl
  const n = Math.max(1, Math.ceil(dt / (1 / 60) - 0.01));
  const sdt = dt / n;
  for (let i = 0; i < n; i++) { Game.update(sdt); Input.endStep(); }
  render();
  requestAnimationFrame(frame);
}

Input.init(canvas);
resize();
Game.init();
requestAnimationFrame(frame);
