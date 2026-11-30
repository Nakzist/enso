'use strict';
// ============================================================
//  Her dövüş bir resme dönüşür.
//  Oda bittiğinde, attığın tüm kesikler sumi-e tablosu olarak yeniden çizilir.
// ============================================================
const GRADES = [
  { k: '極', name: 'Kusursuz', min: 5 },
  { k: '優', name: 'Üstün', min: 4 },
  { k: '良', name: 'İyi', min: 3 },
  { k: '可', name: 'Yeterli', min: 0 },
];

const NUM_WORDS = ['Sıfır', 'Tek', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz', 'Dokuz', 'On', 'On Bir', 'On İki'];

function gradeRoom(rs) {
  let pts = 0;
  if (rs.hits === 0) pts += 2;
  if (rs.ensos > 0) pts += 1;
  if (rs.maxCombo >= 3) pts += 1;
  if (rs.time < rs.par) pts += 1;
  if (rs.strokes.length <= Math.max(3, rs.kills / 2)) pts += 1;
  for (const g of GRADES) if (pts >= g.min) return g;
  return GRADES[3];
}

function titleFor(rs, chapter) {
  const season = ['Bahar', 'Güz', 'Kış'][chapter];
  const opts = [];
  if (rs.maxCombo >= 3) opts.push(`Tek Nefeste ${NUM_WORDS[Math.min(12, rs.maxCombo)]} Gölge`);
  if (rs.ensos >= 2) opts.push('Kapanan Çemberler', 'Kızıl Halkalar');
  else if (rs.ensos === 1) opts.push('Kapanan Çember', `${season} Halkası`);
  if (rs.hits === 0) opts.push('Dokunulmamış Kağıt', 'Lekesiz Yol');
  if (rs.hits >= 2) opts.push('Kanlı Mürekkep', 'Yaralı Fırça');
  if (rs.strokes.length <= 3) opts.push('Az Söz', 'Üç Darbe');
  if (rs.strokes.length >= 12) opts.push('Fırtınada Fırça', 'Bin Çizgi');
  opts.push(`${season} ${pick(['Sessizliği', 'Rüzgârı', 'Yolu', 'Akşamı', 'Düellosu', 'Gölgeleri'])}`);
  return pick(opts);
}

// uzak dağ silüetleri (resmin arka planı)
function drawMountains(ctx, w, h, seed, pal) {
  const R = mulberry32(seed);
  for (let layer = 0; layer < 3; layer++) {
    const base = h * (0.28 + layer * 0.1), amp = h * (0.16 - layer * 0.03);
    ctx.fillStyle = pal.wash + (0.05 + layer * 0.04) + ')';
    ctx.beginPath(); ctx.moveTo(0, h);
    let x = 0; ctx.lineTo(0, base);
    const peaks = 3 + Math.floor(R() * 3);
    const pts = [];
    for (let i = 0; i <= peaks * 2; i++) pts.push({ x: w * i / (peaks * 2), y: base - (i % 2 ? amp * (0.5 + R() * 0.8) : amp * R() * 0.3) });
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      ctx.quadraticCurveTo(a.x + (b.x - a.x) * 0.5, Math.min(a.y, b.y) - amp * 0.1, b.x, b.y);
    }
    ctx.lineTo(w, h); ctx.closePath();
    // alttan sisle kaybolsun
    ctx.save(); ctx.clip();
    const g = ctx.createLinearGradient(0, base - amp, 0, base + h * 0.3);
    g.addColorStop(0, pal.wash + (0.07 + layer * 0.05) + ')'); g.addColorStop(1, pal.wash + '0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function seal(ctx, x, y, s, kanji, rot = -0.06) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = PAL.red; ctx.globalAlpha = 0.92;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.08) : ctx.rect(-s / 2, -s / 2, s, s); ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = PAL.paper;
  ctx.font = `bold ${s * 0.68}px ${FONT_JP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(kanji, 0, s * 0.04);
  ctx.strokeStyle = PAL.paper; ctx.lineWidth = s * 0.04; ctx.strokeRect(-s / 2 + s * 0.08, -s / 2 + s * 0.08, s * 0.84, s * 0.84);
  ctx.restore();
}

// resmi verilen bağlama çiz; prog 0..1 animasyon ilerlemesi
function renderPainting(ctx, data, w, h, prog, paper) {
  const sx = w / W, sy = h / H;
  ctx.save();
  ctx.drawImage(paper, 0, 0, w, h);
  drawMountains(ctx, w, h, data.seed, data.pal);
  ctx.scale(sx, sy);
  const pStroke = clamp(prog / 0.7, 0, 1);
  // kesikler (dallar) önce, çiçekler sonra
  // kesikler
  const S = data.strokes; const total = S.reduce((a, s) => a + s.length, 0) || 1;
  let budget = pStroke * total;
  for (let i = 0; i < S.length; i++) {
    const s = S[i]; if (budget <= 0) break;
    const upto = clamp(budget / s.length, 0, 1); budget -= s.length;
    brushStroke(ctx, s, { w: 11, color: data.pal.ink, alpha: 0.92, seed: 100 + i, dry: 6, upto, taperOut: 90 });
  }
  // ölümler: dallarda açan erik çiçekleri
  const kills = data.kills;
  for (let i = 0; i < kills.length; i++) {
    const k = kills[i]; const appear = clamp((pStroke * (kills.length + 2) - i - 1) * 0.9, 0, 1);
    if (appear <= 0) continue;
    plumBlossom(ctx, k.x, k.y, (7 + k.r * 0.25) * easeOutBack(appear), k.seed, data.pal, appear);
  }
  // ensōlar
  const pEnso = clamp((prog - 0.55) / 0.3, 0, 1);
  for (let i = 0; i < data.ensos.length; i++) {
    const e = data.ensos[i];
    if (pEnso <= 0) break;
    ctx.globalAlpha = 1;
    brushStroke(ctx, e.concat([e[0], e[1] || e[0]]), { w: 14, color: data.pal.red, alpha: 0.85, seed: 300 + i, dry: 6, upto: pEnso });
  }
  // yaralar
  for (const hpos of data.hitsAt) { ctx.globalAlpha = 0.5; inkBlob(ctx, hpos.x, hpos.y, 14, hpos.seed, data.pal.red, 0.5); }
  ctx.globalAlpha = 1;
  ctx.restore();
  // başlık + mühür
  const pSeal = clamp((prog - 0.85) / 0.15, 0, 1);
  if (pSeal > 0) {
    ctx.save();
    ctx.globalAlpha = pSeal;
    ctx.fillStyle = data.pal.ink; ctx.font = `italic ${Math.round(h * 0.045)}px ${FONT_TITLE}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`“${data.title}”`, w * 0.04, h * 0.93);
    ctx.font = `${Math.round(h * 0.03)}px ${FONT_JP}`; ctx.fillStyle = data.pal.wash + '0.6)';
    ctx.fillText(data.sub, w * 0.04, h * 0.865);
    ctx.restore();
    const s = h * 0.13 * (pSeal < 1 ? (1.6 - 0.6 * easeOutCubic(pSeal)) : 1);
    ctx.globalAlpha = pSeal; seal(ctx, w * 0.92, h * 0.86, s, data.grade.k); ctx.globalAlpha = 1;
  }
}

// Animasyonlu çizim, artımlı önbellekle: biten dallar ve çiçekler bir kez kalıcı katmana
// basılır; her karede sadece o an çizilen dal ve açan çiçekler canlı çizilir.
function renderPaintingAnimated(ctx, data, w, h, prog) {
  const vs = view.scale;
  let C = data._anim;
  if (!C || C.w !== w || C.vs !== vs) {
    const cv = makeCanvas(Math.max(1, Math.round(w * vs)), Math.max(1, Math.round(h * vs)));
    const x = cv.getContext('2d');
    x.drawImage(data.paper, 0, 0, cv.width, cv.height);
    x.save(); x.scale(cv.width / w, cv.height / h); drawMountains(x, w, h, data.seed, data.pal); x.restore();
    x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    C = data._anim = { cv, x, w, vs, strokes: 0, kills: 0, ensos: 0 };
  }
  const sx = w / W, sy = h / H;
  const pStroke = clamp(prog / 0.7, 0, 1);
  const S = data.strokes; const total = S.reduce((a, s) => a + s.length, 0) || 1;
  const live = [];
  let budget = pStroke * total;
  for (let i = 0; i < S.length; i++) {
    const s = S[i]; if (budget <= 0) break;
    const upto = clamp(budget / s.length, 0, 1); budget -= s.length;
    if (i < C.strokes) continue;
    if (upto >= 1 && i === C.strokes) { brushStroke(C.x, s, { w: 11, color: data.pal.ink, alpha: 0.92, seed: 100 + i, dry: 6, taperOut: 90 }); C.strokes++; }
    else live.push(() => brushStroke(ctx, s, { w: 11, color: data.pal.ink, alpha: 0.92, seed: 100 + i, dry: 6, upto, taperOut: 90 }));
  }
  const kills = data.kills;
  for (let i = 0; i < kills.length; i++) {
    const k = kills[i]; const appear = clamp((pStroke * (kills.length + 2) - i - 1) * 0.9, 0, 1);
    if (appear <= 0 || i < C.kills) continue;
    if (appear >= 1 && i === C.kills) { plumBlossom(C.x, k.x, k.y, 7 + k.r * 0.25, k.seed, data.pal, 1); C.kills++; }
    else live.push(() => plumBlossom(ctx, k.x, k.y, (7 + k.r * 0.25) * easeOutBack(appear), k.seed, data.pal, appear));
  }
  const pEnso = clamp((prog - 0.55) / 0.3, 0, 1);
  if (pEnso > 0) for (let i = C.ensos; i < data.ensos.length; i++) {
    const e = data.ensos[i], pts = e.concat([e[0], e[1] || e[0]]);
    if (pEnso >= 1 && i === C.ensos) { brushStroke(C.x, pts, { w: 14, color: data.pal.red, alpha: 0.85, seed: 300 + i, dry: 6 }); C.ensos++; }
    else live.push(() => brushStroke(ctx, pts, { w: 14, color: data.pal.red, alpha: 0.85, seed: 300 + i, dry: 6, upto: pEnso }));
  }
  if (prog >= 1 && !C.hits) { C.hits = true; for (const hp of data.hitsAt) inkBlob(C.x, hp.x, hp.y, 14, hp.seed, data.pal.red, 0.5); }
  ctx.drawImage(C.cv, 0, 0, w, h);
  ctx.save(); ctx.scale(sx, sy);
  for (const f of live) f();
  ctx.globalAlpha = 1; ctx.restore();
  const pSeal = clamp((prog - 0.85) / 0.15, 0, 1);
  if (pSeal > 0) {
    ctx.save(); ctx.globalAlpha = pSeal;
    ctx.fillStyle = data.pal.ink; ctx.font = `italic ${Math.round(h * 0.045)}px ${FONT_TITLE}`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(`“${data.title}”`, w * 0.04, h * 0.93);
    ctx.font = `${Math.round(h * 0.03)}px ${FONT_JP}`; ctx.fillStyle = data.pal.wash + '0.6)';
    ctx.fillText(data.sub, w * 0.04, h * 0.865);
    ctx.restore();
    const s = h * 0.13 * (pSeal < 1 ? (1.6 - 0.6 * easeOutCubic(pSeal)) : 1);
    ctx.globalAlpha = pSeal; seal(ctx, w * 0.92, h * 0.86, s, data.grade.k); ctx.globalAlpha = 1;
  }
}

// dağ silüetleri önbelleği (menüler için, ekran çözünürlüğünde)
const MountainCache = {
  map: {},
  get(seed, pal) {
    const vs = view.scale, key = seed + '|' + pal.name + '|' + vs;
    if (!this.map[key]) {
      const c = makeCanvas(Math.max(1, Math.round(W * vs)), Math.max(1, Math.round(H * vs)));
      const x = c.getContext('2d'); x.scale(vs, vs); drawMountains(x, W, H, seed, pal);
      this.map[key] = c;
    }
    return this.map[key];
  },
};

// beş yapraklı erik çiçeği
function plumBlossom(ctx, x, y, r, seed, pal, a = 1) {
  const R = mulberry32(seed);
  const rot = R() * TAU;
  // küçük mürekkep lekesi altta
  inkBlob(ctx, x + 2, y + 3, r * 0.9, seed + 7, pal.ink, 0.12 * a);
  ctx.globalAlpha = 0.88 * a; ctx.fillStyle = pal.red;
  for (let i = 0; i < 5; i++) {
    const an = rot + i / 5 * TAU;
    ctx.beginPath(); ctx.arc(x + Math.cos(an) * r * 0.62, y + Math.sin(an) * r * 0.62, r * (0.5 + R() * 0.12), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = a; ctx.fillStyle = pal.paper;
  ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = pal.ink;
  for (let i = 0; i < 6; i++) { const an = rot + i / 6 * TAU + 0.3; ctx.beginPath(); ctx.arc(x + Math.cos(an) * r * 0.42, y + Math.sin(an) * r * 0.42, Math.max(0.8, r * 0.07), 0, TAU); ctx.fill(); }
  // tomurcuklar
  for (let i = 0; i < 2; i++) { const an = R() * TAU, d = r * (1.6 + R()); ctx.globalAlpha = 0.85 * a; ctx.fillStyle = pal.red; ctx.beginPath(); ctx.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, r * 0.22, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
}

const Painting = {
  build(rs, chapter, roomNo) {
    const grade = gradeRoom(rs);
    return {
      strokes: rs.strokes.filter(s => s.length > 2), ensos: rs.ensos2, kills: rs.killsAt, hitsAt: rs.hitsAt, seed: randi(1, 99999),
      pal: PALETTES[chapter], grade, title: titleFor(rs, chapter),
      sub: `${CHAPTERS[chapter].jp} · ${roomNo} · ${rs.kills} kesik · ${rs.time.toFixed(1)} sn`,
      stats: { kills: rs.kills, time: rs.time, hits: rs.hits, ensos: rs.ensos, maxCombo: rs.maxCombo },
    };
  },
  thumb(data, paper) {
    const c = makeCanvas(384, 216), x = c.getContext('2d');
    const old = PAL; PAL = data.pal;
    renderPainting(x, data, 384, 216, 1, paper);
    PAL = old;
    return c;
  },
  save(data, paper) {
    const c = makeCanvas(1920, 1080), x = c.getContext('2d');
    const old = PAL; PAL = data.pal;
    renderPainting(x, data, 1920, 1080, 1, paper);
    x.fillStyle = data.pal.wash + '0.5)'; x.font = `22px ${FONT_TITLE}`; x.textAlign = 'right';
    x.fillText('ENSŌ — mürekkep ve çelik', 1920 - 40, 50);
    PAL = old;
    const a = document.createElement('a');
    a.download = `enso_${data.title.replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ ]/g, '').replace(/\s+/g, '_')}.png`;
    a.href = c.toDataURL('image/png'); a.click();
  },
};
