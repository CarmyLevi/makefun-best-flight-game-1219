// weather-wind.js — angin, crosswind, gust event, dan sel badai LANGIT SENJA.
// Modul murni: angin mendorong pesawat, gust event mendorong menyamping
// sesaat (jadwal deterministik per rute), sel badai memberi damage dan
// turbulensi, crosswind di runway menyulitkan landing. Deterministik
// dari waktu misi (gust memakai jadwal seed rute, bukan acak bebas).

import { angleDiff, hashSeed } from "./random.js";

// Angin misi: arah angin bertiup KE (derajat kompas) + kecepatan knot.
// Mengembalikan vektor drift dunia (unit/detik) termasuk gust sinus.
export function windVector(wind, timeSec) {
  const gust = 1 + 0.22 * Math.sin(timeSec * 0.7) + 0.1 * Math.sin(timeSec * 1.9);
  const rad = wind.dir * Math.PI / 180;
  const speed = wind.kt * 0.42 * gust;
  return { x: Math.sin(rad) * speed, y: -Math.cos(rad) * speed, gust };
}

// Komponen angin melintang terhadap heading runway (knot, bertanda).
export function crosswindKt(wind, runwayHeading) {
  const diff = angleDiff(wind.dir, runwayHeading) * Math.PI / 180;
  return wind.kt * Math.sin(diff);
}

export function headwindKt(wind, runwayHeading) {
  const diff = angleDiff(wind.dir, runwayHeading) * Math.PI / 180;
  return -wind.kt * Math.cos(diff);
}

// Sel badai aktif di posisi pesawat? Mengembalikan selnya atau null.
export function stormAt(cells, x, y) {
  for (const cell of cells) {
    const d = Math.hypot(x - cell.x, y - cell.y);
    if (d < cell.radius) return cell;
  }
  return null;
}

// Turbulensi deterministik di dalam badai: guncangan roll -1..1.
export function turbulenceRoll(timeSec) {
  return Math.sin(timeSec * 7.3) * 0.35 + Math.sin(timeSec * 13.1) * 0.18;
}

export const STORM_DAMAGE_PER_SEC = 2.4;

// Gust crosswind event: embusan menyamping singkat pada jadwal tetap
// per rute (periode 24 dtk, durasi 4,2 dtk, offset dari seed rute).
// Deterministik penuh: gustEvent(rute, t) selalu sama untuk t yang sama,
// jadi test bisa mengasersi dorongan dan HUD bisa memperingatkan pilot.
export const GUST_PERIOD_SEC = 24;
export const GUST_DURATION_SEC = 4.2;

export function gustEvent(routeId, timeSec) {
  const offset = (hashSeed("gust-" + routeId) % 240) / 10; // 0..23,9 dtk
  const cycle = Math.floor((timeSec + offset) / GUST_PERIOD_SEC);
  const phase = (timeSec + offset) % GUST_PERIOD_SEC;
  if (phase >= GUST_DURATION_SEC) return { active: false, kt: 0, side: 0, cycle };
  const strengthSeed = hashSeed("gust-" + routeId + "-" + cycle);
  const kt = 11 + (strengthSeed % 9); // 11..19 kt
  const side = strengthSeed % 2 === 0 ? 1 : -1; // +1 dorong ke kanan heading
  const ramp = Math.sin((phase / GUST_DURATION_SEC) * Math.PI); // naik-turun halus
  return { active: true, kt: Math.round(kt * ramp * 10) / 10, side, cycle };
}

// Vektor dorongan gust dalam koordinat dunia untuk heading pesawat:
// komponen menyamping (kanan/kiri heading), bukan searah angin misi.
export function gustVector(routeId, timeSec, headingDeg) {
  const gust = gustEvent(routeId, timeSec);
  if (!gust.active) return { x: 0, y: 0, active: false, kt: 0, side: 0 };
  const rad = headingDeg * Math.PI / 180;
  const rx = Math.cos(rad), ry = Math.sin(rad); // vektor kanan heading
  const speed = gust.kt * 0.5 * gust.side;
  return { x: rx * speed, y: ry * speed, active: true, kt: gust.kt, side: gust.side };
}

// Nama arah kompas 8 titik untuk label angin (mis. "Timur Laut").
export function windCompassLabel(dir) {
  const names = ["Utara", "Timur Laut", "Timur", "Tenggara", "Selatan", "Barat Daya", "Barat", "Barat Laut"];
  return names[Math.round(((dir % 360) + 360) % 360 / 45) % 8];
}

// Label cuaca singkat untuk HUD/banner misi.
export function weatherLabel(wind, stormCount, night) {
  const parts = [];
  parts.push("Angin " + wind.kt + " kt");
  if (stormCount > 0) parts.push(stormCount + " sel badai");
  if (night) parts.push("malam");
  return parts.join(" · ");
}
