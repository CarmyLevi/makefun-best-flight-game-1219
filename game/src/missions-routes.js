// missions-routes.js — 18 rute kurir LANGIT SENJA dalam campaign 3 bab,
// 6 pola goal berlogika penuh (paket, slalom, rescue, recon, storm, malam)
// dan 12 varian parameternya, plus simulasi misi dan verdict skor.
// Modul murni: simulasi yang sama dipakai game, screenshot, dan test.

import { getIsland, headingTo } from "./world-archipelago.js";
import { createFlightState, stepFlight, gradeLanding, autopilotInput } from "./flight-model.js";
import { createRng, clamp } from "./random.js";

export const GOAL_TYPES = {
  paket: { name: "Antar Paket", desc: "Bawa paket utuh, mendarat dengan damage rendah." },
  slalom: { name: "Slalom Ring Emas", desc: "Lewati semua ring berurutan, kejar bonus waktu." },
  rescue: { name: "Rescue di Laut", desc: "Turun ke ring rescue rendah, lalu pulang mendarat." },
  recon: { name: "Foto Recon", desc: "Dekati ring di landmark untuk memotretnya." },
  storm: { name: "Storm Run", desc: "Tembus gerbang ring di tepi sel badai." },
  malam: { name: "Landing Presisi Malam", desc: "Mendarat presisi di landasan berlampu." },
};

export const CHAPTERS = [
  { id: 1, name: "Bab 1 — Kurir Fajar" },
  { id: 2, name: "Bab 2 — Angin Silang" },
  { id: 3, name: "Bab 3 — Malam Badai" },
];

// 18 rute: 6 pola goal x 3 bab. Varian dibedakan angin, ring, badai, malam.
export const ROUTES = [
  { id: "rute-01", no: 1, name: "Paket Perdana ke Pulau Sora", chapter: 1, goal: "paket", from: "awan", to: "sora", rings: 3, timeLimit: 210, wind: { dir: 80, kt: 6 }, storms: 0, night: false },
  { id: "rute-02", no: 2, name: "Slalom Teluk Awan", chapter: 1, goal: "slalom", from: "awan", to: "dara", rings: 5, timeLimit: 200, wind: { dir: 120, kt: 8 }, storms: 0, night: false },
  { id: "rute-03", no: 3, name: "Rescue Perahu Sora", chapter: 1, goal: "rescue", from: "sora", to: "awan", rings: 3, timeLimit: 230, wind: { dir: 60, kt: 9 }, storms: 0, night: false },
  { id: "rute-04", no: 4, name: "Foto Suar Kala", chapter: 1, goal: "recon", from: "dara", to: "kala", rings: 4, timeLimit: 220, wind: { dir: 150, kt: 7 }, storms: 0, night: false },
  { id: "rute-05", no: 5, name: "Gerbang Angin Ombak", chapter: 1, goal: "storm", from: "ombak", to: "tala", rings: 4, timeLimit: 225, wind: { dir: 200, kt: 11 }, storms: 1, night: false },
  { id: "rute-06", no: 6, name: "Senja Terakhir di Tala", chapter: 1, goal: "malam", from: "tala", to: "wira", rings: 3, timeLimit: 215, wind: { dir: 90, kt: 8 }, storms: 0, night: true },
  { id: "rute-07", no: 7, name: "Antar Paket ke Pulau Kala", chapter: 2, goal: "paket", from: "awan", to: "kala", rings: 5, timeLimit: 240, wind: { dir: 140, kt: 12 }, storms: 1, night: false },
  { id: "rute-08", no: 8, name: "Slalom Karang Dara", chapter: 2, goal: "slalom", from: "kala", to: "luma", rings: 6, timeLimit: 215, wind: { dir: 100, kt: 13 }, storms: 0, night: false },
  { id: "rute-09", no: 9, name: "Rescue Nelayan Mira", chapter: 2, goal: "rescue", from: "kala", to: "mira", rings: 4, timeLimit: 240, wind: { dir: 170, kt: 12 }, storms: 1, night: false },
  { id: "rute-10", no: 10, name: "Foto Kawah Mira", chapter: 2, goal: "recon", from: "luma", to: "mira", rings: 5, timeLimit: 230, wind: { dir: 220, kt: 10 }, storms: 0, night: false },
  { id: "rute-11", no: 11, name: "Storm Run Bukit Wira", chapter: 2, goal: "storm", from: "wira", to: "sinta", rings: 5, timeLimit: 235, wind: { dir: 250, kt: 15 }, storms: 2, night: false },
  { id: "rute-12", no: 12, name: "Presisi Malam Sinta", chapter: 2, goal: "malam", from: "sinta", to: "mira", rings: 4, timeLimit: 225, wind: { dir: 110, kt: 11 }, storms: 0, night: true },
  { id: "rute-13", no: 13, name: "Paket Obat ke Pulau Mira", chapter: 3, goal: "paket", from: "sora", to: "mira", rings: 5, timeLimit: 250, wind: { dir: 190, kt: 16 }, storms: 2, night: false },
  { id: "rute-14", no: 14, name: "Slalom Badai Luma", chapter: 3, goal: "slalom", from: "mira", to: "luma", rings: 6, timeLimit: 225, wind: { dir: 160, kt: 17 }, storms: 1, night: false },
  { id: "rute-15", no: 15, name: "Rescue Kapal Karam", chapter: 3, goal: "rescue", from: "ombak", to: "kala", rings: 4, timeLimit: 255, wind: { dir: 230, kt: 15 }, storms: 2, night: false },
  { id: "rute-16", no: 16, name: "Foto Gerbang Sinta", chapter: 3, goal: "recon", from: "wira", to: "sinta", rings: 5, timeLimit: 235, wind: { dir: 130, kt: 14 }, storms: 1, night: false },
  { id: "rute-17", no: 17, name: "Storm Run Tengah Malam", chapter: 3, goal: "storm", from: "kala", to: "wira", rings: 5, timeLimit: 245, wind: { dir: 270, kt: 18 }, storms: 2, night: true },
  { id: "rute-18", no: 18, name: "Kurir Terakhir Senja", chapter: 3, goal: "malam", from: "luma", to: "awan", rings: 5, timeLimit: 260, wind: { dir: 95, kt: 13 }, storms: 1, night: true },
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

export function createMission(route) {
  return {
    route,
    rings: buildRings(route),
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
  };
}

const RING_CAPTURE_DIST = 115;
const RING_CAPTURE_ALT = 130;

// Perbarui progres goal dari posisi pesawat; catat event replay.
export function updateMission(mission, state) {
  mission.elapsed = state.time;
  const ring = mission.rings[mission.nextRing];
  if (ring && state.airborne) {
    const d = Math.hypot(state.x - ring.x, state.y - ring.y);
    if (d < RING_CAPTURE_DIST && Math.abs(state.altitude - ring.altitude) < RING_CAPTURE_ALT) {
      mission.ringsPassed++;
      mission.nextRing++;
      if (ring.kind === "foto") { mission.photos++; mission.events.push("Foto landmark " + mission.photos + " terambil di ring " + (ring.index + 1)); }
      else if (ring.kind === "rescue") { mission.rescueDone = true; mission.events.push("Korban rescue terangkat dari laut"); }
      else if (ring.kind === "gerbang-badai") { mission.stormGateDone = true; mission.events.push("Gerbang badai terlewati di tepi sel badai"); }
      else mission.events.push("Ring " + (ring.index + 1) + "/" + mission.rings.length + " terlewati");
    }
  }
  return mission;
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
  score -= Math.round(state.damage) * 7;
  return Math.max(0, score);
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
  rows.push({ label: grade === "mulus" ? "Touchdown lembut" : grade === "keras" ? "Touchdown keras" : "Touchdown", value: grade === "mulus" ? 600 : grade === "keras" ? 220 : 0 });
  let goalBonus = 0, goalLabel = "Bonus goal";
  if (!crashed) {
    if (route.goal === "paket") { goalBonus = state.damage < 50 ? 300 : 120; goalLabel = "Paket utuh"; }
    if (route.goal === "slalom") { goalBonus = mission.ringsPassed === mission.rings.length ? 300 : 0; goalLabel = "Slalom tuntas"; }
    if (route.goal === "rescue") { goalBonus = mission.rescueDone ? 350 : 0; goalLabel = "Rescue tuntas"; }
    if (route.goal === "recon") { goalBonus = mission.photos * 120; goalLabel = "Foto recon " + mission.photos + " x 120"; }
    if (route.goal === "storm") { goalBonus = mission.stormGateDone ? 300 : 0; goalLabel = "Gerbang badai"; }
    if (route.goal === "malam") { goalBonus = grade === "mulus" ? 350 : 100; goalLabel = "Presisi malam"; }
  }
  rows.push({ label: goalLabel, value: goalBonus });
  rows.push({ label: "Penalti kerusakan", value: -Math.round(state.damage) * 7 });
  const total = rows.reduce((sum, r) => sum + r.value, 0);

  const log = [];
  log.push("Lepas landas dari " + getIsland(route.from).name + " dengan " + state.aircraftName);
  for (const ev of mission.events) log.push(ev);
  if (mission.landing) {
    log.push("Final approach " + getIsland(route.to).name + ", crosswind " + mission.landing.crosswind + " kt");
    log.push("Touchdown: sink " + mission.landing.sink + " m/s, alignment " + mission.landing.align + " derajat");
    if (grade === "mulus") log.push("Pesawat berhenti rapi di landasan, paket diserahkan ke menara");
    else if (grade === "keras") log.push("Pesawat berhenti dengan roda bengkok, kru darat memeriksa badan");
    else log.push("Badan pesawat ringsek di ujung landasan, kru darat mengevakuasi kokpit");
  } else {
    log.push("Pesawat kehilangan daya angkat sebelum mencapai landasan");
    log.push("Bangkai pesawat ditemukan di perairan dangkal dekat pulau");
  }
  return { rows, total, log, grade, crashed, routeName: route.name };
}

// Simulasi penuh satu misi dengan autopilot (untuk test + staging screenshot).
export function simulateMission(route, aircraft, mode) {
  const from = getIsland(route.from), dest = getIsland(route.to);
  const state = createFlightState(from, aircraft);
  state.aircraftName = aircraft.name;
  const mission = createMission(route);
  const weather = { wind: route.wind, storms: mission.storms };
  const dt = 0.1;
  let wasAirborne = false;
  for (let step = 0; step < 4200; step++) {
    const target = missionTarget(mission, state);
    const input = autopilotInput(state, target, dest, mode || "normal", aircraft);
    stepFlight(state, input, aircraft, weather, dt);
    updateMission(mission, state);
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
  return ROUTES.length === 18 && ids.size === 18 && goals.size === 6;
}

export function routeHeading(route) {
  const a = getIsland(route.from), b = getIsland(route.to);
  return Math.round(headingTo(a.x, a.y, b.x, b.y));
}

export function clampTimeLeft(route, elapsed) {
  return clamp(route.timeLimit - elapsed, 0, route.timeLimit);
}
