# LANGIT SENJA — Sky Courier of the Archipelago: 12 Pesawat, 18 Rute Kurir, Ring Emas, Landing Grading

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/CarmyLevi/makefun-best-flight-game-1219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/CarmyLevi/makefun-best-flight-game-1219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Flight game kurir udara di atas kepulauan senja · chase-view + cockpit · 12 pesawat bernama · 18 rute campaign 3 bab · 6 pola goal (antar paket, slalom ring emas, rescue laut, foto recon, storm run, landing presisi malam) · Daily Route seed tanggal + Endless Sky · fuel/damage/angin/stall nyata · landing grading mulus/keras/crash dengan verdict skor menjumlah + replay log · Atlas Langit codex 18 slip rute + 12 slip pesawat + 10 landmark**

LANGIT SENJA adalah game terbang original: kamu kurir udara yang mengantar
paket, obat, dan penumpang antar 10 pulau bernama (Awan, Kala, Sora, Mira,
Tala, Wira, Luma, Dara, Sinta, Ombak) di bawah langit senja. Terbang dengan
throttle dan disiplin belok: menanjak menguras kecepatan, pitch berlebihan di
kecepatan rendah memicu stall, boost membakar bahan bakar, sel badai
memberi damage dan turbulensi, dan crosswind di runway menentukan apakah
touchdown-mu mulus, keras, atau crash. Setiap rute mengikuti ring emas
berurutan menuju runway tujuan; HUD menampilkan altitude, speed, heading,
fuel, countdown misi, skor berjalan, dan minimap ring/runway berikutnya.

## Yang ada di dalam game

- **Model terbang nyata** — throttle→speed, pitch/roll→climb/turn, stall
  warning + hidung jatuh, overspeed shake, flaps menambah lift+drag, fuel
  terbakar (boost lebih boros), damage dari badai dan landing keras, angin
  mendorong pesawat dan menyulitkan landing. Kamera chase dan cockpit (C).
- **12 pesawat bernama** di hanggar (Kutilang-1, Rajawali Senja, Perkutut
  Kargo, Elang Badai, Camar Fajar, Garuda Kecil, Sriti Turbo, Bangau Medis,
  Alap-Alap, Kenari Lintas, Merpati Pos, Rajawali Malam) dengan stat
  speed/agility/fuel/cargo + rating bar.
- **18 rute campaign 3 bab** (Kurir Fajar, Angin Silang, Malam Badai) dengan
  6 pola goal berlogika penuh — antar paket utuh, slalom ring emas, rescue
  di laut (ring rendah), foto recon landmark, storm run lewat gerbang
  badai, landing presisi malam — dan 12 varian parameternya (angin, jarak,
  jumlah ring, cuaca). Plus **Daily Route** (seed tanggal) dan **Endless Sky**.
- **Landing grading + verdict** — touchdown dinilai dari sink rate,
  alignment runway, lateral, dan crosswind: mulus / keras / crash. Panel
  verdict membedah skor per baris (ring ×250, bonus waktu, sisa fuel,
  touchdown lembut, bonus goal, penalti kerusakan) yang menjumlah persis ke
  total, dengan replay log bernomor yang koheren untuk landing maupun crash.
- **Atlas Langit (codex)** — 18 slip rute, 12 slip pesawat berating bar, dan
  10 landmark bernama (Menara Suar Kala, Kawah Senja Mira, Jembatan Akar
  Sora, dan lainnya).
- **HUD instrumen lengkap** — bar ALTITUDE/SPEED/HEADING/FUEL/WAKTU besar,
  throttle + flaps/boost, banner misi + skor berjalan, minimap, peringatan
  stall/overspeed/fuel.
- **Screenshot resmi** (`shots.json`): `1-cover` chase-view menembus ring
  emas Rute 07 menuju Pulau Kala, `2-title` layar judul + mode + peta +
  hanggar, `3-atlas` Atlas Langit, `4-landing` verdict mulus & crash.
- Suara WebAudio tersintesis (mesin, ring, touchdown, stall beep), murni
  file statis offline tanpa network.

## Kontrol

W/S throttle · Panah / mouse steer pitch-roll · Shift boost · F flaps/gear ·
C kamera chase/cockpit · P pause · A Atlas · Tab ganti pesawat · 1/2/3 mode ·
Enter terbang.

## Catatan v1

v1 adalah build pertama untuk round 1: flight core lengkap (throttle/turn/
stall/landing grading teruji autopilot di 18 rute), cover chase-view
menembus ring emas Rute 07 yang terbaca di downscale 768×480, verdict
mulus & crash berdampingan dengan breakdown yang menjumlah persis. Enam
pola goal berlogika penuh; 12 rute lain adalah varian parameternya (angin,
jarak, ring, cuaca, malam) — bukan 18 mekanik unik.

## Run it

```sh
node serve.ts
# lalu buka http://localhost:8080
```

Serahkan entry (menulis `game/`, `screenshots/`, dan `dossier.json` ke output):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Struktur source

- `game/src/flight-model.js` — model terbang: throttle/stall/overspeed/fuel/damage/flaps, grading landing, autopilot.
- `game/src/world-archipelago.js` — 10 pulau, runway, 10 landmark, geometri heading/lateral.
- `game/src/missions-routes.js` — 18 rute + 6 pola goal, ring & badai deterministik, simulasi misi, verdict skor + replay.
- `game/src/aircraft-hangar.js` — 12 pesawat bernama + rating bar.
- `game/src/weather-wind.js` — angin/gust, crosswind, sel badai, turbulensi.
- `game/src/render-sky.js` — proyeksi pseudo-3D: langit senja, laut, pulau/runway, ring emas, badai, rival, pesawat chase, panel cockpit, peta.
- `game/src/hud-instruments.js` — HUD 5 kotak, banner misi, minimap, layar title/Atlas/verdict.
- `game/src/shots.js` — staging screenshot deterministik lewat engine asli (autopilot + simulasi verdict).
- `game/src/sound-synth.js` — suara WebAudio tersintesis.
- `game/src/random.js` — RNG deterministik mulberry32 + helper sudut.
- `game/src/main.js` — loop game, input keyboard+mouse, mode Campaign/Daily/Endless.

---

<sub>Entered on [make.fun](https://make.fun/?ref=carmylevi&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
