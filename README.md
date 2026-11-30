# ENSŌ — mürekkep ve çelik

> *Zamanı dondur. Yolunu fırçayla çiz. Bırak — ve çizdiğin her şey kesilsin.*
> *Oda bittiğinde dövüşün bir sumi-e tablosuna dönüşür.*

![ENSŌ](docs/cover.png)

**▶ Tarayıcıda oyna: [nakzist.itch.io/enso](https://nakzist.itch.io/enso)**

![Oynanış](docs/gameplay.jpg)

Sumi-e mürekkep resmi estetiğinde, tek vuruşta ölünen bir samuray roguelite'ı. Saf JavaScript ve Canvas ile yazıldı:
derleme yok, bağımlılık yok, tek bir resim ya da ses dosyası yok. Her şey kodla çiziliyor ve sentezleniyor.

*English: ENSŌ is a sumi-e ink samurai roguelite. Hold the mouse to freeze time and draw your attack path, release to dash
along it and cut everything in the way. Close the path into a circle (an "ensō") to erase everything inside it.
Every fight you finish is turned into a unique ink painting you can save. The game text is currently Turkish only.*

## Nasıl oynanır

**Çalıştırma:** itch.io sayfasından tarayıcıda oyna, ya da repoyu indirip `index.html` dosyasını Chrome/Edge'de aç
(Windows'ta `Oyna.bat`). Kurulum gerekmez.

| Tuş | Ne yapar |
|---|---|
| **WASD / Ok tuşları** | Yürü |
| **Sol tık basılı tut** | Zaman neredeyse durur, imleçle kesik yolunu çiz |
| **Sol tığı bırak** | Çizdiğin yol boyunca atıl ve yolun üstündeki her şeyi kes |
| **Yolu çember gibi kapat** | **ENSŌ**: çemberin içinde kalan her şey silinir |
| **Sağ tık (çizerken)** | Çizimi iptal et, mürekkebi geri al |
| **Space** | Hızlı kaçınma (mürekkep harcar) |
| **Esc** | Duraklat (aldığın mühürleri gösterir) |
| **P** (tablo ekranında) | Dövüşünün resmini PNG olarak indir |
| **M** / **F** | Ses aç-kapat / FPS göstergesi |

Gamepad: sol çubuk hareket, sağ çubuk imleç, RT basılı tut = çiz, A = kaçın, LT = iptal, START = duraklat.

## Konsept

Bir mürekkep resminin içinde yaşayan bir ronin'sin. Kılıcın bir fırça; her saldırı kağıda çekilen bir çizgi.
Sol tığa basınca zaman neredeyse durur ve **saldırının yolunu çizersin**: kalkanlıların arkasından dolanan bir kıvrım,
üç okçuyu birleştiren bir zikzak, ya da bir grup düşmanı içine alan kusursuz bir çember. Bırakınca o yolu bir anda katedersin.

Çizerken oyun yolun sonucunu gösterir: keseceğin düşmanların etrafında kırmızı hedef halkaları belirir,
kalkanına çarpacağın düşmanın üstünde ✕ çıkar, kapanan çemberin içi kızıla boyanır.

Mürekkep sınırlı. Çizdiğin her piksel mürekkep harcar, çizerken geçen her saniye "nefesini" tüketir. Öldürmek mürekkebi geri doldurur.
Oyun iki hızın arasında salınır: **donmuş zamanda sakin bir bulmaca** ve **gerçek zamanda panik içinde hayatta kalma.**

### Öne çıkanlar
1. **Her dövüş bir tabloya dönüşür.** Oda temizlenince attığın kesikler uzak dağların önünde erik dallarına dönüşür,
   öldürdüğün her gölge o dallarda kırmızı bir erik çiçeği olarak açar, ensōların kızıl halkalar olur. Tablo bir isim ve
   bir kırmızı mühür (極 優 良 可) alır. **Kaydedip paylaşabilirsin.**
2. **Bosslar senin mekaniğini sana karşı kullanır.**
   - *Kızıl Ay Roninı* — o da yolunu kırmızı mürekkeple önceden çizer, sonra atılır.
   - *Mürekkep Hokkası* — kesiklere neredeyse bağışık; onu **çembere alarak** yaralarsın.
   - *Hattat* — bu dünyayı çizen dev el. Arenaya duvarlar yazar, mürekkep yağdırır ve son evrede **seni çembere almaya çalışır.**
3. **Hikâye** üç mevsimde (Bahar → Güz → Kış) haikularla anlatılır. Bir koşuyu kazanırsan en iyi tablon başlık ekranına asılır.

![Mühür seçimi](docs/seals.jpg)

## İçerik

- **3 bölüm**, her biri 4 savaş odası + tapınak (dinlen / meditasyon) + boss
- **8 düşman türü**: Aşigaru (mızrak), Okçu, Kalkanlı (sadece arkadan), Oni (patlar, zincirleme), Keşiş (mermi desenleri),
  İkizler (biri ölürse diğeri diriltir), Hayalet (faz değiştirir), Seçkin Ronin (atılma saldırısı, 2 can)
- **3 boss**, her biri farklı bir şeyi öğretir (okumak / çember / hayatta kalmak)
- **22 mühür** (yükseltme): Yankı, Geri Dönüş, Kuru Fırça, Yaprak Fırtınası, Kara Patlama, Kızıl Mühür (risk/ödül) ...
- **Prosedürel ses** — koto (Karplus-Strong), taiko ve shakuhachi WebAudio ile sentezleniyor
- **Prosedürel görseller** — kağıt dokusu, fırça darbeleri, mürekkep lekeleri kodla çiziliyor

## İlham aldığı oyunlar

Katana ZERO ve Ghostrunner (tek vuruş, zaman yavaşlatma), Neon White (rota planlama), Shogun Showdown ve Shotgun King
(önceden gösterilen saldırılar), Dead Cells ve Cult of the Lamb (oda tabanlı roguelite), Hi-Fi RUSH (müzikle senkron his),
Florence ve Journey (şiirsel sunum).

## Kod yapısı

Hepsi klasik `<script>` etiketleriyle yüklenen, ortak global kullanan dosyalar (`index.html` içindeki sırayla):

| Dosya | İçerik |
|---|---|
| `js/core.js` | Sabitler, matematik, geometri (segment/çember/dikdörtgen kesişimleri), klavye/fare/gamepad girdisi |
| `js/audio.js` | Prosedürel ses efektleri ve dinamik müzik |
| `js/ink.js` | Kağıt dokusu, fırça darbesi, mürekkep lekeleri, parçacıklar |
| `js/upgrades.js` | Oyuncu istatistikleri ve mühürler |
| `js/entities.js` | Dünya çarpışmaları, oyuncu (çizim + atılma), yankı, mermiler, ikiye bölünen cesetler |
| `js/enemies.js` | 8 düşman türü |
| `js/bosses.js` | 3 boss |
| `js/rooms.js` | Oda yerleşimi, dalgalar, öğretici yazılar |
| `js/painting.js` | Dövüşten tablo üretme, dereceler, PNG kaydı |
| `js/ui.js` | Menüler, HUD, kartlar, galeri |
| `js/main.js` | Oyun durumu, ana döngü, çizim |

Performans: katmanlar ekran çözünürlüğünde önbelleklenir, tablolar artımlı çizilir. 144 Hz ekranda
tüm sahneler 125+ FPS ölçüldü.

## Yol haritası

1. **Günlük Tablo** — herkesin aynı tohumla oynadığı günlük oda ve paylaşılan tablo galerisi
2. **Fırça okulları** (başlangıç sınıfları) ve daha fazla düşman/biyom çeşitliliği
3. **Çizim jestleri** — zikzak, spiral, kanji şekilleriyle özel teknikler
4. İngilizce dil desteği
5. Masaüstü paketleme (Electron/Tauri), Steam Deck

## Yapım

Tasarım ve kod Claude (Anthropic) ile birlikte, yapay zekâ destekli olarak üretildi.

## Lisans

[MIT](LICENSE)
