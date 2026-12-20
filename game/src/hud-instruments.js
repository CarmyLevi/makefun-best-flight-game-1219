// hud-instruments.js — HUD instrumen LANGIT SENJA: bar 5 kotak atas
// (ALTITUDE/SPEED/HEADING/FUEL/SKOR + chip WAKTU), panel throttle +
// indikator gust/kargo/termal, panel DUEL head-to-head, chip peringatan
// ber-backing (TERRAIN WARNING/CAUTION, gust, stall), banner misi +
// strip skor ber-backing bar, minimap, dan layar title, Atlas Langit
// (codex terbaca kecil + kartu termal/approach/duel/terrain-medals),
// serta verdict landing dengan baris medali + grade letter S/A/B/C.
// HUD selalu digambar terakhir (z-order atas); banner dinaikkan dari
// tepi bawah supaya strip skor utuh di downscale 768x480.

import { AIRCRAFT, aircraftRatings } from "./aircraft-hangar.js";
import { ROUTES, CHAPTERS, GOAL_TYPES, runningScore, formatParTime, routeTags, duelState } from "./missions-routes.js";
import { effectiveStallSpeed } from "./flight-model.js";
import { approachLive, approachHudLabel } from "./approach-grade.js";
import { thermalLabel } from "./thermals.js";
import { terrainDisplayLabel } from "./terrain-warning.js";
import { LANDMARKS, getIsland } from "./world-archipelago.js";
import { drawArchipelagoMap, drawSkyBackdrop, VIEW_W, VIEW_H } from "./render-sky.js";
import { clamp } from "./random.js";

const FONT = "'Segoe UI', Arial, sans-serif";

function panel(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill || "rgba(12,14,24,0.86)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || 700) + " " + size + "px " + FONT;
  ctx.textAlign = align || "left";
  ctx.fillStyle = color || "#ffffff";
  ctx.fillText(str, x, y);
}

function outlinedText(ctx, str, x, y, size, color, align) {
  ctx.font = "800 " + size + "px " + FONT;
  ctx.textAlign = align || "center";
  ctx.lineWidth = Math.max(3, size / 6);
  ctx.strokeStyle = "rgba(8,8,18,0.9)";
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

export function hudValues(view) {
  const { state, mission } = view;
  return {
    altitude: Math.round(state.altitude),
    speed: Math.round(state.speed),
    heading: Math.round(state.heading) % 360,
    fuel: Math.round(state.fuel),
    timeLeft: Math.max(0, mission.route.timeLimit - state.time),
    score: runningScore(mission, state),
  };
}

export function drawHudTopBar(ctx, view) {
  const v = hudValues(view);
  // 5 kotak besar: ALTITUDE / SPEED / HEADING / FUEL / SKOR.
  // Countdown tampil sebagai chip WAKTU besar di baris kedua.
  const boxes = [
    { label: "ALTITUDE", value: v.altitude + " m" },
    { label: "SPEED", value: v.speed + " kt" },
    { label: "HEADING", value: String(v.heading).padStart(3, "0") + "°" },
    { label: "FUEL", value: v.fuel + "%" },
    { label: "SKOR", value: String(v.score) },
  ];
  boxes.forEach((box, i) => {
    const x = 14 + i * 253, y = 12, w = 241, h = 110;
    panel(ctx, x, y, w, h);
    text(ctx, box.label, x + w / 2, y + 34, 24, "#ffd166", "center", 800);
    text(ctx, box.value, x + w / 2, y + 90, 46, box.label === "SKOR" ? "#ffd166" : "#ffffff", "center", 800);
    if (box.label === "FUEL") {
      ctx.fillStyle = "#2a3049";
      ctx.fillRect(x + 18, y + 98, w - 36, 7);
      ctx.fillStyle = v.fuel < 20 ? "#ff6b6b" : "#8be28b";
      ctx.fillRect(x + 18, y + 98, (w - 36) * clamp(v.fuel / 100, 0, 1), 7);
    }
  });
  // Baris kedua kiri: throttle + flaps + gust + kargo/stall + termal.
  const { state, mission } = view;
  panel(ctx, 14, 132, 470, 110);
  text(ctx, "THROTTLE", 28, 158, 19, "#ffd166", "left", 800);
  ctx.fillStyle = "#2a3049";
  ctx.fillRect(28, 166, 190, 14);
  ctx.fillStyle = "#ffb347";
  ctx.fillRect(28, 166, 190 * clamp(state.throttle, 0, 1), 14);
  text(ctx, state.flaps ? "FLAPS ON" : "FLAPS OFF", 232, 158, 19, state.flaps ? "#8be28b" : "#9aa4c0", "left", 800);
  const windLine = state.gustActive
    ? "GUST " + Math.round(state.gustKt) + " kt " + (state.gustSide > 0 ? "→ kanan" : "← kiri") + "!"
    : state.boost ? "BOOST!" : "Angin " + mission.route.wind.kt + " kt";
  text(ctx, windLine, 232, 182, 19, state.gustActive ? "#ffcf6b" : state.boost ? "#ffb347" : "#cdd6f4", "left", 800);
  const stallNow = view.aircraft ? effectiveStallSpeed(state, view.aircraft) : 0;
  let thirdLine = "STALL " + stallNow + " kt";
  if ((state.cargoKg || 0) > 0) thirdLine = "KARGO " + state.cargoKg + " kg · STALL " + stallNow + " kt";
  text(ctx, thirdLine, 28, 206, 19, "#ffd98a", "left", 800);
  const thLine = state.thermalActive ? thermalLabel({ lift: state.thermalLift, column: true }) + " — lift naik!" : "TERMAL — cari kolom cyan";
  text(ctx, thLine, 28, 232, 19, state.thermalActive ? "#7dd3fc" : "#9aa4c0", "left", 800);
  // Chip countdown besar di tengah baris kedua.
  panel(ctx, 496, 132, 204, 110);
  text(ctx, "WAKTU", 598, 162, 20, "#ffd166", "center", 800);
  text(ctx, formatClock(v.timeLeft), 598, 208, 40, v.timeLeft < 30 ? "#ff6b6b" : "#ffffff", "center", 800);
  text(ctx, "countdown misi", 598, 232, 15, "#9aa4c0", "center", 700);
  drawDuelPanel(ctx, view);
}

// Panel DUEL head-to-head: kamu vs rival ghost — ring selesai, skor,
// dan split detik, besar dan terbaca di cover/downscale.
export function drawDuelPanel(ctx, view) {
  const { state, mission } = view;
  const duel = duelState(mission, state);
  const x = 712, y = 132, w = 554, h = 110;
  panel(ctx, x, y, w, h, "rgba(16,20,38,0.94)");
  if (!duel) {
    text(ctx, "DUEL RIVAL", x + 16, y + 32, 20, "#ffd166", "left", 800);
    text(ctx, "Rute ini tanpa rival ghost", x + 16, y + 66, 19, "#cdd6f4", "left", 700);
    return;
  }
  const splitTxt = duel.splitSec === null ? "split —" : duel.splitSec < 0 ? "split " + duel.splitSec + "s DI DEPAN" : "split +" + duel.splitSec + "s DI BELAKANG";
  text(ctx, "DUEL vs " + (view.rivalName || "Sriti Turbo"), x + 16, y + 30, 20, "#ffd166", "left", 800);
  text(ctx, splitTxt, x + w - 16, y + 30, 19, duel.playerAhead ? "#8be28b" : "#ffcf6b", "right", 800);
  text(ctx, "KAMU  ring " + duel.playerRings + "/" + duel.totalRings + " · skor " + duel.playerScore, x + 16, y + 66, 23, "#ffffff", "left", 800);
  text(ctx, "RIVAL ring " + duel.rivalRings + "/" + duel.totalRings + " · skor " + duel.rivalScore, x + 16, y + 98, 23, "#cfe0ff", "left", 800);
}

// Peringatan sebagai chip ber-backing di tengah frame (terbaca di
// downscale): TERRAIN WARNING/CAUTION paling atas, lalu gust/stall/
// overspeed/fuel/damage. Maksimum 3 chip supaya frame tidak ramai.
export function drawWarnings(ctx, view) {
  const { state, mission } = view;
  const msgs = [];
  const terrainLabel = terrainDisplayLabel(state, mission);
  if (terrainLabel) {
    const isWarning = state.terrainLevel === "warning";
    msgs.push({ t: "⚠ " + terrainLabel, c: isWarning ? "#ffffff" : "#ffd98a", fill: isWarning ? "rgba(120,18,18,0.92)" : "rgba(96,62,8,0.92)", border: isWarning ? "#ff6b6b" : "#ffb347" });
  }
  if (state.gustActive) msgs.push({ t: "GUST " + Math.round(state.gustKt) + " kt! Koreksi roll " + (state.gustSide > 0 ? "ke kiri" : "ke kanan"), c: "#ffcf6b" });
  if (state.stalling) msgs.push({ t: "STALL! Turunkan hidung, tambah throttle", c: "#ff8a8a" });
  if (state.overspeed) msgs.push({ t: "OVERSPEED! Kurangi throttle", c: "#ffb347" });
  if (state.fuel < 18 && state.fuel > 0) msgs.push({ t: "BAHAN BAKAR RENDAH", c: "#ffb347" });
  if (state.fuel <= 0) msgs.push({ t: "MESIN MATI — meluncur ke runway!", c: "#ff8a8a" });
  if (state.damage > 55) msgs.push({ t: "KERUSAKAN BERAT " + Math.round(state.damage) + "%", c: "#ff8a8a" });
  msgs.slice(0, 3).forEach((m, i) => {
    const blink = state.stalling && Math.sin(state.time * 9) < -0.2;
    if (blink && m.t.startsWith("STALL")) return;
    ctx.font = "800 23px " + FONT;
    const w = Math.min(740, ctx.measureText(m.t).width + 44);
    // Chip di sisi kanan frame (di bawah panel DUEL) supaya tidak
    // menimpa backing label RING BERIKUTNYA di kiri-atas ring.
    const cx = 880;
    const x = clamp(cx - w / 2, 16, VIEW_W - w - 16), y = 292 + i * 48, h = 40;
    ctx.fillStyle = m.fill || "rgba(10,12,24,0.88)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = m.border || "#ffd166"; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    text(ctx, m.t, x + w / 2, y + 29, 23, m.c, "center", 800);
  });
}

// Indikator approach saat final: glidepath/alignment/sink langsung,
// panel besar di atas banner misi supaya pilot bisa mengoreksi.
export function drawApproachIndicator(ctx, view) {
  const { state, mission } = view;
  if (!state.airborne || mission.nextRing < mission.rings.length) return;
  const live = approachLive(state, getIsland(mission.route.to));
  const x = 340, y = 572, w = 600, h = 52;
  panel(ctx, x, y, w, h, "rgba(10,16,30,0.94)");
  const color = live.onGlide && live.aligned ? "#8be28b" : "#ffcf6b";
  text(ctx, approachHudLabel(live), x + w / 2, y + 35, 21, color, "center", 800);
}

export function objectiveText(view) {
  const { mission, state } = view;
  const ring = mission.rings[mission.nextRing];
  const dest = getIsland(mission.route.to).name;
  const goal = mission.route.goal;
  if (ring) {
    if (ring.kind === "rescue") return "Objective: turun ke ring rescue rendah, angkat korban";
    if (ring.kind === "foto") return "Objective: lewati ring foto di landmark";
    if (ring.kind === "gerbang-badai") return "Objective: tembus gerbang ring di tepi sel badai";
    if (goal === "kargo") return "Objective: kargo " + (state.cargoKg || 0) + " kg — jaga speed di atas stall, antar ke " + dest;
    if (goal === "balap") return "Objective: kalahkan split ghost di checkpoint " + (mission.nextRing + 1) + "/" + mission.rings.length;
    if (goal === "survei") return "Objective: catat titik survei " + mission.surveyDone.size + "/3, lalu mendarat di " + dest;
    if (goal === "lembah") return "Objective: tetap di bawah plafon 430 m menuju " + dest;
    if (goal === "formasi") return "Objective: ikuti ghost leader rapat-rapat ke kapal karam";
    if (goal === "darurat") return "Objective: mesin batuk — meluncur hemat ke " + dest;
    return "Objective: ring " + (mission.nextRing + 1) + "/" + mission.rings.length + " · mendarat di " + dest;
  }
  return "Objective: final approach — mendarat mulus di " + dest;
}

export function drawMissionBanner(ctx, view) {
  const { mission, state } = view;
  const v = hudValues(view);
  // Banner dinaikkan dari tepi bawah (y 632, dasar 772) supaya strip
  // skor tidak terpotong visual saat downscale; baris skor diberi
  // backing bar emas tersendiri di dalam banner.
  const x = 262, y = 632, w = 756, h = 140;
  panel(ctx, x, y, w, h, "rgba(10,12,22,0.92)");
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  text(ctx, objectiveText(view), x + w / 2, y + 32, 22, "#cdd6f4", "center", 700);
  const title = "Rute " + String(mission.route.no).padStart(2, "0") + " — " + mission.route.name;
  text(ctx, title, x + w / 2, y + 72, 33, "#ffffff", "center", 800);
  let scoreLine = "SKOR " + v.score + " · RING SELESAI " + mission.ringsPassed + "/" + mission.rings.length +
    " · DAMAGE " + Math.round(state.damage) + "%";
  if (mission.ghost && mission.ghost.splitSec !== null) {
    scoreLine += mission.ghost.ahead ? " · GHOST " + mission.ghost.splitSec + "s" : " · GHOST +" + mission.ghost.splitSec + "s";
  }
  ctx.fillStyle = "rgba(255,209,102,0.13)";
  ctx.fillRect(x + 18, y + 86, w - 36, 42);
  ctx.strokeStyle = "rgba(255,209,102,0.65)"; ctx.lineWidth = 2;
  ctx.strokeRect(x + 18, y + 86, w - 36, 42);
  text(ctx, scoreLine, x + w / 2, y + 116, 25, "#ffd166", "center", 800);
}

export function drawMinimap(ctx, view) {
  const { state, mission } = view;
  drawArchipelagoMap(ctx, 1058, 556, 208, 204, {
    mission,
    state,
    routeFrom: getIsland(mission.route.from),
    routeTo: getIsland(mission.route.to),
  });
  outlinedText(ctx, "PETA", 1162, 584, 20, "#ffd166", "center");
}

export function drawFlightHud(ctx, view) {
  drawHudTopBar(ctx, view);
  drawWarnings(ctx, view);
  drawApproachIndicator(ctx, view);
  drawMissionBanner(ctx, view);
  drawMinimap(ctx, view);
  if (view.paused) {
    ctx.fillStyle = "rgba(6,8,16,0.55)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    outlinedText(ctx, "PAUSE — tekan P untuk lanjut", 640, 400, 40, "#ffffff", "center");
  }
}

// ---------- Layar title ----------
export function drawTitleScreen(ctx, view) {
  drawSkyBackdrop(ctx, false);
  outlinedText(ctx, "LANGIT SENJA", 640, 118, 86, "#ffd98a", "center");
  text(ctx, "Sky Courier of the Archipelago — kurir udara kepulauan senja", 640, 152, 24, "#ffffff", "center", 700);

  const modes = [
    { name: "CAMPAIGN", desc: "18 rute · 12 goal · 3 bab", key: "tekan 1" },
    { name: "DAILY ROUTE", desc: "rute seed tanggal hari ini", key: "tekan 2" },
    { name: "ENDLESS SKY", desc: "leg tanpa akhir, angin naik", key: "tekan 3" },
  ];
  modes.forEach((mode, i) => {
    const x = 70 + i * 395, y = 182, w = 360, h = 118;
    panel(ctx, x, y, w, h, i === view.modeIndex ? "rgba(80,50,20,0.92)" : "rgba(12,14,24,0.88)");
    text(ctx, mode.name, x + w / 2, y + 46, 31, i === view.modeIndex ? "#ffd166" : "#ffffff", "center", 800);
    text(ctx, mode.desc, x + w / 2, y + 78, 19, "#cdd6f4", "center", 700);
    text(ctx, mode.key + " · klik untuk pilih", x + w / 2, y + 102, 15, "#9aa4c0", "center", 700);
  });

  // Peta kepulauan kiri.
  text(ctx, "PETA KEPULAUAN — 18 RUTE", 70, 338, 22, "#ffd166", "left", 800);
  drawArchipelagoMap(ctx, 70, 352, 560, 330, {
    labels: true,
    routeFrom: getIsland(view.route.from),
    routeTo: getIsland(view.route.to),
    route: true,
  });

  // Hanggar ringkas kanan.
  const hx = 660, hy = 352, hw = 550, hh = 330;
  panel(ctx, hx, hy, hw, hh);
  text(ctx, "HANGGAR — 12 PESAWAT", hx + 18, hy + 34, 22, "#ffd166", "left", 800);
  AIRCRAFT.forEach((plane, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = hx + 18 + col * 272, y = hy + 66 + row * 30;
    const selected = plane.id === view.aircraft.id;
    text(ctx, (selected ? "▶ " : "") + plane.name, x, y, 18, selected ? "#ffd166" : "#ffffff", "left", selected ? 800 : 700);
  });
  const sel = view.aircraft;
  const ratings = aircraftRatings(sel);
  text(ctx, sel.name + " — " + sel.role, hx + 18, hy + 262, 20, "#ffffff", "left", 800);
  const bars = [
    ["SPEED", ratings.speed], ["AGILITY", ratings.agility], ["FUEL", ratings.fuel], ["CARGO", ratings.cargo],
  ];
  bars.forEach((bar, i) => {
    const x = hx + 18 + (i % 2) * 272, y = hy + 282 + Math.floor(i / 2) * 24;
    text(ctx, bar[0], x, y + 5, 14, "#9aa4c0", "left", 800);
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = s < bar[1] ? "#ffd166" : "#333848";
      ctx.fillRect(x + 78 + s * 20, y - 6, 16, 11);
    }
  });

  text(ctx, "Rute berikut: Rute " + String(view.route.no).padStart(2, "0") + " — " + view.route.name +
    " · " + GOAL_TYPES[view.route.goal].name + " · Par " + formatParTime(view.route.parTime), 640, 716, 21, "#ffd98a", "center", 800);
  text(ctx, "W/S throttle · Panah/Mouse steer · Shift boost · F flaps · C kamera · P pause · A Atlas · Enter terbang",
    640, 750, 18, "#cdd6f4", "center", 700);
  text(ctx, "Panah kiri/kanan di hanggar: ganti pesawat (Tab) · 1/2/3 ganti mode", 640, 776, 16, "#9aa4c0", "center", 700);
}

// ---------- Atlas Langit (codex) ----------
// Tipografi diperbesar: tiap kartu rute menampilkan nama rute (17px),
// goal + par time (14px) dan tag GHOST/KARGO/MALAM; kartu pesawat nama
// 19px + rating bar besar; landmark 16px. Terbaca di sel kecil contact sheet.
export function drawAtlasScreen(ctx, view) {
  drawSkyBackdrop(ctx, false);
  outlinedText(ctx, "ATLAS LANGIT", 640, 78, 62, "#ffd98a", "center");
  text(ctx, "Codex kurir: 18 rute · 12 goal · 12 pesawat · 10 landmark — Bab 1 Kurir Fajar · Bab 2 Angin Silang · Bab 3 Malam Badai", 640, 112, 19, "#ffffff", "center", 700);

  // Kartu rute kiri (2 kolom x 9 baris).
  panel(ctx, 30, 132, 500, 462);
  text(ctx, "18 RUTE KURIR", 50, 166, 26, "#ffd166", "left", 800);
  ROUTES.forEach((route, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 50 + col * 250, y = 186 + row * 46;
    const shortName = route.name.replace(" ke Pulau ", " → ").replace(" ke ", " → ")
      .replace("Formasi Rescue Kapal Karam", "Formasi Kapal Karam")
      .replace("Glide Darurat Kurir Terakhir", "Glide Darurat Terakhir")
      .replace("Balap Ghost Karang Dara", "Balap Ghost Dara")
      .replace("Lembah Rendah Badai Luma", "Lembah Rendah Luma");
    text(ctx, String(route.no).padStart(2, "0") + " " + shortName.slice(0, 23), x, y, 15.5, "#ffffff", "left", 800);
    const tags = routeTags(route);
    text(ctx, GOAL_TYPES[route.goal].name + " · Par " + formatParTime(route.parTime), x, y + 18, 13.5, "#ffd98a", "left", 700);
    if (tags.length) text(ctx, tags.join(" · "), x, y + 31, 11.5, "#9aa4c0", "left", 700);
  });

  // Kartu pesawat tengah.
  panel(ctx, 546, 132, 412, 462);
  text(ctx, "12 PESAWAT", 566, 166, 26, "#ffd166", "left", 800);
  AIRCRAFT.forEach((plane, i) => {
    const y = 186 + i * 33;
    const r = aircraftRatings(plane);
    text(ctx, plane.name, 566, y, 18, plane.id === view.aircraft.id ? "#ffd166" : "#ffffff", "left", 800);
    text(ctx, plane.role + " · kargo " + plane.cargo + " kg", 566, y + 16, 12.5, "#9aa4c0", "left", 700);
    const vals = [r.speed, r.agility, r.fuel, r.cargo];
    vals.forEach((v, bi) => {
      const bx = 742 + bi * 54;
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = s < v ? "#ffd166" : "#333848";
        ctx.fillRect(bx + s * 10, y - 11, 8, 11);
      }
    });
  });
  text(ctx, "bar: SPEED · AGILITY · FUEL · CARGO", 566, 580, 13, "#ffd98a", "left", 700);

  // Landmark kanan.
  panel(ctx, 974, 132, 276, 462);
  text(ctx, "10 LANDMARK", 992, 166, 26, "#ffd166", "left", 800);
  LANDMARKS.forEach((lm, i) => {
    const y = 192 + i * 40;
    text(ctx, lm.name, 992, y, 16, "#ffffff", "left", 800);
    text(ctx, getIsland(lm.island).name, 992, y + 17, 13, "#9aa4c0", "left", 700);
  });

  // Kartu sistem: termal, approach grade, duel, terrain+medali — bukti
  // depth codex. Empat kartu judul besar tetap terbaca di 768x480.
  const cards = [
    { title: "TERMAL +2.4–4.6", lines: ["3 kolom lift/rute, bonus maks 150.", "Detik di kolom jadi skor verdict."], color: "#7dd3fc" },
    { title: "APPROACH /600", lines: ["Glidepath RMS + alignment + sink.", "Tiga komponen = skor landing persis."], color: "#8be28b" },
    { title: "DUEL RIVAL", lines: ["Ring + skor + split detik vs ghost.", "Menang duel 300, split depan 150."], color: "#ffd166" },
    { title: "TERRAIN · MEDALS", lines: ["TERRAIN WARNING: clearance di depan.", "Medali: Ring Sempurna +100 · Emas +100."], color: "#ffb347" },
  ];
  cards.forEach((card, i) => {
    const x = 30 + i * 310, y = 606, w = 298, h = 104;
    panel(ctx, x, y, w, h, "rgba(14,18,34,0.95)");
    text(ctx, card.title, x + 14, y + 34, 19, card.color, "left", 800);
    text(ctx, card.lines[0], x + 14, y + 62, 14, "#ffffff", "left", 700);
    text(ctx, card.lines[1], x + 14, y + 86, 14, "#cdd6f4", "left", 700);
  });
  text(ctx, "DUEL = balap rival · KARGO = stall naik · GUST = embusan · TERMAL = lift kolom · TERRAIN = clearance aman", 640, 736, 17, "#ffd98a", "center", 800);
  text(ctx, "Tekan A / Esc untuk kembali", 640, 762, 18, "#cdd6f4", "center", 800);
}

// ---------- Verdict landing ----------
function drawVerdictPanel(ctx, x, y, w, h, verdict, aircraftName) {
  const good = verdict.grade === "mulus";
  const hard = verdict.grade === "keras";
  panel(ctx, x, y, w, h, "rgba(10,12,22,0.94)");
  ctx.fillStyle = good ? "#2f7d4f" : hard ? "#b07a2a" : "#8a2f2f";
  ctx.fillRect(x, y, w, 62);
  const head = good ? "MENDARAT MULUS" : hard ? "MENDARAT KERAS" : "PESAWAT JATUH";
  text(ctx, head, x + w / 2 - 30, y + 41, 30, "#ffffff", "center", 800);
  // Grade letter besar di header: dihitung dari total breakdown yang sama.
  const letter = verdict.gradeLetter || "C";
  ctx.fillStyle = letter === "S" ? "#ffd166" : letter === "A" ? "#8be28b" : letter === "B" ? "#7dd3fc" : "#ff6b6b";
  ctx.beginPath(); ctx.arc(x + w - 52, y + 31, 27, 0, Math.PI * 2); ctx.fill();
  text(ctx, letter, x + w - 52, y + 43, 34, "#14102a", "center", 800);
  text(ctx, verdict.routeName + " · " + aircraftName + " · Par " + formatParTime(verdict.parTime || 0), x + w / 2, y + 90, 17, "#ffd98a", "center", 700);
  let ry = y + 112;
  for (const row of verdict.rows) {
    const isMedal = row.label.startsWith("Medali:");
    text(ctx, (isMedal ? "★ " : "") + row.label, x + 24, ry, 17.5, isMedal ? "#ffd166" : "#cdd6f4", "left", isMedal ? 800 : 700);
    text(ctx, String(row.value), x + w - 24, ry, 17.5, row.value < 0 ? "#ff6b6b" : isMedal ? "#ffd166" : "#ffffff", "right", 800);
    ry += 21;
  }
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 24, ry - 15); ctx.lineTo(x + w - 24, ry - 15); ctx.stroke();
  text(ctx, "TOTAL · GRADE " + letter, x + 24, ry + 8, 26, "#ffd166", "left", 800);
  text(ctx, String(verdict.total), x + w - 24, ry + 8, 32, "#ffd166", "right", 800);
  ry += 34;
  text(ctx, "REPLAY PENERBANGAN", x + 24, ry, 16, "#ffd166", "left", 800);
  ry += 20;
  const shownLog = verdict.log.length <= 11 ? verdict.log : [...verdict.log.slice(0, 10), verdict.log[verdict.log.length - 1]];
  shownLog.forEach((line, i) => {
    text(ctx, (i + 1) + ". " + line, x + 24, ry, 13.5, "#e8ecf8", "left", 600);
    ry += 17;
  });
}

export function drawVerdictScreen(ctx, view) {
  drawSkyBackdrop(ctx, view.night);
  outlinedText(ctx, "HASIL PENERBANGAN", 640, 76, 50, "#ffd98a", "center");
  if (view.verdictPair) {
    drawVerdictPanel(ctx, 36, 96, 592, 648, view.verdictPair.good, view.aircraft.name);
    drawVerdictPanel(ctx, 652, 96, 592, 648, view.verdictPair.bad, view.aircraft.name);
  } else {
    drawVerdictPanel(ctx, 344, 96, 592, 648, view.verdict, view.aircraft.name);
  }
  text(ctx, "Enter: terbang lagi · A: Atlas Langit · Esc: menu utama", 640, 772, 20, "#cdd6f4", "center", 800);
}
