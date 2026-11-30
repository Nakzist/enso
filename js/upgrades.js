'use strict';
// ============================================================
//  Mühürler (yükseltmeler)
// ============================================================
function baseStats() {
  return {
    maxInk: 1000, inkRegen: 150, breath: 55, dashSpeed: 2700, slashR: 15, snapR: 38,
    drawSlow: 0.06, killRefund: 70, maxHp: 3, dodgeCost: 110, ensoRefund: 140,
    bossDmg: 1, explodeChance: 0, bulletRefund: 0,
    echo: false, ricochet: false, dryTrail: false, inkWall: false, petals: false,
    paperShield: false, comboHeal: false, decoy: false, afterSlow: false,
  };
}

const RARITY = { 1: { name: 'Sıradan', col: '#5a4a38' }, 2: { name: 'Nadir', col: '#b8261c' }, 3: { name: 'Efsane', col: '#c29a2a' } };

const UPGRADES = [
  { id: 'longbrush', name: 'Uzun Fırça', k: '長', r: 1, max: 3, desc: 'Maksimum mürekkep +25%.', apply: s => { s.maxInk *= 1.25; } },
  { id: 'wetbrush', name: 'Islak Fırça', k: '潤', r: 1, max: 3, desc: 'Mürekkep dolum hızı +35%.', apply: s => { s.inkRegen *= 1.35; } },
  { id: 'breath', name: 'Derin Nefes', k: '息', r: 1, max: 2, desc: 'Çizerken zaman daha da yavaşlar, nefes tüketimi -40%.', apply: s => { s.drawSlow *= 0.5; s.breath *= 0.6; } },
  { id: 'blood', name: 'Kan Mürekkebi', k: '血', r: 1, max: 3, desc: 'Her kesik +50 mürekkep geri verir.', apply: s => { s.killRefund += 50; } },
  { id: 'wide', name: 'Geniş Darbe', k: '幅', r: 1, max: 2, desc: 'Kesik genişliği +50%.', apply: s => { s.slashR *= 1.5; } },
  { id: 'swift', name: 'Hızlı El', k: '速', r: 1, max: 2, desc: 'Atılma hızı +35%, kaçınma bedeli yarıya iner.', apply: s => { s.dashSpeed *= 1.35; s.dodgeCost *= 0.5; } },
  { id: 'life', name: 'Can', k: '命', r: 1, max: 3, desc: '+1 maksimum can ve 1 can yenilenir.', apply: (s, p) => { s.maxHp += 1; if (p) p.hp = Math.min(p.hp + 1, s.maxHp); } },
  { id: 'ensomaster', name: 'Ensō Ustası', k: '円', r: 1, max: 1, desc: 'Çember kapatmak çok daha kolay. Her Ensō +100 ek mürekkep.', apply: s => { s.snapR *= 2.2; s.ensoRefund += 100; } },
  { id: 'hunter', name: 'Mürekkep Avcısı', k: '吸', r: 1, max: 2, desc: 'Kestiğin her mermi +18 mürekkep verir.', apply: s => { s.bulletRefund += 18; } },
  { id: 'wall', name: 'Mürekkep Duvarı', k: '壁', r: 1, max: 1, desc: 'Kesik yolun 1.6 sn boyunca mermileri durduran bir duvar olarak kalır.', apply: s => { s.inkWall = true; } },
  { id: 'still', name: 'Sessiz Kesik', k: '静', r: 1, max: 1, desc: 'Her kesikten sonra zaman 1 sn boyunca yavaş akar.', apply: s => { s.afterSlow = true; } },
  { id: 'echo', name: 'Yankı', k: '響', r: 2, max: 1, desc: 'Her kesikten 0.4 sn sonra gölgen aynı yolu bir kez daha keser.', apply: s => { s.echo = true; } },
  { id: 'ricochet', name: 'Geri Dönüş', k: '返', r: 2, max: 1, desc: 'Kestiğin oklar ve mermiler sahiplerine geri uçar.', apply: s => { s.ricochet = true; } },
  { id: 'dry', name: 'Kuru Fırça', k: '渇', r: 2, max: 1, desc: 'Kesik yolun 2 sn boyunca ölümcül bir iz bırakır.', apply: s => { s.dryTrail = true; } },
  { id: 'petals', name: 'Yaprak Fırtınası', k: '花', r: 2, max: 1, desc: 'Her Ensō çevreye 12 yaprak bıçağı saçar.', apply: s => { s.petals = true; } },
  { id: 'burst', name: 'Kara Patlama', k: '爆', r: 2, max: 2, desc: 'Kestiğin düşmanlar %35 ihtimalle mürekkep patlaması yaratır.', apply: s => { s.explodeChance += 0.35; } },
  { id: 'paper', name: 'Kağıt Kalkan', k: '紙', r: 2, max: 1, desc: 'Her odada aldığın ilk darbe yok sayılır.', apply: s => { s.paperShield = true; } },
  { id: 'chain', name: 'Zincir', k: '連', r: 2, max: 1, desc: 'Tek kesikte 4+ düşman: 1 can yenilenir (oda başına bir kez).', apply: s => { s.comboHeal = true; } },
  { id: 'master', name: 'Usta Kesik', k: '斬', r: 2, max: 1, desc: 'Bosslara ve seçkinlere verdiğin hasar +1.', apply: s => { s.bossDmg += 1; } },
  { id: 'shadow', name: 'Gölge Adımı', k: '影', r: 2, max: 1, desc: 'Kaçınma (Space) yerinde bir gölge yem bırakır; düşmanlar ona saldırır.', apply: s => { s.decoy = true; } },
  { id: 'vermilion', name: 'Kızıl Mühür', k: '朱', r: 3, max: 1, desc: 'Mürekkep ve dolum 2 katı. Ama maksimum canın 1 olur.', apply: (s, p) => { s.maxInk *= 2; s.inkRegen *= 2; s.maxHp = 1; if (p) p.hp = 1; } },
  { id: 'void', name: 'Boşluk', k: '空', r: 3, max: 1, desc: 'Ensō içindeki bosslar 2 kat hasar alır, Ensō mermileri sahiplerine döndürür.', apply: s => { s.voidEnso = true; } },
];

function rollUpgrades(owned, n, minRarity = 1) {
  const pool = UPGRADES.filter(u => (owned[u.id] || 0) < u.max && u.r >= minRarity && !(u.id === 'life' && owned.vermilion));
  const out = [];
  for (let k = 0; k < n && pool.length; k++) {
    const weights = pool.map(u => u.r === 1 ? 70 : u.r === 2 ? 26 : 6);
    let tot = weights.reduce((a, b) => a + b, 0), r = Math.random() * tot, i = 0;
    for (; i < pool.length; i++) { r -= weights[i]; if (r <= 0) break; }
    i = Math.min(i, pool.length - 1);
    out.push(pool[i]); pool.splice(i, 1);
  }
  return out;
}
