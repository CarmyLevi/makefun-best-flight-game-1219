// flight-model.js — model terbang LANGIT SENJA: throttle, pitch/roll,
// stall (naik oleh berat kargo), overspeed, bahan bakar, damage, flaps,
// dorongan gust crosswind, peringatan terrain (clearance di depan), dan
// grading landing.
// Modul murni (tanpa DOM) supaya test Node dan autopilot bisa menerbangkan
// pesawat sungguhan langkah demi langkah dengan hasil deterministik.

import { clamp, angleDiff, normalizeHeading } from "./random.js";
import { headingTo, runwayLateral } from "./world-archipelago.js";
import { windVector, crosswindKt, stormAt, turbulenceRoll, gustVector, STORM_DAMAGE_PER_SEC } from "./weather-wind.js";
import { thermalAt } from "./thermals.js";
import { terrainAhead } from "./terrain-warning.js";

export const SPEED_TO_WORLD = 0.55; // knot -> unit dunia per detik
export const MAX_ALTITUDE = 2600;

export function createFlightState(island, aircraft, cargoKg) {
  return {
    x: island.x, y: island.y + 320,
    altitude: 0, heading: island.runwayHeading,
    speed: 0, throttle: 0, pitch: 0, roll: 0,
    climbRate: 0, fuel: 100, damage: 0,
    flaps: false, boost: false, stalling: false, overspeed: false,
    airborne: false, landed: false, crashed: false,
    time: 0, shake: 0,
    aircraftId: aircraft.id,
    cargoKg: cargoKg || 0,
    stallEvents: 0,
    gustActive: false, gustKt: 0, gustSide: 0,
    thermalActive: false, thermalLift: 0, thermalIndex: -1,
    terrainLevel: null, terrainClearance: 9999, terrainIslandName: null,
    fuelBurnMult: 1, thrustMult: 1,
  };
}

// Stall speed efektif: kargo berat menaikkan stall speed (0,04 kt per kg,
// maks +18 kt) dan flaps menurunkannya 14%. Rute kargo terasa berbeda:
// pilot harus menjaga speed lebih tinggi saat final.
export function effectiveStallSpeed(state, aircraft) {
  const cargoPenalty = Math.min(18, (state.cargoKg || 0) * 0.04);
  return Math.round((aircraft.stallSpeed + cargoPenalty) * (state.flaps ? 0.86 : 1) * 10) / 10;
}

// Satu langkah fisika. input: {throttleDelta, pitch, roll, boost, flaps}
// weather: {wind:{dir,kt}, storms:[{x,y,radius}]}
export function stepFlight(state, input, aircraft, weather, dt) {
  if (state.landed || state.crashed) return state;
  state.time += dt;

  state.throttle = clamp(state.throttle + (input.throttleDelta || 0) * dt, 0, 1);
  state.boost = !!input.boost && state.fuel > 0;
  if (typeof input.flaps === "boolean") state.flaps = input.flaps;

  const stallSpeed = effectiveStallSpeed(state, aircraft);
  const wantsPitch = clamp(input.pitch || 0, -1, 1);
  const wasStalling = state.stalling;
  state.stalling = state.airborne && state.speed < stallSpeed && wantsPitch > 0.2;
  if (state.stalling && !wasStalling) state.stallEvents++;
  state.pitch = state.stalling ? -0.35 : wantsPitch;

  // Kecepatan: menuju target throttle, menanjak menguras, flaps menambah drag.
  // Kargo berat + mesin batuk (thrustMult rute darurat) menurunkan target.
  let targetSpeed = 34 + state.throttle * (aircraft.maxSpeed - 34) * (state.thrustMult || 1);
  targetSpeed -= Math.min(14, (state.cargoKg || 0) * 0.03);
  if (state.boost) targetSpeed += 42;
  if (state.flaps) targetSpeed *= 0.82;
  targetSpeed -= state.pitch * 26;
  const accel = targetSpeed > state.speed ? 16 : 22;
  state.speed += clamp(targetSpeed - state.speed, -accel * dt, accel * dt);
  if (state.fuel <= 0) state.speed = Math.max(0, state.speed - 9 * dt);

  state.overspeed = state.speed > aircraft.maxSpeed * 1.07;
  state.shake = state.overspeed ? 1 : (state.stalling ? 0.6 : 0);
  if (state.overspeed) state.damage = clamp(state.damage + 0.7 * dt, 0, 100);

  // Belok: roll memutar heading, lemah di kecepatan sangat rendah.
  const storm = stormAt(weather.storms, state.x, state.y);
  let roll = clamp(input.roll || 0, -1, 1);
  if (storm) roll = clamp(roll + turbulenceRoll(state.time), -1, 1);
  // Gust crosswind event: dorongan menyamping + gangguan roll sesaat.
  const gust = gustVector(weather.routeId || "rute-07", state.time, state.heading);
  state.gustActive = gust.active && state.airborne;
  state.gustKt = state.gustActive ? gust.kt : 0;
  state.gustSide = state.gustActive ? gust.side : 0;
  if (state.gustActive) roll = clamp(roll + gust.side * 0.16, -1, 1);
  state.roll = roll;
  const turnAuthority = clamp(state.speed / 120, 0.3, 1.15);
  state.heading = normalizeHeading(state.heading + roll * aircraft.agility * turnAuthority * dt);

  // Naik/turun: pitch x lift; stall menjatuhkan hidung; flaps menambah lift.
  // Kargo berat mengurangi lift efektif (climb lebih lambat, sink lebih cepat).
  // Kolom termal menambah climb rate sungguhan saat pesawat di dalamnya
  // (lift deterministik per posisi dari thermals.js) — pilot bisa
  // menanjak hemat bahan bakar atau harus melawan lift saat descent.
  const cargoLift = 1 - Math.min(0.22, (state.cargoKg || 0) * 0.0005);
  const lift = clamp(state.speed / 130, 0.25, 1.2) * (state.flaps ? 1.3 : 1) * cargoLift;
  const thermal = state.airborne ? thermalAt(weather.thermals || [], state.x, state.y, state.altitude) : { lift: 0, column: null };
  state.thermalActive = !!thermal.column;
  state.thermalLift = thermal.lift;
  state.thermalIndex = thermal.column ? thermal.column.index : -1;
  if (!state.airborne) {
    state.climbRate = 0;
    if (state.speed > stallSpeed * 1.08 && state.pitch > 0.12) {
      state.airborne = true;
      state.climbRate = state.pitch * aircraft.climb * lift;
    }
  } else if (state.stalling) {
    state.climbRate = -9.5;
  } else {
    state.climbRate = state.pitch * aircraft.climb * lift + thermal.lift;
    if (state.fuel <= 0) state.climbRate = Math.min(state.climbRate, -4 + thermal.lift);
  }
  state.altitude = clamp(state.altitude + state.climbRate * dt, 0, MAX_ALTITUDE);

  // Gerak dunia + dorongan angin + dorongan gust menyamping.
  const rad = state.heading * Math.PI / 180;
  const v = state.speed * SPEED_TO_WORLD;
  const wind = windVector(weather.wind, state.time);
  state.x += (Math.sin(rad) * v + wind.x + (state.gustActive ? gust.x : 0)) * dt;
  state.y += (-Math.cos(rad) * v + wind.y + (state.gustActive ? gust.y : 0)) * dt;
  state.x = clamp(state.x, 60, 7940);
  state.y = clamp(state.y, 60, 7940);

  // Peringatan terrain (GPWS sederhana): clearance terrain tertinggi di
  // depan sepanjang heading; level caution/warning dibaca HUD dan misi
  // (detik warning enroute menentukan medali Terrain Aman).
  const terrain = terrainAhead(state);
  state.terrainLevel = terrain.level;
  state.terrainClearance = terrain.clearance;
  state.terrainIslandName = terrain.island ? terrain.island.name : null;

  // Bahan bakar: throttle kuadrat + boost boros, dihemat fuelEff pesawat.
  // Kargo berat membakar lebih banyak; rute darurat memakai fuelBurnMult.
  const cargoBurn = 1 + Math.min(0.35, (state.cargoKg || 0) * 0.0008);
  const burn = ((0.08 + state.throttle * state.throttle * 0.34 + (state.boost ? 0.85 : 0)) / aircraft.fuelEff)
    * cargoBurn * (state.fuelBurnMult || 1);
  state.fuel = clamp(state.fuel - burn * dt, 0, 100);

  if (storm) state.damage = clamp(state.damage + STORM_DAMAGE_PER_SEC * dt, 0, 100);
  if (state.damage >= 100) state.crashed = true;

  return state;
}

// Nilai touchdown terhadap runway pulau tujuan.
// Mengembalikan {grade: 'mulus'|'keras'|'crash', sink, align, lateral, crosswind, reason}
export function gradeLanding(state, island, wind) {
  const sink = Math.max(0, -state.climbRate);
  const loc = runwayLateral(island, state.x, state.y);
  const alignRaw = Math.abs(angleDiff(state.heading, island.runwayHeading));
  const align = Math.min(alignRaw, Math.abs(alignRaw - 180));
  const cross = Math.abs(crosswindKt(wind, island.runwayHeading));
  const onRunway = Math.abs(loc.along) <= 300 && loc.lateral <= 95;

  let grade, reason;
  if (!onRunway) {
    grade = "crash"; reason = "touchdown di luar landasan";
  } else if (sink <= 2.3 && align <= 9 && state.speed <= 98 && loc.lateral <= 48 && cross <= 16) {
    grade = "mulus"; reason = "touchdown lembut di garis tengah";
  } else if (sink <= 5.6 && align <= 22 && state.speed <= 128 && loc.lateral <= 95) {
    grade = "keras"; reason = "touchdown keras, roda menghantam landasan";
  } else {
    grade = "crash"; reason = "touchdown terlalu keras untuk badan pesawat";
  }
  return { grade, sink: round1(sink), align: round1(align), lateral: Math.round(loc.lateral), crosswind: round1(cross), reason };
}

export function round1(v) { return Math.round(v * 10) / 10; }

// Autopilot deterministik: mengarah ke target {x,y,altitude}, final ke runway.
// mode 'normal' mendarat rapi; mode 'reckless' menukik curam (untuk verdict crash).
export function autopilotInput(state, target, island, mode, aircraft) {
  const dist = Math.hypot(target.x - state.x, target.y - state.y);
  const desired = headingTo(state.x, state.y, target.x, target.y);
  const diff = angleDiff(desired, state.heading);
  // Koreksi gust: autopilot melawan dorongan menyamping seperti pilot.
  const gustCorr = state.gustActive ? -(state.gustSide || 0) * 0.22 : 0;
  const roll = clamp(diff / 22 + gustCorr, -1, 1);

  let targetAlt = target.altitude;
  let throttleDelta = 0;
  let flaps = false;
  let pitch;

  if (!state.airborne) {
    throttleDelta = 1.2;
    pitch = state.speed > 62 ? 0.55 : 0.05;
    return { throttleDelta, pitch, roll: 0, boost: false, flaps: false };
  }

  if (target.final) {
    if (mode === "reckless") {
      targetAlt = -160;
      throttleDelta = state.throttle < 0.85 ? 0.8 : 0;
      pitch = clamp((targetAlt - state.altitude) / 60, -1, 0.2);
      return { throttleDelta, pitch, roll, boost: false, flaps: false };
    }
    // Final sejajar runway: arah landing dikunci sekali saat final mulai,
    // lewat approach fix 1000 unit sebelum threshold, glide ke touchdown.
    if (state.landingHeading === undefined) {
      const toCenter = headingTo(state.x, state.y, island.x, island.y);
      const optA = island.runwayHeading, optB = (island.runwayHeading + 180) % 360;
      let pick = Math.abs(angleDiff(optA, toCenter)) <= Math.abs(angleDiff(optB, toCenter)) ? optA : optB;
      // Approach fix 1500 unit sebelum threshold harus di dalam peta
      // 8000x8000; bila arah pilihan fix-nya di luar peta (pulau tepi
      // seperti Sinta di y=800), pakai arah sebaliknya supaya final
      // tidak mentok di tepi dunia.
      const fixOf = (h) => {
        const r = h * Math.PI / 180;
        return { x: island.x - Math.sin(r) * 1500, y: island.y + Math.cos(r) * 1500 };
      };
      const fixPick = fixOf(pick);
      const fixInMap = fixPick.x > 150 && fixPick.x < 7850 && fixPick.y > 150 && fixPick.y < 7850;
      if (!fixInMap) pick = pick === optA ? optB : optA;
      state.landingHeading = pick;
    }
    const landHeading = state.landingHeading;
    const lr = landHeading * Math.PI / 180;
    const ldx = Math.sin(lr), ldy = -Math.cos(lr);
    const fixX = island.x - ldx * 1500, fixY = island.y - ldy * 1500;
    const distFix = Math.hypot(fixX - state.x, fixY - state.y);
    const touchX = island.x + ldx * 40, touchY = island.y + ldy * 40;
    const distTouch = Math.hypot(touchX - state.x, touchY - state.y);
    const alongTrack = (state.x - touchX) * ldx + (state.y - touchY) * ldy;
    const aligned = Math.abs(angleDiff(landHeading, state.heading)) < 28;
    const passedTouch = alongTrack > 320 && state.altitude > 35;
    let aimX, aimY;
    if ((distFix > 170 && !aligned) || passedTouch) {
      aimX = fixX; aimY = fixY; targetAlt = 200;
      flaps = distTouch < 900;
      throttleDelta = clamp((0.5 - state.throttle) * 2, -1, 1);
    } else {
      // Carrot di sumbu runway 160 unit di depan posisi proyeksi pesawat:
      // steering stabil tanpa singularitas saat melewati titik touchdown.
      // Glidepath berbasis sisa jarak along-track ke titik aim touchdown
      // (along -160, sebelum tengah runway) supaya flare mendarat di runway.
      const relX = state.x - island.x, relY = state.y - island.y;
      const along = relX * ldx + relY * ldy;
      const aimAlong = Math.max(along + 160, -60);
      aimX = island.x + ldx * aimAlong;
      aimY = island.y + ldy * aimAlong;
      const remain = Math.max(0, -220 - along);
      targetAlt = Math.min(230, remain * 0.17);
      flaps = distTouch < 850;
      const wantThrottle = distTouch < 520 ? 0.32 : 0.46;
      throttleDelta = clamp((wantThrottle - state.throttle) * 2, -1, 1);
      const aimDiff = angleDiff(headingTo(state.x, state.y, aimX, aimY), state.heading);
      const finalRoll = clamp(aimDiff / 13 + gustCorr, -1, 1);
      pitch = clamp((targetAlt - state.altitude) / 30, -1, 0.4);
      // Flare: sink target sebanding ketinggian, touchdown lembut.
      // Hanya dekat titik aim; di bawah glidepath lebih awal, pitch glide
      // menaikkan pesawat kembali ke jalur.
      if (state.altitude < 26 && along > -310) {
        const sinkTarget = clamp(state.altitude * 0.62, 0.9, 12);
        const climbRef = (aircraft ? aircraft.climb : 14) * 0.85;
        pitch = clamp(-sinkTarget / climbRef, -0.6, -0.05);
      }
      return { throttleDelta, pitch, roll: finalRoll, boost: false, flaps };
    }
    const aimDiff = angleDiff(headingTo(state.x, state.y, aimX, aimY), state.heading);
    const finalRoll = clamp(aimDiff / 13, -1, 1);
    pitch = clamp((targetAlt - state.altitude) / 45, -0.85, 0.45);
    return { throttleDelta, pitch, roll: finalRoll, boost: false, flaps };
  } else {
    throttleDelta = clamp((0.72 - state.throttle) * 2, -1, 1);
    pitch = clamp((targetAlt - state.altitude) / 110, -0.6, 0.6);
  }
  return { throttleDelta, pitch, roll, boost: false, flaps };
}
