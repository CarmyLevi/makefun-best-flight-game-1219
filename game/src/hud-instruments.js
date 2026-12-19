// hud-instruments.js — HUD instrumen LANGIT SENJA: bar 5 kotak atas
// (ALTITUDE/SPEED/HEADING/FUEL/WAKTU), banner misi + skor, minimap, peringatan,
// dan layar title, Atlas Langit (codex), serta verdict landing.
// HUD selalu digambar terakhir (z-order atas) supaya terbaca di downscale.

import { AIRCRAFT, aircraftRatings } from "./aircraft-hangar.js";
import { ROUTES, CHAPTERS, GOAL_TYPES, runningScore } from "./missions-routes.js";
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
  const boxes = [
    { label: "ALTITUDE", value: v.altitude + " m" },
    { label: "SPEED", value: v.speed + " kt" },
    { label: "HEADING", value: String(v.heading).padStart(3, "0") + "°" },
    { label: "FUEL", value: v.fuel + "%" },
    { label: "WAKTU", value: formatClock(v.timeLeft) },
  ];
  boxes.forEach((box, i) => {
    const x = 14 + i * 253, y = 12, w = 241, h = 104;
    panel(ctx, x, y, w, h);
    text(ctx, box.label, x + w / 2, y + 32, 22, "#ffd166", "center", 800);
    const urgent = box.label === "WAKTU" && v.timeLeft < 30;
    text(ctx, box.value, x + w / 2, y + 84, 42, urgent ? "#ff6b6b" : "#ffffff", "center", 800);
    if (box.label === "FUEL") {
      ctx.fillStyle = "#2a3049";
      ctx.fillRect(x + 18, y + 92, w - 36, 7);
      ctx.fillStyle = v.fuel < 20 ? "#ff6b6b" : "#8be28b";
      ctx.fillRect(x + 18, y + 92, (w - 36) * clamp(v.fuel / 100, 0, 1), 7);
    }
  });
  // Baris kedua: throttle, flaps/boost, angin.
  const { state, mission } = view;
  panel(ctx, 14, 126, 330, 58);
  text(ctx, "THROTTLE", 28, 148, 15, "#ffd166", "left", 800);
  ctx.fillStyle = "#2a3049";
  ctx.fillRect(28, 156, 180, 12);
  ctx.fillStyle = "#ffb347";
  ctx.fillRect(28, 156, 180 * clamp(state.throttle, 0, 1), 12);
  text(ctx, state.flaps ? "FLAPS/GEAR ON" : "FLAPS OFF", 222, 150, 15, state.flaps ? "#8be28b" : "#9aa4c0", "left", 800);
  text(ctx, state.boost ? "BOOST!" : "Angin " + mission.route.wind.kt + " kt", 222, 172, 15, state.boost ? "#ffb347" : "#cdd6f4", "left", 800);
}

export function drawWarnings(ctx, view) {
  const { state } = view;
  const msgs = [];
  if (state.stalling) msgs.push({ t: "STALL! Turunkan hidung, tambah throttle", c: "#ff5252" });
  if (state.overspeed) msgs.push({ t: "OVERSPEED! Kurangi throttle", c: "#ffb347" });
  if (state.fuel < 18 && state.fuel > 0) msgs.push({ t: "BAHAN BAKAR RENDAH", c: "#ffb347" });
  if (state.fuel <= 0) msgs.push({ t: "MESIN MATI — meluncur ke runway!", c: "#ff5252" });
  if (state.damage > 55) msgs.push({ t: "KERUSAKAN BERAT " + Math.round(state.damage) + "%", c: "#ff6b6b" });
  msgs.forEach((m, i) => {
    const blink = state.stalling && Math.sin(state.time * 9) < -0.2;
    if (blink && i === 0) return;
    outlinedText(ctx, m.t, 640, 168 + i * 34, 25, m.c, "center");
  });
}

export function objectiveText(view) {
  const { mission } = view;
  const ring = mission.rings[mission.nextRing];
  const dest = getIsland(mission.route.to).name;
  if (ring) {
    if (ring.kind === "rescue") return "Objective: turun ke ring rescue rendah, angkat korban";
    if (ring.kind === "foto") return "Objective: lewati ring foto di landmark";
    if (ring.kind === "gerbang-badai") return "Objective: tembus gerbang ring di tepi sel badai";
    return "Objective: lewati ring emas " + (mission.nextRing + 1) + "/" + mission.rings.length + ", lalu mendarat di " + dest;
  }
  return "Objective: final approach — mendarat mulus di " + dest;
}

export function drawMissionBanner(ctx, view) {
  const { mission, state } = view;
  const v = hudValues(view);
  const x = 316, y = 664, w = 648, h = 128;
  panel(ctx, x, y, w, h, "rgba(10,12,22,0.9)");
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  text(ctx, objectiveText(view), x + w / 2, y + 30, 19, "#cdd6f4", "center", 700);
  const title = "Rute " + String(mission.route.no).padStart(2, "0") + " — " + mission.route.name;
  text(ctx, title, x + w / 2, y + 68, 30, "#ffffff", "center", 800);
  const scoreLine = "SKOR " + v.score + " · RING " + mission.ringsPassed + "/" + mission.rings.length +
    " · DAMAGE " + Math.round(state.damage) + "%";
  text(ctx, scoreLine, x + w / 2, y + 106, 23, "#ffd166", "center", 800);
}

export function drawMinimap(ctx, view) {
  const { state, mission } = view;
  drawArchipelagoMap(ctx, 1070, 596, 194, 192, {
    mission,
    state,
    routeFrom: getIsland(mission.route.from),
    routeTo: getIsland(mission.route.to),
  });
  outlinedText(ctx, "PETA", 1167, 620, 16, "#ffd166", "center");
}

export function drawFlightHud(ctx, view) {
  drawHudTopBar(ctx, view);
  drawWarnings(ctx, view);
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
    { name: "CAMPAIGN", desc: "18 rute · 3 bab", key: "tekan 1" },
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
    " · " + GOAL_TYPES[view.route.goal].name, 640, 716, 21, "#ffd98a", "center", 800);
  text(ctx, "W/S throttle · Panah/Mouse steer · Shift boost · F flaps · C kamera · P pause · A Atlas · Enter terbang",
    640, 750, 18, "#cdd6f4", "center", 700);
  text(ctx, "Panah kiri/kanan di hanggar: ganti pesawat (Tab) · 1/2/3 ganti mode", 640, 776, 16, "#9aa4c0", "center", 700);
}

// ---------- Atlas Langit (codex) ----------
export function drawAtlasScreen(ctx, view) {
  drawSkyBackdrop(ctx, false);
  outlinedText(ctx, "ATLAS LANGIT", 640, 84, 60, "#ffd98a", "center");
  text(ctx, "Codex kurir: 18 rute · 12 pesawat · 10 landmark — campaign 3 bab", 640, 118, 21, "#ffffff", "center", 700);

  // Slip rute kiri.
  panel(ctx, 36, 140, 470, 560);
  text(ctx, "18 RUTE KURIR", 56, 176, 24, "#ffd166", "left", 800);
  ROUTES.forEach((route, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 56 + col * 232, y = 206 + row * 52;
    text(ctx, String(route.no).padStart(2, "0") + " " + route.name.replace(" ke Pulau ", " → ").slice(0, 26), x, y, 15, "#ffffff", "left", 700);
    text(ctx, GOAL_TYPES[route.goal].name + " · " + route.rings + " ring", x, y + 19, 13, "#9aa4c0", "left", 700);
  });
  text(ctx, CHAPTERS.map((c) => c.name).join("  ·  "), 56, 684, 13, "#ffd98a", "left", 700);

  // Slip pesawat tengah.
  panel(ctx, 522, 140, 420, 560);
  text(ctx, "12 PESAWAT", 542, 176, 24, "#ffd166", "left", 800);
  AIRCRAFT.forEach((plane, i) => {
    const y = 202 + i * 41;
    const r = aircraftRatings(plane);
    text(ctx, plane.name, 542, y, 17, plane.id === view.aircraft.id ? "#ffd166" : "#ffffff", "left", 800);
    text(ctx, plane.role, 542, y + 17, 12, "#9aa4c0", "left", 700);
    const vals = [r.speed, r.agility, r.fuel, r.cargo];
    vals.forEach((v, bi) => {
      const bx = 726 + bi * 54;
      for (let s = 0; s < 5; s++) {
        ctx.fillStyle = s < v ? "#ffd166" : "#333848";
        ctx.fillRect(bx + s * 9, y - 9, 7, 9);
      }
    });
  });
  text(ctx, "bar: SPEED · AGILITY · FUEL · CARGO", 542, 684, 13, "#ffd98a", "left", 700);

  // Landmark kanan.
  panel(ctx, 958, 140, 286, 560);
  text(ctx, "10 LANDMARK", 978, 176, 24, "#ffd166", "left", 800);
  LANDMARKS.forEach((lm, i) => {
    const y = 208 + i * 47;
    text(ctx, lm.name, 978, y, 15, "#ffffff", "left", 800);
    text(ctx, getIsland(lm.island).name, 978, y + 18, 13, "#9aa4c0", "left", 700);
  });
  text(ctx, "Tekan A / Esc untuk kembali", 640, 756, 19, "#cdd6f4", "center", 800);
}

// ---------- Verdict landing ----------
function drawVerdictPanel(ctx, x, y, w, h, verdict, aircraftName) {
  const good = verdict.grade === "mulus";
  const hard = verdict.grade === "keras";
  panel(ctx, x, y, w, h, "rgba(10,12,22,0.94)");
  ctx.fillStyle = good ? "#2f7d4f" : hard ? "#b07a2a" : "#8a2f2f";
  ctx.fillRect(x, y, w, 62);
  const head = good ? "MENDARAT MULUS" : hard ? "MENDARAT KERAS" : "PESAWAT JATUH";
  text(ctx, head, x + w / 2, y + 41, 30, "#ffffff", "center", 800);
  text(ctx, verdict.routeName + " · " + aircraftName, x + w / 2, y + 90, 17, "#ffd98a", "center", 700);
  let ry = y + 128;
  for (const row of verdict.rows) {
    text(ctx, row.label, x + 24, ry, 20, "#cdd6f4", "left", 700);
    text(ctx, String(row.value), x + w - 24, ry, 20, row.value < 0 ? "#ff6b6b" : "#ffffff", "right", 800);
    ry += 32;
  }
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 24, ry - 22); ctx.lineTo(x + w - 24, ry - 22); ctx.stroke();
  text(ctx, "TOTAL", x + 24, ry + 12, 26, "#ffd166", "left", 800);
  text(ctx, String(verdict.total), x + w - 24, ry + 12, 32, "#ffd166", "right", 800);
  ry += 48;
  text(ctx, "REPLAY PENERBANGAN", x + 24, ry, 16, "#ffd166", "left", 800);
  ry += 26;
  verdict.log.slice(0, 9).forEach((line, i) => {
    text(ctx, (i + 1) + ". " + line, x + 24, ry, 15.5, "#e8ecf8", "left", 600);
    ry += 22;
  });
}

export function drawVerdictScreen(ctx, view) {
  drawSkyBackdrop(ctx, view.night);
  outlinedText(ctx, "HASIL PENERBANGAN", 640, 76, 50, "#ffd98a", "center");
  if (view.verdictPair) {
    drawVerdictPanel(ctx, 36, 104, 592, 600, view.verdictPair.good, view.aircraft.name);
    drawVerdictPanel(ctx, 652, 104, 592, 600, view.verdictPair.bad, view.aircraft.name);
  } else {
    drawVerdictPanel(ctx, 344, 104, 592, 600, view.verdict, view.aircraft.name);
  }
  text(ctx, "Enter: terbang lagi · A: Atlas Langit · Esc: menu utama", 640, 756, 20, "#cdd6f4", "center", 800);
}
