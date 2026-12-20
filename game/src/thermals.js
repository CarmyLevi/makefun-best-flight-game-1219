// thermals.js — kolom termal LANGIT SENJA: tiga kolom udara naik
// deterministik per rute, berjangkar di ring tengah rute. Pesawat di
// dalam kolom mendapat lift tambahan (m/s) yang menaikkan climb rate
// sungguhan di flight-model; HUD menampilkan "TERMAL +x.x m/s", kolom
// digambar sebagai spiral naik di dunia + titik cyan di minimap, dan
// pemakaian termal tercatat di replay verdict + bonus termal.
// Modul murni: posisi kolom hanya fungsi rute + ring (seed hash), jadi
// test bisa mengasersi lift persis di titik yang sama dua kali.

import { hashSeed } from "./random.js";
import { getIsland } from "./world-archipelago.js";

export const THERMAL_RADIUS = 300;
export const THERMAL_BASE_ALT = 110;

// Tiga kolom per rute, berjangkar di ring ke-2/3/4 (indeks 1..3) dengan
// offset tegak lurus jalur 90–170 unit dari seed rute: cukup dekat untuk
// dimanfaatkan pilot yang terbang di jalur ring, cukup jauh supaya lift
// adalah pilihan jalur, bukan hadiah otomatis di semua titik.
// Rute lembah: plafon kolom 400 m (di bawah plafon misi 430 m) supaya
// termal tidak memaksa pelanggaran plafon lembah.
export function buildThermals(route, rings) {
  const from = getIsland(route.from), to = getIsland(route.to);
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  const topAlt = route.goal === "lembah" ? 400 : 980;
  const anchors = [1, 2, 3].filter((i) => rings[i]);
  return anchors.map((ringIndex, k) => {
    const ring = rings[ringIndex];
    const seed = hashSeed("thermal-" + route.id + "-" + k);
    const side = seed % 2 === 0 ? 1 : -1;
    const offset = 90 + (seed % 81); // 90..170 unit menyamping dari ring
    const lift = Math.round((2.4 + (seed % 23) / 10) * 10) / 10; // 2,4..4,6 m/s
    return {
      index: k,
      ringIndex,
      // 110 unit di sisi kedatangan ring: pilot memasuki kolom sebelum
      // ring, lift membantu climb menuju altitude ring berikutnya.
      x: Math.round(ring.x - (dx / len) * 110 + px * offset * side),
      y: Math.round(ring.y - (dy / len) * 110 + py * offset * side),
      radius: THERMAL_RADIUS,
      baseAlt: THERMAL_BASE_ALT,
      topAlt,
      lift,
    };
  });
}

// Lift termal di titik (x,y,altitude): nol di luar kolom/pita altitude,
// penuh di tengah kolom, melemah halus ke tepi (falloff kuadratik).
// Deterministik murni dari posisi — tidak ada waktu/acak di sini.
export function thermalAt(thermals, x, y, altitude) {
  let best = null;
  for (const col of thermals || []) {
    if (altitude < col.baseAlt || altitude > col.topAlt) continue;
    const d = Math.hypot(x - col.x, y - col.y);
    if (d >= col.radius) continue;
    const falloff = 1 - 0.55 * (d / col.radius) * (d / col.radius);
    const lift = Math.round(col.lift * falloff * 10) / 10;
    if (!best || lift > best.lift) best = { lift, column: col, dist: Math.round(d) };
  }
  return best || { lift: 0, column: null, dist: null };
}

// Label HUD termal: "TERMAL +3.8 m/s" saat aktif, hint jarak bila dekat.
export function thermalLabel(thermal) {
  if (!thermal || !thermal.column) return "TERMAL —";
  return "TERMAL +" + thermal.lift.toFixed(1) + " m/s";
}

// Bonus termal verdict: detik di dalam kolom x 3, maks 150. Dihitung dari
// akumulasi misi yang sama dengan yang tampil di replay.
export function thermalBonus(thermalSec) {
  return Math.min(150, Math.round((thermalSec || 0) * 3));
}

export function thermalsOk(route, rings) {
  const cols = buildThermals(route, rings);
  if (cols.length !== Math.min(3, Math.max(0, rings.length - 1))) return false;
  return cols.every((c) => c.lift >= 2.4 && c.lift <= 4.6 && c.radius === THERMAL_RADIUS);
}

// Kolom terdekat dari posisi pesawat (untuk hint HUD/minimap bila pilot
// belum di dalam kolom): jarak unit dunia ke tepi kolom terdekat.
export function nearestThermal(thermals, x, y) {
  let best = null;
  for (const col of thermals || []) {
    const d = Math.hypot(x - col.x, y - col.y);
    if (!best || d < best.dist) best = { column: col, dist: Math.round(d) };
  }
  return best;
}
