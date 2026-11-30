'use strict';
// ============================================================
//  Arayüz ekranları
// ============================================================
const UI = {
  cardRect(i, n) {
    const w = 290, h = 390, gap = 44, tot = n * w + (n - 1) * gap;
    return { x: (W - tot) / 2 + i * (w + gap), y: 200, w, h };
  },
  choiceAt(mx, my, n) {
    for (let i = 0; i < n; i++) { const r = this.cardRect(i, n); if (mx > r.x && mx < r.x + r.w && my > r.y && my < r.y + r.h) return i; }
    return -1;
  },
  text(c, s, x, y, size, o = {}) {
    c.font = `${o.italic ? 'italic ' : ''}${o.bold ? 'bold ' : ''}${size}px ${o.jp ? FONT_JP : FONT_TITLE}`;
    c.textAlign = o.align || 'center'; c.textBaseline = o.base || 'middle';
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (o.outline) { c.lineWidth = o.outline; c.strokeStyle = o.ocol || PAL.paper; c.strokeText(s, x, y); }
    c.fillStyle = o.color || PAL.ink; c.fillText(s, x, y);
    c.globalAlpha = 1;
  },
  wrap(c, s, x, y, maxW, lh, size, o = {}) {
    c.font = `${o.italic ? 'italic ' : ''}${size}px ${FONT_TITLE}`;
    const words = s.split(' '); let line = '', yy = y;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > maxW && line) { this.text(c, line, x, yy, size, o); line = w; yy += lh; }
      else line = t;
    }
    if (line) this.text(c, line, x, yy, size, o);
  },
  paperBg(c, idx) { c.drawImage(Game.paperDisp(idx == null ? Game.chapter : idx), 0, 0, W, H); },

  // ---------------- başlık ----------------
  drawTitle(c) {
    const G = Game, t = G.sceneT;
    this.paperBg(c, 0);
    if (G.titleImg && G.titleImg.complete && G.titleImg.naturalWidth) {
      c.globalAlpha = 0.18; c.drawImage(G.titleImg, 0, 0, W, H); c.globalAlpha = 1;
    }
    c.drawImage(MountainCache.get(4242, PALETTES[0]), 0, 0, W, H);
    Ambient.draw(c);
    // ensō çiziliyor
    const k = clamp((t - 0.2) / 1.6, 0, 1);
    ensoStroke(c, W / 2, H * 0.42, 190, 30, PAL.ink, 1234, easeInOut(k), 0.92, -2.0);
    // başlık
    const a = clamp((t - 1.2) / 0.8, 0, 1);
    this.text(c, 'ENSŌ', W / 2, H * 0.42, 112, { alpha: a, color: PAL.ink, outline: 10 });
    this.text(c, 'mürekkep  ve  çelik', W / 2, H * 0.42 + 78, 24, { alpha: a, italic: true, color: PAL.red });
    // mühür
    if (t > 1.8) { const s = 56 * (t < 2.1 ? 1.5 - (t - 1.8) / 0.3 * 0.5 : 1); seal(c, W / 2 + 210, H * 0.42 + 130, s, '円'); if (!G._titleStamp) { G._titleStamp = true; SFX.stamp(); } }
    const b = clamp((t - 2.2) / 0.6, 0, 1);
    this.text(c, 'Başlamak için tıkla', W / 2, H * 0.80, 26, { alpha: b * (0.6 + 0.4 * Math.sin(t * 3)), color: PAL.ink });
    // kontroller
    const ctrl = Input.padActive ? ['Sol çubuk  hareket', 'Sağ çubuk  imleç', 'RT basılı  zamanı dondur, yolu çiz', 'RT bırak  kes', 'A  kaçın', 'LT  iptal', 'START  duraklat'] : ['WASD  hareket', 'SOL TIK basılı  zamanı dondur, yolu çiz', 'BIRAK  kes', 'ÇEMBER  ensō', 'SPACE  kaçın', 'SAĞ TIK  iptal', 'ESC  duraklat', 'M  ses'];
    c.font = `15px ${FONT_TITLE}`;
    const line = ctrl.join('     ·     ');
    this.text(c, line, W / 2, H - 44, 15, { alpha: b * 0.7 });
    const m = G.meta;
    if (m.runs > 0) this.text(c, `${m.runs} sayfa · ${m.wins} zafer · ${m.kills} gölge kesildi`, W / 2, H - 76, 15, { alpha: b * 0.55, italic: true });
  },

  // ---------------- bölüm kartı ----------------
  drawChapter(c) {
    const G = Game, t = G.sceneT, ch = CHAPTERS[G.chapter];
    this.paperBg(c);
    c.drawImage(MountainCache.get(99 + G.chapter, PAL), 0, 0, W, H);
    Ambient.draw(c);
    this.text(c, ch.jp, W / 2, H * 0.4, 260, { jp: true, alpha: clamp(t / 1.2, 0, 1) * 0.12 });
    this.text(c, ch.title, W / 2, H * 0.3, 54, { alpha: clamp(t / 0.6, 0, 1), color: PAL.ink });
    ch.haiku.forEach((l, i) => this.text(c, l, W / 2, H * 0.48 + i * 40, 28, { italic: true, alpha: clamp((t - 0.6 - i * 0.6) / 0.6, 0, 1) }));
    if (t > 2.4) this.text(c, 'devam etmek için tıkla', W / 2, H * 0.82, 18, { alpha: 0.5 + 0.3 * Math.sin(t * 3) });
    if (t < 0.6) { c.fillStyle = '#000'; c.globalAlpha = 1 - t / 0.6; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  },

  // ---------------- HUD ----------------
  drawHUD(c) {
    const G = Game, p = G.player, st = G.stats;
    // canlar
    for (let i = 0; i < st.maxHp; i++) {
      const x = 62 + i * 30, y = 62;
      if (i < p.hp) inkBlob(c, x, y, 10, 50 + i, PAL.red, 0.95);
      else { c.strokeStyle = PAL.red; c.globalAlpha = 0.5; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 8, 0, TAU); c.stroke(); c.globalAlpha = 1; }
    }
    // mürekkep
    const iw = 260, ix = 52, iy = 86, f = clamp(p.ink / st.maxInk, 0, 1);
    c.globalAlpha = 0.15; c.fillStyle = PAL.ink; c.fillRect(ix, iy, iw, 10); c.globalAlpha = 1;
    const flash = p.inkFlash > 0 && Math.floor(G.t * 20) % 2 === 0;
    brushStroke(c, [{ x: ix, y: iy + 5 }, { x: ix + iw * f * 0.5, y: iy + 4 }, { x: ix + iw * f, y: iy + 5 }], { w: 13, color: flash ? PAL.red : PAL.ink, alpha: 0.9, seed: 9, taperIn: 6, taperOut: 10 });
    // çizerken harcanacak mürekkep işareti
    if (p.state === 'draw') { c.fillStyle = PAL.red; c.fillRect(ix + iw * f - 1, iy - 3, 2, 16); }
    this.text(c, '墨', ix - 16, iy + 5, 18, { jp: true });
    // oda göstergesi
    const ch = CHAPTERS[G.chapter];
    const roomTxt = G.room.kind === 'boss' ? `${ch.jp} · ${G.boss ? G.boss.name : ''}` : `${ch.jp} · ${G.roomIdx + 1} / ${ROOMS_PER_CHAPTER}`;
    this.text(c, roomTxt, W / 2, 58, 22, { jp: false, outline: 4 });
    // dalga
    if (G.room.kind === 'combat') {
      const tw = G.room.waves.length;
      for (let i = 0; i < tw; i++) { c.fillStyle = i < G.waveIdx ? PAL.ink : 'rgba(0,0,0,0.18)'; c.beginPath(); c.arc(W / 2 - (tw - 1) * 9 + i * 18, 82, 4, 0, TAU); c.fill(); }
    }
    // mühürler
    const seals = G.run.seals;
    for (let i = 0; i < seals.length; i++) {
      const x = W - 62 - (i % 12) * 30, y = 62 + Math.floor(i / 12) * 30;
      seal(c, x, y, 24, seals[i].k, (i % 3 - 1) * 0.05);
    }
    // boss çubuğu
    const b = G.boss;
    if (b && !b.dead) {
      const bw = 620, bx = (W - bw) / 2, by = H - 62;
      const k = b.spawnT > 0 ? 1 - b.spawnT / b.spawnMax : 1;
      c.globalAlpha = 0.18; c.fillStyle = PAL.ink; c.fillRect(bx, by, bw, 12); c.globalAlpha = 1;
      brushStroke(c, [{ x: bx, y: by + 6 }, { x: bx + bw * (b.hp / b.maxHp) * k, y: by + 6 }], { w: 15, color: PAL.red, alpha: 0.9, seed: 21, taperIn: 4, taperOut: 8 });
      this.text(c, `${b.kanji}  ${b.name}`, W / 2, by - 18, 22, { outline: 4 });
    }
    // boss tanıtım şeridi
    if (b && G.bossBanner > 0) {
      const k = G.bossBanner > 2.7 ? (3.2 - G.bossBanner) / 0.5 : G.bossBanner < 0.6 ? G.bossBanner / 0.6 : 1;
      c.globalAlpha = 0.85 * k; c.fillStyle = PAL.ink; c.fillRect(0, H / 2 - 70, W, 140); c.globalAlpha = 1;
      this.text(c, b.kanji, W / 2 - 260, H / 2, 80, { jp: true, color: PAL.red, alpha: k });
      this.text(c, b.name, W / 2 + 40, H / 2 - 12, 48, { color: PAL.paper, alpha: k });
      const sub = ['senin tekniğini bilen düellocu', 'sadece çember onu yaralar', 'bu dünyayı çizen el'][G.chapter];
      this.text(c, sub, W / 2 + 40, H / 2 + 32, 20, { color: PAL.paper, alpha: k * 0.7, italic: true });
    }
    // çizim ipucu
    if (p.state === 'draw') {
      const breath = p.ink / st.maxInk;
      this.text(c, '息', p.x, p.y - 34, 16, { jp: true, color: PAL.red, alpha: 0.6 + 0.4 * Math.sin(G.t * 12) * (breath < 0.2 ? 1 : 0) });
    }
    if (G.state === 'clear') {
      const k = clamp(G.sceneT / 0.4, 0, 1);
      this.text(c, '清', W / 2, H / 2 - 20, 150 * (1.4 - 0.4 * easeOutCubic(k)), { jp: true, color: PAL.red, alpha: k * 0.85, outline: 8 });
    }
    if (G.state === 'dying') {
      const k = clamp(G.sceneT / 1.5, 0, 1);
      c.fillStyle = PAL.wash + (k * 0.5) + ')'; c.fillRect(0, 0, W, H);
      this.text(c, '死', W / 2, H / 2, 200, { jp: true, color: PAL.red, alpha: k * 0.8 });
    }
  },
  drawPause(c) {
    c.fillStyle = 'rgba(12,10,8,0.6)'; c.fillRect(0, 0, W, H);
    this.text(c, '止', W / 2, H / 2 - 60, 120, { jp: true, color: PAL.red });
    this.text(c, 'Duraklatıldı', W / 2, H / 2 + 40, 34, { color: PAL.paper });
    this.text(c, 'ESC / tıkla: devam     ·     Q: bu sayfayı bırak     ·     M: ses', W / 2, H / 2 + 90, 18, { color: PAL.paper, alpha: 0.7 });
    // mühürler açıklaması
    const seals = Game.run.seals; const seen = {};
    let y = H / 2 + 140;
    for (const s of seals) { if (seen[s.id]) continue; seen[s.id] = 1; this.text(c, `${s.k}  ${s.name} — ${s.desc}`, W / 2, y, 15, { color: PAL.paper, alpha: 0.75 }); y += 22; if (y > H - 20) break; }
  },

  // ---------------- resim ----------------
  drawPainting(c) {
    const G = Game, P = G.painting, t = G.sceneT;
    c.fillStyle = 'rgba(14,11,9,0.94)'; c.globalAlpha = clamp(t / 0.4, 0, 1); c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    const pw = 880, ph = 495, px = (W - pw) / 2, py = 70 + (1 - easeOutCubic(clamp(t / 0.5, 0, 1))) * 40;
    // parşömen rulosu
    c.fillStyle = '#2a1d12'; c.fillRect(px - 26, py - 16, pw + 52, 12); c.fillRect(px - 26, py + ph + 4, pw + 52, 12);
    c.fillStyle = '#7a5a34'; c.fillRect(px - 20, py - 6, pw + 40, ph + 12);
    c.save(); c.translate(px, py);
    renderPaintingAnimated(c, P, pw, ph, clamp(t / 3.0, 0, 1));
    c.restore();
    const a = clamp((t - 3.0) / 0.5, 0, 1);
    this.text(c, `${P.grade.k}  ${P.grade.name}`, W / 2, py + ph + 52, 30, { color: PAL.paper, alpha: a });
    const s = P.stats;
    this.text(c, `${s.kills} gölge  ·  ${s.ensos} ensō  ·  en uzun nefes ${s.maxCombo}  ·  ${s.hits} yara  ·  ${s.time.toFixed(1)} sn`, W / 2, py + ph + 90, 18, { color: PAL.paper, alpha: a * 0.75 });
    if (G.savedT != null && G.t - G.savedT < 2) this.text(c, 'Resim indirildi ✓  (İndirilenler klasörü)', W / 2, H - 28, 18, { color: '#e07a6e' });
    else this.text(c, 'P: resmi PNG olarak indir     ·     tıkla / Space: devam', W / 2, H - 28, 16, { color: PAL.paper, alpha: a * (0.5 + 0.2 * Math.sin(t * 3)) });
  },

  // ---------------- seçimler ----------------
  drawChoices(c) {
    const G = Game, t = G.sceneT, n = G.choices.length;
    this.paperBg(c);
    c.drawImage(MountainCache.get(7 + G.roomIdx, PAL), 0, 0, W, H);
    Ambient.draw(c);
    if (G.state === 'shrine') {
      // torii silüeti
      c.globalAlpha = 0.12; c.fillStyle = PAL.red;
      c.fillRect(W / 2 - 300, 120, 600, 26); c.fillRect(W / 2 - 260, 160, 520, 16); c.fillRect(W / 2 - 220, 120, 30, 600); c.fillRect(W / 2 + 190, 120, 30, 600);
      c.globalAlpha = 1;
    }
    this.text(c, G.choiceHeader, W / 2, 120, 40, { outline: 6 });
    const sub = G.state === 'shrine' ? 'Canın: ' + G.player.hp + ' / ' + G.stats.maxHp : 'Mühürler kalıcıdır. 1 · 2 · 3 ile de seçebilirsin.';
    this.text(c, sub, W / 2, 160, 18, { italic: true, alpha: 0.65 });
    for (let i = 0; i < n; i++) {
      const r = this.cardRect(i, n), ch = G.choices[i];
      const k = clamp((t - i * 0.08) / 0.35, 0, 1);
      const hov = G.hover === i;
      const lift = hov ? -10 : 0;
      const y = r.y + (1 - easeOutCubic(k)) * 60 + lift;
      c.globalAlpha = k;
      const u = ch.kind === 'up' ? ch.u : ch;
      const rar = RARITY[u.r];
      // kart
      c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(r.x + 6, y + 8, r.w, r.h);
      c.fillStyle = '#f4ecda'; c.fillRect(r.x, y, r.w, r.h);
      c.strokeStyle = rar.col; c.lineWidth = hov ? 4 : 2; c.strokeRect(r.x + 8, y + 8, r.w - 16, r.h - 16);
      // büyük kanji
      this.text(c, u.k, r.x + r.w / 2, y + 120, 110, { jp: true, color: PAL.ink, alpha: k * 0.9 });
      seal(c, r.x + r.w - 40, y + 44, 40, u.k, 0.08);
      this.text(c, u.name, r.x + r.w / 2, y + 220, 28, { bold: true, alpha: k });
      this.text(c, rar.name, r.x + r.w / 2, y + 250, 15, { color: rar.col, italic: true, alpha: k });
      this.wrap(c, u.desc, r.x + r.w / 2, y + 290, r.w - 50, 24, 18, { alpha: k * 0.85 });
      if (ch.kind === 'up') { const own = G.run.owned[u.id] || 0; if (own) this.text(c, `sende: ${own}/${u.max}`, r.x + r.w / 2, y + r.h - 26, 14, { alpha: k * 0.5 }); }
      this.text(c, String(i + 1), r.x + 26, y + 30, 18, { alpha: k * 0.4 });
      c.globalAlpha = 1;
    }
  },

  // ---------------- son ----------------
  drawEnding(c) {
    const G = Game, t = G.sceneT;
    this.paperBg(c, 2);
    Ambient.draw(c);
    const k0 = clamp(t / 2, 0, 1);
    // düşen fırça
    c.save(); c.translate(W / 2 + 200, -100 + easeOutCubic(k0) * 450); c.rotate(0.4 + k0 * 1.1);
    c.fillStyle = '#6b4a2a'; c.fillRect(-10, -300, 20, 300);
    c.fillStyle = PAL.ink; c.beginPath(); c.moveTo(-12, 0); c.quadraticCurveTo(0, 50, 0, 60); c.quadraticCurveTo(0, 50, 12, 0); c.fill();
    c.restore();
    G.endingLines.forEach((l, i) => {
      const a = clamp((t - 2 - i * 3) / 1.2, 0, 1);
      this.text(c, l, W / 2, H * 0.3 + i * 64, i === 3 ? 38 : 30, { italic: i !== 3, alpha: a, color: i === 3 ? PAL.red : PAL.ink });
    });
    if (t > 14) this.text(c, 'tıkla', W / 2, H - 50, 18, { alpha: 0.5 });
  },
  drawGameOver(c) {
    const G = Game, t = G.sceneT, win = G.state === 'victory';
    this.paperBg(c, win ? 2 : G.chapter);
    Ambient.draw(c);
    this.text(c, win ? '完' : '終', W / 2 - 330, 110, 110, { jp: true, color: PAL.red, alpha: clamp(t / 0.5, 0, 1) });
    this.text(c, win ? 'Fırça artık sende.' : 'Mürekkep kurudu.', W / 2 + 30, 90, 48, { alpha: clamp(t / 0.5, 0, 1) });
    const r = G.run;
    const where = win ? 'Üç mevsim de tamamlandı.' : `${CHAPTERS[G.chapter].title} · ${G.roomIdx === ROOMS_PER_CHAPTER + 1 ? 'Boss' : 'oda ' + (G.roomIdx + 1)}`;
    this.text(c, `${where}   ·   ${r.kills} gölge   ·   ${r.seals.length} mühür`, W / 2 + 30, 140, 19, { italic: true, alpha: 0.7 });
    // galeri
    this.text(c, 'Bu sayfanın resimleri', W / 2, 196, 20, { alpha: 0.6 });
    const g = r.gallery, cols = 5, tw = 216, th = 121.5, gap = 18;
    const totW = cols * tw + (cols - 1) * gap, x0 = (W - totW) / 2;
    for (let i = 0; i < g.length && i < 15; i++) {
      const k = clamp((t - 0.4 - i * 0.08) / 0.3, 0, 1);
      const x = x0 + (i % cols) * (tw + gap), y = 220 + Math.floor(i / cols) * (th + gap);
      c.globalAlpha = k; c.fillStyle = '#2a1d12'; c.fillRect(x - 4, y - 4, tw + 8, th + 8);
      c.drawImage(g[i].thumb, x, y, tw, th); c.globalAlpha = 1;
    }
    if (!g.length) this.text(c, '— boş —', W / 2, 300, 22, { italic: true, alpha: 0.4 });
    if (G.savedT != null && G.t - G.savedT < 2) this.text(c, 'Resim indirildi ✓  (İndirilenler klasörü)', W / 2, H - 36, 18, { color: PAL.red });
    else if (t > 1.2) this.text(c, 'tıkla / R: yeni sayfa     ·     P: son resmi indir     ·     ESC: başlık', W / 2, H - 36, 18, { alpha: 0.55 + 0.2 * Math.sin(t * 3) });
  },

  drawCursor(c) {
    const G = Game, x = Input.mx, y = Input.my;
    const drawing = G.player && G.player.state === 'draw';
    c.strokeStyle = drawing ? PAL.red : PAL.ink; c.lineWidth = 2;
    c.globalAlpha = 0.9;
    c.beginPath(); c.arc(x, y, drawing ? 5 : 8, 0, TAU); c.stroke();
    if (!drawing) { c.beginPath(); c.moveTo(x - 13, y); c.lineTo(x - 5, y); c.moveTo(x + 5, y); c.lineTo(x + 13, y); c.moveTo(x, y - 13); c.lineTo(x, y - 5); c.moveTo(x, y + 5); c.lineTo(x, y + 13); c.stroke(); }
    c.strokeStyle = PAL.paper; c.lineWidth = 1; c.globalAlpha = 0.5;
    c.beginPath(); c.arc(x, y, drawing ? 7 : 10, 0, TAU); c.stroke();
    c.globalAlpha = 1;
  },
};
