// main.js — pengikat LANGIT SENJA: loop game, input keyboard+mouse,
// layar title/fly/atlas/verdict, mode Campaign/Daily Route/Endless Sky,
// dan mode shot deterministik untuk screenshot resmi (?shot=...&seed=N).
// v3: kolom termal memberi lift sungguhan, approach grade tiga komponen,
// panel duel head-to-head vs rival ghost di HUD.
// Final: peringatan terrain (clearance di depan, chip TERRAIN WARNING/
// CAUTION), medali verdict (Ring Sempurna, Sentuhan Emas, Terrain Aman),
// cover diperbaiki untuk downscale (label ring ber-backing, strip skor
// naik ber-backing bar, label pulau di bawah pulau, ring antrean bernomor).

import { AIRCRAFT, getAircraft } from "./aircraft-hangar.js";
import { ROUTES, getRoute, createMission, missionTarget, updateMission, computeVerdict, dailyRoute, sputterThrust } from "./missions-routes.js";
import { createFlightState, stepFlight, gradeLanding } from "./flight-model.js";
import { getIsland } from "./world-archipelago.js";
import { drawWorld } from "./render-sky.js";
import { drawFlightHud, drawTitleScreen, drawAtlasScreen, drawVerdictScreen } from "./hud-instruments.js";
import { parseShotQuery, renderShot } from "./shots.js";
import { initAudio, updateEngine, playRing, playPhoto, playTouchdown, playStallBeep, playClick } from "./sound-synth.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = 1280;
canvas.height = 800;

const statusEl = document.getElementById("status");
function setStatus(text) { if (statusEl) statusEl.textContent = text; }

// ---- Mode shot: render state deterministik, tandai siap untuk screenshot ----
const shotInfo = parseShotQuery();
if (shotInfo) {
  let frames = 0;
  const drawShot = () => {
    renderShot(ctx, shotInfo);
    frames++;
    if (frames >= 2) {
      window.__shotReady = true;
      setStatus("Shot " + shotInfo.shot + " siap");
    } else {
      requestAnimationFrame(drawShot);
    }
  };
  requestAnimationFrame(drawShot);
} else {
  startGame();
}

function startGame() {
  const game = {
    screen: "title",
    modeIndex: 0, // 0 campaign, 1 daily, 2 endless
    aircraftIndex: 1,
    routeIndex: 6,
    endlessLeg: 0,
    endlessScore: 0,
    camera: "chase",
    paused: false,
    state: null,
    mission: null,
    verdict: null,
    keys: {},
    mouse: { x: 640, y: 400, active: false },
    wasAirborne: false,
    lastRingCount: 0,
    lastPhotoCount: 0,
    warnedStall: false,
  };

  const aircraft = () => AIRCRAFT[game.aircraftIndex];
  const currentRoute = () => {
    if (game.modeIndex === 1) {
      const now = new Date();
      const dateText = now.getFullYear() + "-" + (now.getMonth() + 1) + "-" + now.getDate();
      return dailyRoute(dateText);
    }
    if (game.modeIndex === 2) {
      const base = ROUTES[(game.endlessLeg * 5 + 3) % ROUTES.length];
      return { ...base, id: base.id + "-endless" + game.endlessLeg, name: "Endless Leg " + (game.endlessLeg + 1) + " — " + base.name,
        wind: { dir: (base.wind.dir + game.endlessLeg * 37) % 360, kt: Math.min(24, base.wind.kt + game.endlessLeg) } };
    }
    return ROUTES[game.routeIndex];
  };

  function startFlight() {
    const route = currentRoute();
    const plane = aircraft();
    game.state = createFlightState(getIsland(route.from), plane, route.cargoKg || 0);
    game.state.aircraftName = plane.name;
    if (route.goal === "darurat") { game.state.fuel = 80; game.state.fuelBurnMult = 1.35; }
    game.mission = createMission(route);
    game.verdict = null;
    game.wasAirborne = false;
    game.lastRingCount = 0;
    game.lastPhotoCount = 0;
    game.paused = false;
    game.screen = "fly";
    setStatus("Terbang: " + route.name + " dengan " + plane.name);
  }

  function finishFlight() {
    const route = game.mission.route;
    const dest = getIsland(route.to);
    if (game.state.altitude <= 0.5 && game.wasAirborne) {
      game.mission.landing = gradeLanding(game.state, dest, route.wind);
      if (game.mission.landing.grade === "crash") {
        game.state.crashed = true;
        game.state.damage = Math.min(100, game.state.damage + 55);
      } else {
        game.state.landed = true;
        if (game.mission.landing.grade === "keras") game.state.damage = Math.min(100, game.state.damage + 18);
      }
    }
    game.mission.finished = true;
    game.verdict = computeVerdict(game.mission, game.state);
    playTouchdown(game.verdict.grade);
    updateEngine(0, 0, false);
    if (game.modeIndex === 2 && !game.verdict.crashed) {
      game.endlessScore += game.verdict.total;
      game.endlessLeg++;
    }
    game.screen = "verdict";
    setStatus("Hasil: " + game.verdict.grade + ", total " + game.verdict.total + (game.verdict.medals && game.verdict.medals.length ? ", medali " + game.verdict.medals.map((m) => m.name).join(", ") : ""));
  }

  function readInput(dt) {
    const k = game.keys;
    let throttleDelta = 0;
    if (k["KeyW"]) throttleDelta += 0.9;
    if (k["KeyS"]) throttleDelta -= 0.9;
    let pitch = 0, roll = 0;
    if (k["ArrowUp"]) pitch += 0.85;
    if (k["ArrowDown"]) pitch -= 0.85;
    if (k["ArrowLeft"]) roll -= 0.9;
    if (k["ArrowRight"]) roll += 0.9;
    if (game.mouse.active) {
      const rect = canvas.getBoundingClientRect();
      const mx = (game.mouse.x / rect.width) * 1280;
      const my = (game.mouse.y / rect.height) * 800;
      roll += Math.max(-1, Math.min(1, (mx - 640) / 320));
      pitch += Math.max(-1, Math.min(1, (400 - my) / 260));
    }
    return {
      throttleDelta,
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      boost: !!(k["ShiftLeft"] || k["ShiftRight"]),
      flaps: game.state ? game.state.flaps : false,
    };
  }

  function update(dt) {
    if (game.screen !== "fly" || game.paused || !game.state) return;
    const route = game.mission.route;
    const weather = { wind: route.wind, storms: game.mission.storms, routeId: route.id, thermals: game.mission.thermals };
    const input = readInput(dt);
    if (route.goal === "darurat") game.state.thrustMult = sputterThrust(game.state.time);
    stepFlight(game.state, input, aircraft(), weather, dt);
    updateMission(game.mission, game.state, dt);
    if (game.state.airborne) game.wasAirborne = true;
    if (game.mission.ringsPassed > game.lastRingCount) {
      game.lastRingCount = game.mission.ringsPassed;
      playRing();
    }
    if (game.mission.photos > game.lastPhotoCount) {
      game.lastPhotoCount = game.mission.photos;
      playPhoto();
    }
    if (game.state.stalling || game.state.terrainLevel === "warning") playStallBeep(game.state.time);
    updateEngine(game.state.throttle, game.state.speed, game.state.airborne);
    const touched = game.wasAirborne && game.state.altitude <= 0.5 && game.state.climbRate <= 0 && game.state.time > 4;
    if (touched || game.state.crashed || game.state.time > route.timeLimit + 90) finishFlight();
  }

  function render() {
    if (game.screen === "title") {
      drawTitleScreen(ctx, { aircraft: aircraft(), route: currentRoute(), modeIndex: game.modeIndex });
    } else if (game.screen === "atlas") {
      drawAtlasScreen(ctx, { aircraft: aircraft() });
    } else if (game.screen === "verdict") {
      drawVerdictScreen(ctx, { verdict: game.verdict, aircraft: aircraft(), night: game.mission.route.night });
    } else if (game.screen === "fly") {
      const view = {
        state: game.state, mission: game.mission, aircraft: aircraft(),
        camera: game.camera, rivalName: "Sriti Turbo", paused: game.paused,
      };
      drawWorld(ctx, view);
      drawFlightHud(ctx, view);
    }
  }

  let lastTs = 0;
  function loop(ts) {
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.addEventListener("keydown", (e) => {
    initAudio();
    game.keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (e.code === "KeyF" && game.screen === "fly" && game.state) game.state.flaps = !game.state.flaps;
    if (e.code === "KeyC" && game.screen === "fly") game.camera = game.camera === "chase" ? "cockpit" : "chase";
    if (e.code === "KeyP" && game.screen === "fly") game.paused = !game.paused;
    if (e.code === "KeyA") {
      if (game.screen === "atlas") game.screen = game.state ? "fly" : "title";
      else if (game.screen === "title" || game.screen === "verdict") game.screen = "atlas";
    }
    if (game.screen === "title") {
      if (e.code === "Digit1") game.modeIndex = 0;
      if (e.code === "Digit2") game.modeIndex = 1;
      if (e.code === "Digit3") game.modeIndex = 2;
      if (e.code === "Tab") { e.preventDefault(); game.aircraftIndex = (game.aircraftIndex + 1) % AIRCRAFT.length; playClick(); }
      if (e.code === "Enter") startFlight();
    } else if (game.screen === "verdict") {
      if (e.code === "Enter") {
        if (game.modeIndex === 0 && !game.verdict.crashed) game.routeIndex = (game.routeIndex + 1) % ROUTES.length;
        startFlight();
      }
      if (e.code === "Escape") game.screen = "title";
    } else if (game.screen === "atlas" && e.code === "Escape") {
      game.screen = game.state ? "fly" : "title";
    } else if (game.screen === "fly" && e.code === "Escape") {
      game.screen = "title";
      updateEngine(0, 0, false);
    }
  });
  window.addEventListener("keyup", (e) => { game.keys[e.code] = false; });
  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    game.mouse.x = e.clientX - rect.left;
    game.mouse.y = e.clientY - rect.top;
    game.mouse.active = true;
  });
  canvas.addEventListener("mouseleave", () => { game.mouse.active = false; });
  canvas.addEventListener("click", (e) => {
    initAudio();
    if (game.screen !== "title") return;
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * 1280;
    const my = ((e.clientY - rect.top) / rect.height) * 800;
    if (my >= 182 && my <= 300) {
      const idx = Math.floor((mx - 70) / 395);
      if (idx >= 0 && idx <= 2) { game.modeIndex = idx; playClick(); return; }
    }
    if (mx >= 660 && mx <= 1210 && my >= 352 && my <= 682) {
      game.aircraftIndex = (game.aircraftIndex + 1) % AIRCRAFT.length;
      playClick();
      return;
    }
    startFlight();
  });

  // Ekspos ringkas untuk pemeriksaan manual di konsol (tanpa network).
  window.__langitSenja = { game, startFlight, getAircraft, getRoute };
}
