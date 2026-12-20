// terrain-warning.js — peringatan terrain (GPWS sederhana) LANGIT SENJA:
// tinggi terrain kepulauan dari kubah bukit tiap pulau (koridor runway
// diratakan supaya final approach tidak memicu alarm palsu), clearance
// terrain di depan pesawat sepanjang heading, dan level caution/warning.
// Modul murni dipakai flight-model (state live tiap langkah), HUD (chip
// TERRAIN WARNING di cover), misi (detik warning enroute + medali
// Terrain Aman), dan test deterministik.

import { ISLANDS, runwayLateral } from "./world-archipelago.js";

// Clearance (altitude dikurangi terrain tertinggi di depan) di bawah
// ambang ini memicu caution; di bawah ambang warning memicu warning.
// Menukik ke arah terrain (closure) menaikkan caution menjadi warning.
// Look-ahead 2600 unit ≈ 55 detik terbang pada kecepatan jelajah
// (gaya TAWS), disampel tiap 200 unit sepanjang heading.
export const TERRAIN_CAUTION_CLEARANCE = 430;
export const TERRAIN_WARNING_CLEARANCE = 180;
export const TERRAIN_CLOSURE_CLEARANCE = 400;
export const TERRAIN_LOOKAHEAD = 2600;

// Tinggi terrain di satu titik dunia: kubah bukit pulau terdekat
// (hill x 280 m di puncak tengah pulau, menurun kuadratik ke tepi),
// koridor runway diratakan (bench landasan) supaya pendekatan akhir
// di sumbu runway tidak terbaca sebagai terrain berbahaya.
export function terrainHeightAt(x, y) {
  let best = 0, bestIsland = null;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, y - island.y);
    if (d >= island.radius) continue;
    const f = 1 - (d / island.radius) ** 2;
    let h = island.hill * 280 * f;
    const loc = runwayLateral(island, x, y);
    if (Math.abs(loc.along) <= 340 && loc.lateral <= 130) h *= 0.08;
    if (h > best) { best = h; bestIsland = island; }
  }
  return { height: Math.round(best), island: bestIsland };
}

// Terrain tertinggi di depan pesawat (sampel sepanjang heading sampai
// TERRAIN_LOOKAHEAD) + clearance + level peringatan. Level hanya aktif
// saat airborne; menukik (climbRate < -1.5) dengan clearance di bawah
// ambang closure menaikkan level menjadi warning (terrain closure).
export function terrainAhead(state) {
  const rad = state.heading * Math.PI / 180;
  const fx = Math.sin(rad), fy = -Math.cos(rad);
  let maxH = 0, island = null;
  for (let d = 200; d <= TERRAIN_LOOKAHEAD; d += 200) {
    const t = terrainHeightAt(state.x + fx * d, state.y + fy * d);
    if (t.height > maxH) { maxH = t.height; island = t.island; }
  }
  const clearance = Math.round(state.altitude - maxH);
  let level = null;
  if (state.airborne) {
    if (clearance < TERRAIN_WARNING_CLEARANCE) level = "warning";
    else if (clearance < TERRAIN_CLOSURE_CLEARANCE && state.climbRate < -2.5) level = "warning";
    else if (clearance < TERRAIN_CAUTION_CLEARANCE) level = "caution";
  }
  return { height: maxH, island, clearance, level };
}

// Label chip HUD: "TERRAIN WARNING · Pulau Kala · clearance 214 m".
export function terrainHudLabel(terrain) {
  if (!terrain || !terrain.level) return null;
  const name = terrain.island ? terrain.island.name : "terrain di depan";
  const head = terrain.level === "warning" ? "TERRAIN WARNING" : "TERRAIN CAUTION";
  return head + " · " + name + " · clearance " + terrain.clearance + " m";
}

// Medali Terrain Aman: detik level warning selama enroute (di luar
// final approach) harus di bawah ambang ini.
export const TERRAIN_MEDAL_MAX_WARN_SEC = 4;

// Tampilan peringatan untuk HUD/misi: level mentah dari state, tetapi
// ditekan selama final approach (ring habis, pesawat memang menurun ke
// runway) — seperti GPWS yang diam saat konfigurasi landing.
export function terrainDisplay(state, mission) {
  if (!state || !state.airborne || !state.terrainLevel) return null;
  if (mission && mission.nextRing >= mission.rings.length) return null;
  return {
    level: state.terrainLevel,
    clearance: state.terrainClearance,
    islandName: state.terrainIslandName || "terrain di depan",
  };
}

export function terrainDisplayLabel(state, mission) {
  const t = terrainDisplay(state, mission);
  if (!t) return null;
  const head = t.level === "warning" ? "TERRAIN WARNING" : "TERRAIN CAUTION";
  return head + " · " + t.islandName + " · clearance " + t.clearance + " m";
}
