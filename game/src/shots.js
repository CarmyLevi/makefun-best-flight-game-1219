// shots.js — staging screenshot resmi LANGIT SENJA lewat engine asli:
// autopilot menerbangkan pesawat sungguhan sampai state cover (mid-flight
// menembus ring emas, gust crosswind + termal + peringatan terrain
// aktif, kargo 180 kg, split ghost rival tampil), lalu verdict dihitung
// dari dua simulasi nyata (landing mulus Rute 07 ber-medali dan crash
// Rute 13 mode reckless tanpa medali).

import { getAircraft } from "./aircraft-hangar.js";
import { getRoute, createMission, missionTarget, updateMission, simulateMission, ghostPosition } from "./missions-routes.js";
import { createFlightState, stepFlight, autopilotInput } from "./flight-model.js";
import { getIsland } from "./world-archipelago.js";
import { drawWorld } from "./render-sky.js";
import { drawFlightHud, drawTitleScreen, drawAtlasScreen, drawVerdictScreen } from "./hud-instruments.js";

export function parseShotQuery() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get("shot");
  if (!shot) return null;
  return { shot, seed: Number(params.get("seed") || 1) };
}

// Terbang dengan autopilot sampai mendekati ring ke-3 Rute 07 saat gust
// crosswind aktif, lalu banking menembus ring. Kargo 180 kg rute-07 ikut
// terbang (stall speed HUD naik), split ghost tercatat dari ring ke-2.
export function stageCoverState() {
  const route = getRoute("rute-07");
  const aircraft = getAircraft("rajawali-senja");
  const dest = getIsland(route.to);
  const state = createFlightState(getIsland(route.from), aircraft, route.cargoKg || 0);
  state.aircraftName = aircraft.name;
  const mission = createMission(route);
  const weather = { wind: route.wind, storms: mission.storms, routeId: route.id, thermals: mission.thermals };
  const dt = 0.1;
  let coverReady = false;
  for (let step = 0; step < 3000; step++) {
    const target = missionTarget(mission, state);
    let input = autopilotInput(state, target, dest, "normal", aircraft);
    const ring = mission.rings[mission.nextRing];
    if (mission.ringsPassed >= 2 && ring) {
      // Fase konvergensi: pitch agresif + throttle diturunkan supaya
      // altitude selaras ke ring dan ring terproyeksi mengelilingi pesawat.
      // Pitch penuh ke bawah melawan lift termal kolom ring ke-3.
      // Throttle rendah (0,34) membuat ghost rival menjauh ke depan
      // (pace ghost tetap), jadi pesawat rival utuh di dalam frame cover.
      // Flaps menambah lift factor sehingga pitch turun menurunkan
      // pesawat lebih cepat menuju altitude ring.
      input = {
        ...input,
        pitch: Math.max(-1, Math.min(0.8, (ring.altitude - state.altitude) / 25)),
        throttleDelta: Math.max(-1, Math.min(1, (0.34 - state.throttle) * 2)),
        flaps: true,
      };
    }
    stepFlight(state, input, aircraft, weather, dt);
    updateMission(mission, state, dt);
    // Ring dihitung ulang sesudah step: cover wajib tepat di fase
    // RING SELESAI 2/5 menuju RING BERIKUTNYA 3/5 (bukan sesudah ring
    // ke-3 terlewati).
    const ringNow = mission.rings[mission.nextRing];
    if (mission.ringsPassed === 2 && ringNow) {
      const d = Math.hypot(state.x - ringNow.x, state.y - ringNow.y);
      const altDiff = Math.abs(state.altitude - ringNow.altitude);
      // Jarak maju ghost rival: cover diambil saat rival 330+ unit di
      // depan supaya pesawat rival terlihat di frame (bukan tertutup
      // pesawat pemain), gust aktif, dan ring mengelilingi pesawat.
      const gp = ghostPosition(mission, state.time);
      const hRad = state.heading * Math.PI / 180;
      const ghostFwd = (gp.x - state.x) * Math.sin(hRad) + (gp.y - state.y) * -Math.cos(hRad);
      // Cover final: gust + termal + peringatan terrain aktif bersamaan,
      // rival di depan, ring mengelilingi pesawat — bukti gust+kargo+
      // ghost+termal+terrain satu frame. Warning lebih diutamakan
      // daripada caution; fallback lama dipertahankan di bawahnya.
      if (state.gustActive && state.gustKt >= 8 && state.thermalActive && state.terrainLevel === "warning" && ghostFwd > 240 && d > 240 && d < 580 && altDiff < 85) { coverReady = true; break; }
      if (state.gustActive && state.gustKt >= 8 && state.thermalActive && state.terrainLevel && ghostFwd > 240 && d > 240 && d < 580 && altDiff < 85) { coverReady = true; break; }
      if (state.gustActive && state.thermalActive && ghostFwd > 200 && d > 200 && d < 520 && altDiff < 75) { coverReady = true; break; }
      if (state.gustActive && state.gustKt >= 8 && ghostFwd > 200 && d > 200 && d < 520 && altDiff < 80 && state.time > 106) { coverReady = true; break; }
    }
  }
  // Banking menembus ring: roll nyata dari input steer sesaat.
  for (let i = 0; i < 3; i++) {
    stepFlight(state, { throttleDelta: 0, pitch: 0.06, roll: 0.62, boost: false, flaps: false }, aircraft, weather, dt);
    updateMission(mission, state, dt);
  }
  return { state, mission, aircraft, route, coverReady };
}

export function stageVerdictPair() {
  const aircraft = getAircraft("rajawali-senja");
  const good = simulateMission(getRoute("rute-07"), aircraft, "normal");
  const bad = simulateMission(getRoute("rute-13"), aircraft, "reckless");
  return { good: good.verdict, bad: bad.verdict, aircraft };
}

export function renderShot(ctx, shotInfo) {
  const aircraft = getAircraft("rajawali-senja");
  if (shotInfo.shot === "cover") {
    const staged = stageCoverState();
    const view = {
      state: staged.state, mission: staged.mission, aircraft: staged.aircraft,
      camera: "chase", rivalName: "Sriti Turbo", paused: false,
    };
    drawWorld(ctx, view);
    drawFlightHud(ctx, view);
    return { coverState: staged };
  }
  if (shotInfo.shot === "title") {
    drawTitleScreen(ctx, { aircraft, route: getRoute("rute-07"), modeIndex: 0 });
    return {};
  }
  if (shotInfo.shot === "atlas") {
    drawAtlasScreen(ctx, { aircraft });
    return {};
  }
  if (shotInfo.shot === "verdict") {
    const pair = stageVerdictPair();
    drawVerdictScreen(ctx, { verdictPair: pair, aircraft, night: false });
    return { verdictPair: pair };
  }
  return {};
}
