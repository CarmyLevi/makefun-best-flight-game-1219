// shots.js — staging screenshot resmi LANGIT SENJA lewat engine asli:
// autopilot menerbangkan pesawat sungguhan sampai state cover (mid-flight
// menembus ring emas, gust crosswind aktif, kargo 180 kg, split ghost
// rival tampil), lalu verdict dihitung dari dua simulasi nyata
// (landing mulus Rute 07 dan crash Rute 13 mode reckless).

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
  const weather = { wind: route.wind, storms: mission.storms, routeId: route.id };
  const dt = 0.1;
  let coverReady = false;
  for (let step = 0; step < 3000; step++) {
    const target = missionTarget(mission, state);
    let input = autopilotInput(state, target, dest, "normal", aircraft);
    const ring = mission.rings[mission.nextRing];
    if (mission.ringsPassed >= 2 && ring) {
      // Fase konvergensi: pitch agresif + throttle diturunkan supaya
      // altitude selaras ke ring dan ring terproyeksi mengelilingi pesawat.
      input = {
        ...input,
        pitch: Math.max(-0.8, Math.min(0.8, (ring.altitude - state.altitude) / 40)),
        throttleDelta: Math.max(-1, Math.min(1, (0.45 - state.throttle) * 2)),
      };
    }
    stepFlight(state, input, aircraft, weather, dt);
    updateMission(mission, state, dt);
    if (mission.ringsPassed >= 2 && ring) {
      const d = Math.hypot(state.x - ring.x, state.y - ring.y);
      const altDiff = Math.abs(state.altitude - ring.altitude);
      // Jarak maju ghost rival: cover diambil saat rival 330+ unit di
      // depan supaya pesawat rival terlihat di frame (bukan tertutup
      // pesawat pemain), gust aktif, dan ring mengelilingi pesawat.
      const gp = ghostPosition(mission, state.time);
      const hRad = state.heading * Math.PI / 180;
      const ghostFwd = (gp.x - state.x) * Math.sin(hRad) + (gp.y - state.y) * -Math.cos(hRad);
      if (state.gustActive && state.gustKt >= 8 && ghostFwd > 140 && d > 220 && d < 520 && altDiff < 72) { coverReady = true; break; }
      if (state.gustActive && d > 150 && d < 430 && altDiff < 55 && state.time > 100) { coverReady = true; break; }
      if (d > 150 && d < 300 && altDiff < 40 && state.time > 108) { coverReady = true; break; }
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
