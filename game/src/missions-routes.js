// missions-routes.js — 18 rute kurir LANGIT SENJA dalam campaign 3 bab:
// 12 pola goal berlogika penuh (paket, slalom, rescue, recon, storm, malam,
// kargo berat, balap ghost, survei grid, lembah rendah, formasi, glide
// darurat) dan 6 varian parameternya, plus ghost race di 3 rute, simulasi
// misi, peringatan terrain enroute, medali verdict (Ring Sempurna,
// Sentuhan Emas, Terrain Aman), dan verdict skor dengan grade S/A/B/C.
// Modul murni: simulasi yang sama dipakai game, screenshot, dan test.

import { getIsland, headingTo } from "./world-archipelago.js";
import { createFlightState, stepFlight, gradeLanding, autopilotInput, effectiveStallSpeed } from "./flight-model.js";
import { createRng, clamp, hashSeed } from "./random.js";
import { buildThermals, thermalBonus } from "./thermals.js";
import { createApproachTrack, sampleApproach, approachRms, gradeApproach, approachReplayLine } from "./approach-grade.js";
import { TERRAIN_MEDAL_MAX_WARN_SEC } from "./terrain-warning.js";

export const GOAL_TYPES = {
  paket: { name: "Antar Paket", desc: "Bawa paket utuh, mendarat dengan damage rendah." },
  slalom: { name: "Slalom Ring Emas", desc: "Lewati semua ring berurutan, kejar bonus waktu." },
  rescue: { name: "Rescue di Laut", desc: "Turun ke ring rescue rendah, lalu pulang mendarat." },
  recon: { name: "Foto Recon", desc: "Dekati ring di landmark untuk memotretnya." },
  storm: { name: "Storm Run", desc: "Tembus gerbang ring di tepi sel badai." },
  malam: { name: "Landing Presisi Malam", desc: "Mendarat presisi di landasan berlampu." },
  kargo: { name: "Kargo Berat", desc: "Muatan 380 kg menaikkan stall speed: jaga speed, hindari stall." },
  balap: { name: "Balap Ghost", desc: "Kalahkan split time rival ghost di tiap ring." },
  survei: { name: "Survei Grid", desc: "Kunjungi 3 titik survei bebas urutan, lalu mendarat." },
  lembah: { name: "Lembah Rendah", desc: "Tetap di bawah plafon 430 m di antara ring lembah." },
  formasi: { name: "Formasi Senja", desc: "Ikuti ghost leader dekat-dekat menuju kapal karam." },
  darurat: { name: "Glide Darurat", desc: "Mesin batuk dan bahan bakar boros: meluncur hemat ke runway." },
};

export const CHAPTERS = [
  { id: 1, name: "Bab 1 — Kurir Fajar" },
  { id: 2, name: "Bab 2 — Angin Silang" },
  { id: 3, name: "Bab 3 — Malam Badai" },
];

// 18 rute: 12 goal berlogika penuh + 6 varian parameter (rute 07 paket,
// 09 rescue, 11 storm, 12 malam, 16 recon, 17 storm). Ghost race rival di
// 3 rute (07, 08, 14): rival terbang rute sama, split tampil di HUD.
// cargoKg menaikkan stall speed; parTime = waktu target grade S.
export const ROUTES = [
  { id: "rute-01", no: 1, name: "Paket Perdana ke Pulau Sora", chapter: 1, goal: "paket", from: "awan", to: "sora", rings: 3, timeLimit: 210, parTime: 152, cargoKg: 120, wind: { dir: 80, kt: 6 }, storms: 0, night: false },
  { id: "rute-02", no: 2, name: "Slalom Teluk Awan", chapter: 1, goal: "slalom", from: "awan", to: "dara", rings: 5, timeLimit: 200, parTime: 146, cargoKg: 0, wind: { dir: 120, kt: 8 }, storms: 0, night: false },
  { id: "rute-03", no: 3, name: "Rescue Perahu Sora", chapter: 1, goal: "rescue", from: "sora", to: "awan", rings: 3, timeLimit: 230, parTime: 170, cargoKg: 0, wind: { dir: 60, kt: 9 }, storms: 0, night: false },
  { id: "rute-04", no: 4, name: "Foto Suar Kala", chapter: 1, goal: "recon", from: "dara", to: "kala", rings: 4, timeLimit: 220, parTime: 150, cargoKg: 0, wind: { dir: 150, kt: 7 }, storms: 0, night: false },
  { id: "rute-05", no: 5, name: "Gerbang Angin Ombak", chapter: 1, goal: "storm", from: "ombak", to: "tala", rings: 4, timeLimit: 225, parTime: 138, cargoKg: 0, wind: { dir: 200, kt: 11 }, storms: 1, night: false },
  { id: "rute-06", no: 6, name: "Senja Terakhir di Tala", chapter: 1, goal: "malam", from: "tala", to: "wira", rings: 3, timeLimit: 215, parTime: 140, cargoKg: 0, wind: { dir: 90, kt: 8 }, storms: 0, night: true },
  { id: "rute-07", no: 7, name: "Antar Paket ke Pulau Kala", chapter: 2, goal: "paket", from: "awan", to: "kala", rings: 5, timeLimit: 240, parTime: 186, cargoKg: 180, ghost: true, wind: { dir: 140, kt: 12 }, storms: 1, night: false },
  { id: "rute-08", no: 8, name: "Balap Ghost Karang Dara", chapter: 2, goal: "balap", from: "kala", to: "luma", rings: 6, timeLimit: 215, parTime: 140, cargoKg: 0, ghost: true, wind: { dir: 100, kt: 13 }, storms: 0, night: false },
  { id: "rute-09", no: 9, name: "Rescue Nelayan Mira", chapter: 2, goal: "rescue", from: "kala", to: "mira", rings: 4, timeLimit: 240, parTime: 156, cargoKg: 0, wind: { dir: 170, kt: 12 }, storms: 1, night: false },
  { id: "rute-10", no: 10, name: "Survei Grid Kawah Mira", chapter: 2, goal: "survei", from: "luma", to: "mira", rings: 5, timeLimit: 230, parTime: 158, cargoKg: 0, wind: { dir: 220, kt: 10 }, storms: 0, night: false },
  { id: "rute-11", no: 11, name: "Storm Run Bukit Wira", chapter: 2, goal: "storm", from: "wira", to: "sinta", rings: 5, timeLimit: 235, parTime: 144, cargoKg: 0, wind: { dir: 250, kt: 15 }, storms: 2, night: false },
  { id: "rute-12", no: 12, name: "Presisi Malam Sinta", chapter: 2, goal: "malam", from: "sinta", to: "mira", rings: 4, timeLimit: 225, parTime: 182, cargoKg: 0, wind: { dir: 110, kt: 11 }, storms: 0, night: true },
  { id: "rute-13", no: 13, name: "Kargo Obat Berat ke Mira", chapter: 3, goal: "kargo", from: "sora", to: "mira", rings: 5, timeLimit: 250, parTime: 188, cargoKg: 380, wind: { dir: 190, kt: 16 }, storms: 2, night: false },
  { id: "rute-14", no: 14, name: "Lembah Rendah Badai Luma", chapter: 3, goal: "lembah", from: "mira", to: "luma", rings: 6, timeLimit: 225, parTime: 136, cargoKg: 0, ghost: true, wind: { dir: 160, kt: 17 }, storms: 1, night: false },
  { id: "rute-15", no: 15, name: "Formasi Rescue Kapal Karam", chapter: 3, goal: "formasi", from: "ombak", to: "kala", rings: 4, timeLimit: 255, parTime: 164, cargoKg: 0, wind: { dir: 230, kt: 15 }, storms: 2, night: false },
  { id: "rute-16", no: 16, name: "Foto Gerbang Sinta", chapter: 3, goal: "recon", from: "wira", to: "sinta", rings: 5, timeLimit: 235, parTime: 142, cargoKg: 0, wind: { dir: 130, kt: 14 }, storms: 1, night: false },
  { id: "rute-17", no: 17, name: "Storm Run Tengah Malam", chapter: 3, goal: "storm", from: "kala", to: "wira", rings: 5, timeLimit: 245, parTime: 146, cargoKg: 0, wind: { dir: 270, kt: 18 }, storms: 2, night: true },
  { id: "rute-18", no: 18, name: "Glide Darurat Kurir Terakhir", chapter: 3, goal: "darurat", from: "luma", to: "awan", rings: 5, timeLimit: 260, parTime: 200, cargoKg: 90, wind: { dir: 95, kt: 13 }, storms: 1, night: true },
];

export function getRoute(id) {
  return ROUTES.find((r) => r.id === id) || ROUTES[6];
}

// Ring emas berurutan dari pulau asal ke tujuan; pola goal mengubah profilnya.
export function buildRings(route) {
  const from = getIsland(route.from), to = getIsland(route.to);
  const rng = createRng(route.id + "-rings");
  const rings = [];
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  for (let i = 0; i < route.rings; i++) {
    const t = (i + 1) / (route.rings + 1);
    const sway = Math.sin(i * 1.7 + route.no) * 150 + rng.range(-40, 40);
    // Profil menurun ke tujuan supaya descent final punya ruang cukup.
    let altitude = 720 - t * 300 + Math.sin(i * 2.1 + route.no) * 80;
    let kind = "ring";
    if (route.goal === "rescue" && i === Math.floor(route.rings / 2)) { altitude = 190; kind = "rescue"; }
    if (route.goal === "recon" && i % 2 === 0) kind = "foto";
    if (route.goal === "storm" && i === route.rings - 2) kind = "gerbang-badai";
    if (route.goal === "slalom") altitude = 650 - t * 180 + (i % 2 === 0 ? 110 : -80);
    // Goal v2: survei = 3 titik bebas urutan; lembah = ring rendah di
    // bawah plafon; formasi = ring mengikuti jalur leader; balap =
    // checkpoint split ghost; kargo/darurat memakai ring standar.
    if (route.goal === "survei" && i % 2 === 0) { kind = "survei"; altitude = 520 - t * 120; }
    if (route.goal === "lembah") { kind = "lembah"; altitude = 340 - t * 90 + (i % 2 === 0 ? 40 : -30); }
    if (route.goal === "formasi") { kind = "formasi"; altitude = 560 - t * 160; }
    if (route.goal === "balap") { kind = "checkpoint"; altitude = 640 - t * 200 + (i % 2 === 0 ? 70 : -50); }
    rings.push({
      index: i,
      x: Math.round(from.x + dx * t + px * sway),
      y: Math.round(from.y + dy * t + py * sway),
      altitude: Math.round(altitude),
      kind,
    });
  }
  return rings;
}

// Sel badai deterministik di sisi jalur rute (tidak menutup runway tujuan).
export function buildStorms(route) {
  const from = getIsland(route.from), to = getIsland(route.to);
  const cells = [];
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  for (let i = 0; i < route.storms; i++) {
    const t = 0.62 + i * 0.14;
    const side = i % 2 === 0 ? -1 : 1;
    cells.push({
      x: Math.round(from.x + dx * t + px * 650 * side),
      y: Math.round(from.y + dy * t + py * 650 * side),
      radius: 480,
    });
  }
  return cells;
}

// Ghost rival: terbang rute yang sama pada pace par (parTime dibagi rata
// per ring + final). Split = waktu pemain di ring dikurangi waktu ghost;
// negatif berarti pemain di depan. Posisi ghost diinterpolasi antar ring
// supaya render bisa menggambar pesawat rival yang benar-benar balapan.
export function createGhost(route, rings) {
  // Pace ghost berbasis jarak rute sungguhan: split tiap ring sebanding
  // jarak kumulatif (start -> ring -> runway), dengan 18% par dicadangkan
  // untuk final approach. Balapan ketat dan koheren sampai landing.
  const from = getIsland(route.from), to = getIsland(route.to);
  const points = [{ x: from.x, y: from.y + 320 }, ...rings, { x: to.x, y: to.y }];
  const legs = [];
  let totalDist = 0;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    legs.push(d); totalDist += d;
  }
  // Allowance lepas landas + climb ke ring pertama (ghost juga harus
  // takeoff dan menanjak, bukan teleport di pace cruise).
  const allowance = Math.min(55, route.parTime * 0.3);
  let acc = 0;
  const splits = rings.map((ring, i) => {
    acc += legs[i];
    return Math.round((allowance + (route.parTime * 0.82 - allowance) * (acc / totalDist)) * 10) / 10;
  });
  return { splits, parFinish: route.parTime, ringIndex: 0, splitSec: null, ahead: false, finished: false };
}

export function ghostPosition(mission, timeSec) {
  const route = mission.route;
  const from = getIsland(route.from), to = getIsland(route.to);
  const points = [{ x: from.x, y: from.y + 320, altitude: 60 }, ...mission.rings, { x: to.x, y: to.y, altitude: 30 }];
  const times = [0, ...mission.ghost.splits, mission.ghost.parFinish];
  let seg = 0;
  while (seg < times.length - 2 && timeSec > times[seg + 1]) seg++;
  const t0 = times[seg], t1 = times[seg + 1];
  const f = clamp((timeSec - t0) / Math.max(1, t1 - t0), 0, 1);
  const a = points[seg], b = points[seg + 1];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    altitude: a.altitude + (b.altitude - a.altitude) * f,
    seg,
  };
}

export function createMission(route) {
  const rings = buildRings(route);
  return {
    route,
    rings,
    thermals: buildThermals(route, rings),
    approachTrack: createApproachTrack(),
    approach: null,
    thermalSec: 0,
    thermalPeak: 0,
    thermalHits: 0,
    wasThermal: false,
    storms: buildStorms(route),
    nextRing: 0,
    ringsPassed: 0,
    photos: 0,
    rescueDone: false,
    stormGateDone: false,
    events: [],
    elapsed: 0,
    finished: false,
    grade: null,
    landing: null,
    // State goal v2.
    ghost: route.ghost || route.goal === "balap" || route.goal === "formasi" ? createGhost(route, rings) : null,
    surveyDone: new Set(),
    ceilingBreakSec: 0,
    formationSec: 0,
    gustHits: 0,
    wasGust: false,
    // Peringatan terrain: detik level warning/caution selama enroute
    // (final approach tidak dihitung) + clearance terendah tercatat.
    terrainWarnSec: 0,
    terrainCautionSec: 0,
    wasTerrainWarning: false,
    terrainMinClearance: 9999,
  };
}

export const LEMBAH_CEILING_M = 430;
export const FORMATION_RANGE = 520;

const RING_CAPTURE_DIST = 115;
const RING_CAPTURE_ALT = 130;

// Catat split ghost saat ring terlewati (negatif = pemain di depan).
function recordGhostSplit(mission, state, ringIndex) {
  if (!mission.ghost) return;
  const ghostTime = mission.ghost.splits[ringIndex];
  if (ghostTime === undefined) return;
  mission.ghost.splitSec = Math.round((state.time - ghostTime) * 10) / 10;
  mission.ghost.ahead = mission.ghost.splitSec < 0;
  mission.ghost.ringIndex = ringIndex + 1;
  const label = mission.ghost.splitSec < 0
    ? "Split ghost " + mission.ghost.splitSec + " dtk (di depan rival)"
    : "Split ghost +" + mission.ghost.splitSec + " dtk (di belakang rival)";
  mission.events.push(label);
}

// Perbarui progres goal dari posisi pesawat; catat event replay.
// dt dipakai goal lembah (detik di atas plafon) dan formasi (detik rapat).
export function updateMission(mission, state, dt) {
  mission.elapsed = state.time;
  const step = dt || 0.1;
  // Termal: akumulasi detik di kolom + event replay sekali per kolom
  // dimasuki (lift puncak kolom itu), untuk bonus termal verdict.
  if (state.thermalActive) {
    mission.thermalSec += step;
    if (state.thermalLift > mission.thermalPeak) mission.thermalPeak = state.thermalLift;
    if (!mission.wasThermal) {
      mission.wasThermal = true;
      mission.thermalHits++;
      mission.events.push("Termal +" + state.thermalLift.toFixed(1) + " m/s mengangkat pesawat di kolom " + (state.thermalIndex + 1));
    }
  } else {
    mission.wasThermal = false;
  }
  // Approach: sampel deviasi glidepath selama final (ring habis).
  if (state.airborne && mission.nextRing >= mission.rings.length) {
    sampleApproach(mission.approachTrack, state, getIsland(mission.route.to));
  }
  // Log gust sekali per event dengan kt puncak event itu: lacak puncak
  // selama gust aktif, tulis event replay saat gust berakhir.
  if (state.gustActive) {
    mission.wasGust = true;
    if (state.gustKt >= (mission.gustPeakKt || 0)) {
      mission.gustPeakKt = state.gustKt;
      mission.gustPeakSide = state.gustSide;
    }
  } else if (mission.wasGust) {
    mission.wasGust = false;
    if ((mission.gustPeakKt || 0) >= 8) {
      mission.gustHits++;
      mission.events.push("Gust crosswind " + Math.round(mission.gustPeakKt) + " kt mendorong pesawat " + (mission.gustPeakSide > 0 ? "ke kanan" : "ke kiri"));
    }
    mission.gustPeakKt = 0;
  }

  // Peringatan terrain: akumulasi detik warning/caution selama enroute
  // (ring belum habis; final approach menurun ke runway tidak dihitung).
  // Event replay sekali per episode warning dengan clearance terendah
  // episode itu, ditulis saat episode berakhir.
  const onFinal = mission.nextRing >= mission.rings.length;
  if (state.airborne && !onFinal && state.terrainLevel) {
    if (state.terrainClearance < mission.terrainMinClearance) mission.terrainMinClearance = state.terrainClearance;
    if (state.terrainLevel === "warning") {
      mission.terrainWarnSec += step;
      if (!mission.wasTerrainWarning) {
        mission.wasTerrainWarning = true;
        mission.terrainEpisodeMin = state.terrainClearance;
        mission.terrainEpisodeIsland = state.terrainIslandName;
      } else if (state.terrainClearance < mission.terrainEpisodeMin) {
        mission.terrainEpisodeMin = state.terrainClearance;
      }
    } else {
      mission.terrainCautionSec += step;
      if (mission.wasTerrainWarning) {
        mission.wasTerrainWarning = false;
        mission.events.push("Peringatan terrain: clearance " + mission.terrainEpisodeMin + " m di depan " + (mission.terrainEpisodeIsland || "terrain"));
      }
    }
  } else if (mission.wasTerrainWarning) {
    mission.wasTerrainWarning = false;
    mission.events.push("Peringatan terrain: clearance " + mission.terrainEpisodeMin + " m di depan " + (mission.terrainEpisodeIsland || "terrain"));
  }

  // Lembah Rendah: detik di atas plafon mengurangi bonus lembah.
  if (mission.route.goal === "lembah" && state.airborne && state.altitude > LEMBAH_CEILING_M) {
    mission.ceilingBreakSec += step;
  }
  // Formasi Senja: detik terbang rapat di dekat ghost leader.
  if (mission.route.goal === "formasi" && state.airborne) {
    const leader = ghostPosition({ ...mission, ghost: mission.ghost || createGhost(mission.route, mission.rings) }, state.time);
    const d = Math.hypot(state.x - leader.x, state.y - leader.y);
    if (d < FORMATION_RANGE && Math.abs(state.altitude - leader.altitude) < 160) mission.formationSec += step;
  }

  // Survei Grid: titik survei bebas urutan, ring lain tetap berurutan.
  if (mission.route.goal === "survei" && state.airborne) {
    for (const ring of mission.rings) {
      if (ring.kind !== "survei" || mission.surveyDone.has(ring.index)) continue;
      const d = Math.hypot(state.x - ring.x, state.y - ring.y);
      if (d < RING_CAPTURE_DIST + 40 && Math.abs(state.altitude - ring.altitude) < RING_CAPTURE_ALT + 30) {
        mission.surveyDone.add(ring.index);
        mission.events.push("Titik survei " + mission.surveyDone.size + "/3 tercatat di grid " + (ring.index + 1));
      }
    }
  }

  const ring = mission.rings[mission.nextRing];
  if (ring && state.airborne) {
    const d = Math.hypot(state.x - ring.x, state.y - ring.y);
    if (d < RING_CAPTURE_DIST && Math.abs(state.altitude - ring.altitude) < RING_CAPTURE_ALT) {
      mission.ringsPassed++;
      mission.nextRing++;
      if (ring.kind === "foto") { mission.photos++; mission.events.push("Foto landmark " + mission.photos + " terambil di ring " + (ring.index + 1)); }
      else if (ring.kind === "rescue") { mission.rescueDone = true; mission.events.push("Korban rescue terangkat dari laut"); }
      else if (ring.kind === "gerbang-badai") { mission.stormGateDone = true; mission.events.push("Gerbang badai terlewati di tepi sel badai"); }
      else if (ring.kind === "survei") { mission.surveyDone.add(ring.index); mission.events.push("Ring survei " + (ring.index + 1) + " terlewati, grid tercatat"); }
      else if (ring.kind === "lembah") mission.events.push("Ring lembah " + (ring.index + 1) + " terlewati di bawah plafon");
      else if (ring.kind === "formasi") mission.events.push("Ring formasi " + (ring.index + 1) + " terlewati mengikuti leader");
      else if (ring.kind === "checkpoint") mission.events.push("Checkpoint balap " + (ring.index + 1) + " terlewati");
      else mission.events.push("Ring " + (ring.index + 1) + "/" + mission.rings.length + " terlewati");
      recordGhostSplit(mission, state, ring.index);
    }
  }
  return mission;
}

// Target autopilot/pilot: survei mengejar titik survei terdekat yang belum
// tercatat bila ring berurutan berikutnya adalah titik survei jauh.
export function surveyTarget(mission, state) {
  let best = null, bestDist = Infinity;
  for (const ring of mission.rings) {
    if (ring.kind !== "survei" || mission.surveyDone.has(ring.index)) continue;
    const d = Math.hypot(state.x - ring.x, state.y - ring.y);
    if (d < bestDist) { bestDist = d; best = ring; }
  }
  return best;
}

export function missionTarget(mission, state) {
  const ring = mission.rings[mission.nextRing];
  if (ring) return { x: ring.x, y: ring.y, altitude: ring.altitude, final: false };
  const dest = getIsland(mission.route.to);
  return { x: dest.x, y: dest.y, altitude: 0, final: true };
}

export function runningScore(mission, state) {
  let score = mission.ringsPassed * 250 + mission.photos * 120;
  if (mission.rescueDone) score += 350;
  if (mission.stormGateDone) score += 300;
  score += mission.surveyDone.size * 130;
  if (mission.ghost && mission.ghost.splitSec !== null && mission.ghost.ahead) score += 150;
  if (mission.route.goal === "formasi") score += Math.min(300, Math.round(mission.formationSec * 4));
  score += thermalBonus(mission.thermalSec);
  score -= Math.round(state.damage) * 7;
  return Math.max(0, score);
}

// Duel head-to-head vs rival ghost: ring selesai + skor berjalan kedua
// pihak + split detik. Rival menyelesaikan ring pada split par-nya;
// skor rival = ring x 250 (+150 bila rival sedang di depan). Dipakai
// panel DUEL di HUD cover dan bonus duel verdict.
export function duelState(mission, state) {
  if (!mission.ghost) return null;
  const rivalRings = mission.ghost.splits.filter((t) => state.time >= t).length;
  const split = mission.ghost.splitSec;
  const playerAhead = split !== null && split < 0;
  const rivalScore = rivalRings * 250 + (split !== null && split > 0 ? 150 : 0);
  return {
    playerRings: mission.ringsPassed,
    rivalRings,
    playerScore: runningScore(mission, state),
    rivalScore,
    splitSec: split,
    playerAhead,
    totalRings: mission.rings.length,
  };
}

// Bonus duel verdict: finish sebelum par rival = 300, split akhir di
// depan = 150, selain itu 0. Crash tidak mendapat bonus duel.
export function duelBonus(mission, state, crashed) {
  if (!mission.ghost || crashed) return 0;
  if (state.time < mission.ghost.parFinish) return 300;
  if (mission.ghost.splitSec !== null && mission.ghost.ahead) return 150;
  return 0;
}

// Medali verdict: tiga pencapaian terukur yang menjadi baris skor
// sungguhan (ikut menjumlah ke total, bukan dekorasi). Crash tidak
// mendapat medali. Maksimum 275 poin masuk maxRouteScore.
export const MEDAL_MAX_TOTAL = 275;
export function missionMedals(mission, state, crashed) {
  if (crashed) return [];
  const medals = [];
  if (mission.ringsPassed === mission.rings.length) medals.push({ name: "Ring Sempurna", value: 100 });
  if (mission.landing && mission.landing.grade === "mulus" && mission.landing.sink <= 1.0) medals.push({ name: "Sentuhan Emas", value: 100 });
  if (mission.terrainWarnSec < TERRAIN_MEDAL_MAX_WARN_SEC) medals.push({ name: "Terrain Aman", value: 75 });
  return medals;
}

// Skor maksimum realistis rute (untuk grade letter): ring + waktu par +
// bahan bakar penuh + approach sempurna 600 + bonus goal maksimum +
// bonus termal 150 + bonus duel 300 di rute ghost + medali 275.
export function maxRouteScore(route) {
  const goalMax = { paket: 300, slalom: 300, rescue: 350, recon: 360, storm: 300, malam: 350, kargo: 380, balap: 400, survei: 390, lembah: 340, formasi: 350, darurat: 360 }[route.goal] || 300;
  return route.rings * 250 + 800 + 600 + 600 + goalMax + 150 + (route.ghost ? 300 : 0) + MEDAL_MAX_TOTAL;
}

// Grade letter S/A/B/C dari rasio total terhadap skor maksimum rute.
// Crash selalu C; S butuh touchdown mulus. Konsisten dengan breakdown:
// letter dihitung dari total yang sama dengan jumlah baris verdict.
export function gradeLetterFor(total, route, crashed, landingGrade) {
  if (crashed) return "C";
  const ratio = total / maxRouteScore(route);
  if (ratio >= 0.78 && landingGrade === "mulus") return "S";
  if (ratio >= 0.66) return "A";
  if (ratio >= 0.5) return "B";
  return "C";
}

// Verdict akhir: baris skor yang menjumlah persis ke total + replay log.
export function computeVerdict(mission, state) {
  const route = mission.route;
  const crashed = state.crashed || (mission.landing && mission.landing.grade === "crash");
  const grade = mission.landing ? mission.landing.grade : "crash";
  const rows = [];
  rows.push({ label: "Ring emas " + mission.ringsPassed + " x 250", value: mission.ringsPassed * 250 });
  const timeBonus = crashed ? 0 : Math.min(800, Math.max(0, Math.round((route.timeLimit - state.time) * 4)));
  rows.push({ label: "Bonus waktu", value: timeBonus });
  rows.push({ label: "Sisa bahan bakar", value: Math.round(state.fuel) * (crashed ? 2 : 6) });
  // Approach grade: tiga komponen terukur (glidepath RMS, alignment,
  // sink) yang jumlahnya persis skor landing (maks 600).
  const approach = gradeApproach({
    glideRms: approachRms(mission.approachTrack),
    align: mission.landing ? mission.landing.align : 0,
    sink: mission.landing ? mission.landing.sink : 0,
    grade,
  });
  mission.approach = approach;
  for (const row of approach.rows) rows.push(row);
  let goalBonus = 0, goalLabel = "Bonus goal";
  if (!crashed) {
    if (route.goal === "paket") { goalBonus = state.damage < 50 ? 300 : 120; goalLabel = "Paket utuh"; }
    if (route.goal === "slalom") { goalBonus = mission.ringsPassed === mission.rings.length ? 300 : 0; goalLabel = "Slalom tuntas"; }
    if (route.goal === "rescue") { goalBonus = mission.rescueDone ? 350 : 0; goalLabel = "Rescue tuntas"; }
    if (route.goal === "recon") { goalBonus = mission.photos * 120; goalLabel = "Foto recon " + mission.photos + " x 120"; }
    if (route.goal === "storm") { goalBonus = mission.stormGateDone ? 300 : 0; goalLabel = "Gerbang badai"; }
    if (route.goal === "malam") { goalBonus = grade === "mulus" ? 350 : 100; goalLabel = "Presisi malam"; }
    if (route.goal === "kargo") { goalBonus = (state.stallEvents === 0 ? 220 : 60) + (state.fuel > 25 ? 160 : 40); goalLabel = "Kargo berat tanpa stall"; }
    if (route.goal === "balap") { goalBonus = mission.ghost && mission.ghost.splitSec !== null ? (mission.ghost.ahead ? 400 : 150) : 0; goalLabel = mission.ghost && mission.ghost.ahead ? "Menang balap ghost" : "Balap ghost"; }
    if (route.goal === "survei") { goalBonus = mission.surveyDone.size * 130; goalLabel = "Survei grid " + mission.surveyDone.size + "/3 x 130"; }
    if (route.goal === "lembah") { goalBonus = Math.max(0, 340 - Math.round(mission.ceilingBreakSec * 6)); goalLabel = "Lembah di bawah plafon"; }
    if (route.goal === "formasi") { goalBonus = Math.min(350, Math.round(mission.formationSec * 4) + (mission.ringsPassed === mission.rings.length ? 80 : 0)); goalLabel = "Formasi rapat " + Math.round(mission.formationSec) + " dtk"; }
    if (route.goal === "darurat") { goalBonus = (state.fuel > 0 ? 200 : 0) + (grade === "mulus" ? 160 : 60); goalLabel = "Glide darurat hemat"; }
  }
  rows.push({ label: goalLabel, value: goalBonus });
  if (mission.ghost) {
    const db = duelBonus(mission, state, crashed);
    rows.push({ label: db === 300 ? "Bonus duel — menang vs rival" : db === 150 ? "Bonus duel — split di depan" : "Bonus duel rival", value: db });
  }
  rows.push({ label: "Bonus termal " + Math.round(mission.thermalSec) + " dtk di kolom", value: crashed ? 0 : thermalBonus(mission.thermalSec) });
  // Medali: baris skor per medali yang diraih (menjumlah ke total).
  const medals = missionMedals(mission, state, crashed);
  for (const medal of medals) rows.push({ label: "Medali: " + medal.name, value: medal.value });
  rows.push({ label: "Penalti kerusakan", value: -Math.round(state.damage) * 7 });
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  const gradeLetter = gradeLetterFor(total, route, crashed, grade);

  const log = [];
  log.push("Lepas landas dari " + getIsland(route.from).name + " dengan " + state.aircraftName);
  // Replay ringkas 10 baris: event terakhir yang relevan (ring/gust/split)
  // diprioritaskan supaya baris touchdown + grade tidak pernah terpotong.
  const keyEvents = mission.events.filter((ev) => !ev.startsWith("Ring ") || ev.includes("/" + mission.rings.length));
  const ringEvents = mission.events.filter((ev) => ev.startsWith("Ring "));
  const thermalEvent = mission.events.find((ev) => ev.startsWith("Termal "));
  const otherKey = keyEvents.filter((ev) => !ev.startsWith("Ring ") && ev !== thermalEvent).slice(-1);
  const shownEvents = [...ringEvents.slice(0, 3), ...(thermalEvent ? [thermalEvent] : []), ...otherKey];
  for (const ev of shownEvents) log.push(ev);
  if (mission.landing) {
    log.push("Final approach " + getIsland(route.to).name + ", crosswind " + mission.landing.crosswind + " kt");
    log.push(approachReplayLine(approach));
    if (grade === "mulus") log.push("Pesawat berhenti rapi di landasan, paket diserahkan ke menara");
    else if (grade === "keras") log.push("Pesawat berhenti dengan roda bengkok, kru darat memeriksa badan");
    else log.push("Badan pesawat ringsek di ujung landasan, kru darat mengevakuasi kokpit");
  } else {
    log.push("Pesawat kehilangan daya angkat sebelum mencapai landasan");
    log.push("Bangkai pesawat ditemukan di perairan dangkal dekat pulau");
  }
  if (medals.length) log.push("Medali diraih: " + medals.map((m) => m.name).join(", "));
  log.push("Grade akhir " + gradeLetter + " (par " + formatParTime(route.parTime) + ")");
  return { rows, total, log, grade, crashed, routeName: route.name, gradeLetter, parTime: route.parTime, approach, duel: duelState(mission, state), thermalSec: Math.round(mission.thermalSec), medals, terrainWarnSec: Math.round(mission.terrainWarnSec * 10) / 10 };
}

export function formatParTime(sec) {
  const s = Math.round(sec);
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

// Mesin batuk rute darurat: thrust turun berkala (deterministik per waktu).
export function sputterThrust(timeSec) {
  const phase = timeSec % 31;
  return phase > 25 && phase < 28 ? 0.62 : 1;
}

// Simulasi penuh satu misi dengan autopilot (untuk test + staging screenshot).
export function simulateMission(route, aircraft, mode) {
  const from = getIsland(route.from), dest = getIsland(route.to);
  const state = createFlightState(from, aircraft, route.cargoKg || 0);
  state.aircraftName = aircraft.name;
  if (route.goal === "darurat") { state.fuel = 80; state.fuelBurnMult = 1.35; }
  const mission = createMission(route);
  const weather = { wind: route.wind, storms: mission.storms, routeId: route.id, thermals: mission.thermals };
  const dt = 0.1;
  let wasAirborne = false;
  for (let step = 0; step < 4200; step++) {
    const target = missionTarget(mission, state);
    const input = autopilotInput(state, target, dest, mode || "normal", aircraft);
    if (route.goal === "darurat") state.thrustMult = sputterThrust(state.time);
    stepFlight(state, input, aircraft, weather, dt);
    updateMission(mission, state, dt);
    if (state.airborne) wasAirborne = true;
    if (wasAirborne && state.altitude <= 0.5 && state.climbRate <= 0) {
      mission.landing = gradeLanding(state, dest, route.wind);
      // Touchdown keras/crash merusak badan pesawat (koheren dengan verdict).
      if (mission.landing.grade === "crash") { state.crashed = true; state.damage = clamp(state.damage + 55, 0, 100); }
      else if (mission.landing.grade === "keras") { state.landed = true; state.damage = clamp(state.damage + 18, 0, 100); }
      else state.landed = true;
      mission.finished = true;
      break;
    }
    if (state.crashed) { mission.finished = true; break; }
  }
  if (!mission.finished) { mission.finished = true; state.crashed = true; }
  const verdict = computeVerdict(mission, state);
  return { state, mission, verdict };
}

// Daily Route: seed dari tanggal memilih rute + angin hari itu.
export function dailyRoute(dateText) {
  const rng = createRng("daily-" + dateText);
  const base = ROUTES[rng.int(0, ROUTES.length - 1)];
  return {
    ...base,
    id: base.id + "-daily",
    name: "Daily Route — " + base.name,
    wind: { dir: rng.int(0, 359), kt: rng.int(6, 18) },
  };
}

export function routeCatalogOk() {
  const ids = new Set(ROUTES.map((r) => r.id));
  const goals = new Set(ROUTES.map((r) => r.goal));
  const ghostRoutes = ROUTES.filter((r) => r.ghost).length;
  return ROUTES.length === 18 && ids.size === 18 && goals.size === 12 && ghostRoutes === 3;
}

export function routeTags(route) {
  const tags = [];
  tags.push("TERMAL");
  if (route.ghost) tags.push("DUEL");
  if ((route.cargoKg || 0) > 0) tags.push("KARGO " + route.cargoKg);
  if (route.night) tags.push("MALAM");
  if (route.storms > 0) tags.push(route.storms + " BADAI");
  return tags;
}

export function routeHeading(route) {
  const a = getIsland(route.from), b = getIsland(route.to);
  return Math.round(headingTo(a.x, a.y, b.x, b.y));
}

export function clampTimeLeft(route, elapsed) {
  return clamp(route.timeLimit - elapsed, 0, route.timeLimit);
}
