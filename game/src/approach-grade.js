// approach-grade.js — penilaian pendekatan akhir LANGIT SENJA.
// Tiga komponen terukur: deviasi glidepath (RMS selama final approach,
// meter), alignment runway saat touchdown (derajat), dan sink rate
// touchdown (m/s). Tiap komponen bernilai maks 200; jumlah ketiganya
// adalah skor landing persis (maks 600) — verdict menampilkan breakdown
// ini dan test mengasersi jumlahnya sama dengan skor landing.
// Modul murni: dipakai HUD (indikator approach saat final), verdict,
// dan test deterministik.

import { clamp, angleDiff } from "./random.js";
import { runwayLateral } from "./world-archipelago.js";

export const APPROACH_MAX = 600;
export const APPROACH_COMPONENT_MAX = 200;

// Altitude glidepath ideal pada jarak tertentu dari titik touchdown:
// 17% jarak tersisa (sesudah buffer 220 unit), maks 230 m — profil yang
// sama dengan yang diterbangkan autopilot final.
export function glidepathAltitude(distToTouch) {
  return Math.min(230, Math.max(0, distToTouch - 220) * 0.17);
}

// Keadaan approach langsung untuk HUD saat final: deviasi glidepath
// bertanda (+ di atas jalur), alignment terhadap sumbu runway (arah
// mana pun), sink rate saat ini, dan jarak ke runway.
export function approachLive(state, island) {
  const loc = runwayLateral(island, state.x, state.y);
  const dist = Math.hypot(state.x - island.x, state.y - island.y);
  const glideDev = Math.round(state.altitude - glidepathAltitude(dist));
  const alignRaw = Math.abs(angleDiff(state.heading, island.runwayHeading));
  const align = Math.round(Math.min(alignRaw, Math.abs(alignRaw - 180)) * 10) / 10;
  const sink = Math.round(Math.max(0, -state.climbRate) * 10) / 10;
  return {
    glideDev,
    align,
    sink,
    dist: Math.round(dist),
    lateral: Math.round(loc.lateral),
    onGlide: Math.abs(glideDev) <= 25,
    aligned: align <= 10,
  };
}

// Akumulator sampel glidepath selama final approach (misi memanggil
// sampleApproach tiap langkah saat ring habis dan pesawat airborne).
// Sampel hanya dihitung di segmen final sungguhan: <950 unit dari
// runway, heading sejajar sumbu runway (<28°), dan altitude <280 m.
// Di luar segmen itu pesawat masih menuju approach fix / descent dari
// altitude ring, bukan menyimpang dari glidepath.
export const APPROACH_SAMPLE_DIST = 950;

export function createApproachTrack() {
  return { samples: 0, sumSq: 0, lastGlideDev: 0 };
}

export function sampleApproach(track, state, island) {
  const live = approachLive(state, island);
  if (live.dist < APPROACH_SAMPLE_DIST && live.align < 28 && state.altitude < 280) {
    track.samples++;
    track.sumSq += live.glideDev * live.glideDev;
    track.lastGlideDev = live.glideDev;
  }
  return live;
}

export function approachRms(track) {
  if (!track || track.samples === 0) return 0;
  return Math.round(Math.sqrt(track.sumSq / track.samples));
}

// Skor approach dari tiga deviasi terukur. Komponen mentah:
// glide 200 - RMS*2, align 200 - deg*9, sink 200 - (sink-0,8)*36.
// Touchdown keras dibatasi total 220 (komponen diskalakan proporsional
// dengan sisa pembulatan ke komponen terbesar); crash = 0 (deviasi
// tetap ditampilkan, poin nol). Jumlah komponen SELALU sama dengan
// landingPts — inilah yang diasersi test.
export function gradeApproach(input) {
  const glideRms = Math.max(0, Math.round(input.glideRms || 0));
  const align = Math.max(0, Math.round((input.align || 0) * 10) / 10);
  const sink = Math.max(0, Math.round((input.sink || 0) * 10) / 10);
  const grade = input.grade || "crash";

  const raw = [
    clamp(Math.round(APPROACH_COMPONENT_MAX - glideRms * 2), 0, APPROACH_COMPONENT_MAX),
    clamp(Math.round(APPROACH_COMPONENT_MAX - align * 9), 0, APPROACH_COMPONENT_MAX),
    clamp(Math.round(APPROACH_COMPONENT_MAX - Math.max(0, sink - 0.8) * 36), 0, APPROACH_COMPONENT_MAX),
  ];
  const rawTotal = raw[0] + raw[1] + raw[2];

  let landingPts, parts;
  if (grade === "crash") {
    landingPts = 0;
    parts = [0, 0, 0];
  } else if (grade === "keras" && rawTotal > 220) {
    landingPts = 220;
    parts = scaleParts(raw, landingPts);
  } else {
    landingPts = rawTotal;
    parts = raw;
  }

  return {
    glideRms, align, sink, grade,
    glidePts: parts[0], alignPts: parts[1], sinkPts: parts[2],
    landingPts,
    maxPts: APPROACH_MAX,
    // Baris verdict siap tampil: label memuat deviasi terukur, nilai poin.
    rows: [
      { label: "Approach glidepath (RMS " + glideRms + " m)", value: parts[0] },
      { label: "Approach alignment (" + align + "°)", value: parts[1] },
      { label: "Approach sink rate (" + sink + " m/s)", value: parts[2] },
    ],
    summary: "Approach: glide RMS " + glideRms + " m, align " + align + "°, sink " + sink + " m/s — " + landingPts + "/" + APPROACH_MAX,
  };
}

// Skalakan komponen ke total target: proporsional, lantai, lalu sisa
// pembulatan ke komponen terbesar supaya jumlahnya persis target.
function scaleParts(raw, target) {
  const total = raw[0] + raw[1] + raw[2];
  if (total <= 0) return [0, 0, 0];
  const parts = raw.map((v) => Math.floor((v / total) * target));
  let rest = target - (parts[0] + parts[1] + parts[2]);
  const order = [0, 1, 2].sort((a, b) => raw[b] - raw[a]);
  let i = 0;
  while (rest > 0) { parts[order[i % 3]]++; rest--; i++; }
  return parts;
}

// Label indikator HUD saat final approach, mis.
// "APPROACH glide -12 m · align 4° · sink 1.8 m/s".
export function approachHudLabel(live) {
  const glide = (live.glideDev > 0 ? "+" : "") + live.glideDev + " m";
  return "APPROACH glide " + glide + " · align " + live.align + "° · sink " + live.sink + " m/s";
}

// Baris replay verdict untuk approach: ringkasan terukur yang sama
// dengan breakdown poin (glide RMS/alignment/sink + total /600),
// supaya log dan panel angka tidak pernah saling bertentangan.
export function approachReplayLine(approach) {
  return approach.summary;
}
