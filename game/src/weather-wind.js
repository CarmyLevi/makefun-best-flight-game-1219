// weather-wind.js — angin, crosswind, dan sel badai LANGIT SENJA.
// Modul murni: angin mendorong pesawat, sel badai memberi damage dan
// turbulensi, crosswind di runway menyulitkan landing. Deterministik
// dari waktu misi (gust memakai sinus, bukan acak bebas).

import { angleDiff } from "./random.js";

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
