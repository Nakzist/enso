'use strict';
// ============================================================
//  Odalar: yerleşim, dalgalar, öğretici yazılar
// ============================================================
const ROOMS_PER_CHAPTER = 4; // + tapınak + boss

const CHAPTERS = [
  { title: 'I · BAHAR', jp: '春', haiku: ['Kiraz dalında', 'bir damla mürekkep titrer —', 'kılıç uyanır.'] },
  { title: 'II · GÜZ', jp: '秋', haiku: ['Kızıl yapraklar', 'düşerken kimse saymaz —', 'ne de gölgeleri.'] },
  { title: 'III · KIŞ', jp: '冬', haiku: ['Bembeyaz kağıt', 'son fırça darbesini', 'sessizce bekler.'] },
];

const TUTORIAL = {
  '0-0': ['SOL TIK BASILI TUT: zaman donar, kesik yolunu çiz', 'BIRAK: yol boyunca atıl ve kes'],
  '0-1': ['Kalkanlılar önden kesilmez.', 'Yolunu kıvır — arkalarından vur.'],
  '0-2': ['Yolunu bir ÇEMBERLE kapat:', 'içinde kalan her şey silinir — ENSŌ'],
  '0-3': ['Oni ölünce patlar — zincirleme patlamalar seni de yakar.', 'SPACE: kaçın · SAĞ TIK: çizimi iptal et'],
  '1-0': ['Keşişlerin mermilerini kesebilirsin.', ''],
  '1-1': ['İkizler bağlıdır: biri ölürse diğeri onu diriltir.', 'İkisini aynı nefeste kes.'],
  '1-2': ['Hayaletler sadece görünürken kesilir.', ''],
  '2-0': ['Seçkin roninler saldırı anında savunmasızdır (隙).', ''],
};

function buildRoom(chapter, idx, kind) {
  const room = { rocks: [], rects: [], caps: [], puddles: [], waves: [], kind, seed: randi(1, 1e6) };
  const playerSpawn = { x: 150, y: H / 2 };
  const keepClear = (x, y, r) => dist(x, y, playerSpawn.x, playerSpawn.y) > r + 130;
  if (kind === 'combat') {
    const nRocks = randi(2, 5);
    for (let i = 0; i < nRocks * 6 && room.rocks.length < nRocks; i++) {
      const r = rand(24, 52), x = rand(260, W - 140), y = rand(120, H - 120);
      if (!keepClear(x, y, r)) continue;
      if (room.rocks.some(o => dist(x, y, o.x, o.y) < r + o.r + 90)) continue;
      room.rocks.push({ x, y, r, seed: randi(1, 9999) });
    }
    const nWalls = randi(0, 2);
    for (let i = 0; i < nWalls * 8 && room.rects.length < nWalls; i++) {
      const vert = chance(0.5); const w = vert ? 22 : rand(120, 220), h = vert ? rand(110, 200) : 22;
      const x = rand(320, W - 200 - w), y = rand(110, H - 110 - h);
      const cx = x + w / 2, cy = y + h / 2;
      if (!keepClear(cx, cy, Math.max(w, h) / 2)) continue;
      if (room.rocks.some(o => dist(cx, cy, o.x, o.y) < o.r + Math.max(w, h) / 2 + 70)) continue;
      if (room.rects.some(o => Math.abs(cx - (o.x + o.w / 2)) < 200 && Math.abs(cy - (o.y + o.h / 2)) < 160)) continue;
      room.rects.push({ x, y, w, h, seed: randi(1, 9999) });
    }
    room.waves = makeWaves(chapter, idx);
  } else if (kind === 'boss') {
    if (chapter === 0) { room.rocks.push({ x: 640, y: 160, r: 30, seed: 3 }, { x: 640, y: 560, r: 30, seed: 4 }); }
    if (chapter === 2) { /* boş kağıt */ }
  }
  return room;
}

function allowedTypes(chapter, idx) {
  const out = [];
  for (const k in ENEMY_TYPES) {
    const f = ENEMY_TYPES[k].from;
    if (chapter > f[0] || (chapter === f[0] && idx >= f[1])) out.push(k);
  }
  return out;
}

function makeWaves(chapter, idx) {
  const budget = 5 + chapter * 6 + idx * 2 + (Game.run ? Game.run.loop * 6 : 0);
  const types = allowedTypes(chapter, idx);
  // yeni tanıtılan tür odada garanti olsun
  const fresh = types.filter(k => ENEMY_TYPES[k].from[0] === chapter && ENEMY_TYPES[k].from[1] === idx);
  const list = [];
  let b = budget;
  for (const k of fresh) { list.push(k); b -= ENEMY_TYPES[k].cost; if (k === 'twin') { list.push(k); } }
  let guard = 0;
  while (b > 0 && guard++ < 100) {
    const k = pick(types);
    // ağırlık: grunt'lar daha sık
    if (k !== 'grunt' && chance(0.35)) continue;
    const c = ENEMY_TYPES[k].cost; if (c > b + 1) continue;
    list.push(k); if (k === 'twin') list.push('twin');
    b -= c;
  }
  shuffle(list);
  // ikizleri bitişik tut
  const twins = list.filter(k => k === 'twin'), rest = list.filter(k => k !== 'twin');
  const nW = list.length <= 5 ? 2 : 3;
  const waves = [];
  for (let i = 0; i < nW; i++) waves.push([]);
  rest.forEach((k, i) => waves[Math.min(nW - 1, Math.floor(i / rest.length * nW))].push(k));
  for (let i = 0; i < twins.length; i += 2) waves[Math.min(nW - 1, 1 + (i / 2) % (nW - 1))].push('twin', 'twin');
  return waves.filter(w => w.length);
}
