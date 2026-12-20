// render-sky.js — gambar dunia LANGIT SENJA di canvas 1280x800: langit senja,
// laut, pulau + runway, ring emas (antrean ring masa depan bernomor),
// sel badai, kolom termal, rival ghost balapan (posisi ghost sungguhan
// dari pace par rute), pesawat chase-view dan panel cockpit.
// Proyeksi pseudo-3D dari posisi dunia pesawat. Label cover final:
// ring berikutnya di kiri-atas ring ber-backing gelap (tidak menimpa
// pesawat), label pulau di bawah pulau jauh dari jalur rival, spiral
// termal dipertebal — semua terbaca di downscale 768x480.

import { ISLANDS, runwayEnds } from "./world-archipelago.js";
import { clamp, hashSeed } from "./random.js";
import { ghostPosition } from "./missions-routes.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;
const FOCAL = 620;
const CX = 640;

export function project(state, x, y, altitude) {
  const rad = state.heading * Math.PI / 180;
  const fx = Math.sin(rad), fy = -Math.cos(rad);
  const rx = Math.cos(rad), ry = Math.sin(rad);
  const relX = x - state.x, relY = y - state.y;
  const fwd = relX * fx + relY * fy;
  const right = relX * rx + relY * ry;
  if (fwd < 24) return null;
  const horizonY = 432 + state.pitch * 95 + state.roll * 14;
  const sx = CX + (right / fwd) * FOCAL;
  const sy = horizonY + ((state.altitude - altitude) / fwd) * FOCAL * 0.92;
  return { sx, sy, fwd, right, scale: FOCAL / fwd, horizonY };
}

export function drawSkyBackdrop(ctx, night) {
  const sky = ctx.createLinearGradient(0, 0, 0, 470);
  if (night) {
    sky.addColorStop(0, "#0b1026"); sky.addColorStop(0.55, "#1d2447");
    sky.addColorStop(0.85, "#4a2c50"); sky.addColorStop(1, "#8a4a3a");
  } else {
    sky.addColorStop(0, "#2b1b4d"); sky.addColorStop(0.42, "#7a2e5e");
    sky.addColorStop(0.72, "#d95f33"); sky.addColorStop(1, "#ffb347");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, 470);
  const sea = ctx.createLinearGradient(0, 430, 0, VIEW_H);
  if (night) { sea.addColorStop(0, "#16233d"); sea.addColorStop(1, "#0a1424"); }
  else { sea.addColorStop(0, "#2e6f8e"); sea.addColorStop(0.35, "#1d4a6e"); sea.addColorStop(1, "#122c48"); }
  ctx.fillStyle = sea;
  ctx.fillRect(0, 430, VIEW_W, VIEW_H - 430);
}

function drawSunAndClouds(ctx, state, night) {
  const horizonY = 432 + state.pitch * 95;
  // Matahari rendah di barat (bearing 262), selalu di bawah bar HUD (y>150).
  let sunDiff = ((262 - state.heading + 540) % 360) - 180;
  const sunX = CX + Math.tan(sunDiff * Math.PI / 180) * FOCAL;
  if (Math.abs(sunDiff) < 80 && sunX > -120 && sunX < VIEW_W + 120) {
    const sunY = Math.max(185, horizonY - 58);
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    glow.addColorStop(0, night ? "rgba(255,190,120,0.5)" : "rgba(255,210,110,0.85)");
    glow.addColorStop(1, "rgba(255,160,60,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sunX, sunY, 150, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = night ? "#e8a06a" : "#ffd98a";
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
    // Pantulan matahari di laut.
    ctx.fillStyle = "rgba(255,190,100,0.20)";
    for (let i = 0; i < 9; i++) {
      const y = horizonY + 16 + i * 26;
      const w = 40 + i * 22 + Math.sin(state.time * 2 + i * 1.7) * 12;
      ctx.fillRect(sunX - w / 2, y, w, 5);
    }
  }
  // Awan senja deterministik dari heading (parallax sederhana).
  ctx.fillStyle = night ? "rgba(60,60,100,0.55)" : "rgba(255,170,140,0.5)";
  for (let i = 0; i < 7; i++) {
    const seed = hashSeed("cloud" + i);
    const baseX = ((seed % 1600) - state.heading * 2.2 % 1600 + 1600) % 1600 - 160;
    const y = 175 + (seed % 130);
    const w = 90 + (seed % 120);
    ctx.beginPath();
    ctx.ellipse(baseX, y, w, 13 + (seed % 9), 0, 0, Math.PI * 2);
    ctx.ellipse(baseX + w * 0.5, y + 5, w * 0.6, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (night) {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (let i = 0; i < 46; i++) {
      const seed = hashSeed("star" + i);
      ctx.fillRect(seed % VIEW_W, 140 + (seed % 220), 2, 2);
    }
  }
}

function drawSeaDetail(ctx, state) {
  const horizonY = 432 + state.pitch * 95;
  ctx.strokeStyle = "rgba(160,220,255,0.16)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const y = horizonY + 30 + i * 30;
    const off = Math.sin(state.time * 1.4 + i * 2.3) * 18;
    ctx.beginPath();
    for (let x = -40; x < VIEW_W + 40; x += 90) {
      ctx.moveTo(x + off, y);
      ctx.lineTo(x + off + 44, y);
    }
    ctx.stroke();
  }
}

function islandScreenPoints(state, island) {
  const c = project(state, island.x, island.y, 0);
  if (!c) return null;
  const w = island.radius * 2 * c.scale * 0.55;
  return { c, w, h: w * 0.3 };
}

function drawIsland(ctx, state, island, isDest, night) {
  const p = islandScreenPoints(state, island);
  if (!p || p.c.sx < -500 || p.c.sx > VIEW_W + 500) return;
  const { c, w, h } = p;
  // Pasir + daratan hijau + bukit.
  ctx.fillStyle = night ? "#8a7a52" : "#e8c98a";
  ctx.beginPath(); ctx.ellipse(c.sx, c.sy, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = night ? "#2c4a34" : "#4a7c4f";
  ctx.beginPath(); ctx.ellipse(c.sx, c.sy - h * 0.1, w * 0.42, h * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = night ? "#223c2a" : "#3a6340";
  ctx.beginPath();
  ctx.ellipse(c.sx - w * 0.14, c.sy - h * 0.34, w * 0.2 * island.hill + 12, h * 0.3 * island.hill + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pohon deterministik.
  ctx.fillStyle = night ? "#1d3324" : "#2f5a34";
  const rngSeed = hashSeed(island.id);
  for (let i = 0; i < 7; i++) {
    const tx = c.sx + (((rngSeed >> (i * 3)) % 100) / 100 - 0.5) * w * 0.7;
    const ty = c.sy - h * 0.12 + (((rngSeed >> (i * 2 + 1)) % 40) / 100) * h * 0.3;
    const tr = Math.max(2, w * 0.018);
    ctx.beginPath(); ctx.arc(tx, ty, tr, 0, Math.PI * 2); ctx.fill();
  }
  drawRunway(ctx, state, island, isDest, night);
  // Label pulau digambar terpisah paling akhir (drawIslandLabels)
  // supaya tidak tertutup rival, panah termal, atau HUD.
}

function drawRunway(ctx, state, island, isDest, night) {
  const r = runwayEnds(island);
  const a = project(state, r.ax, r.ay, 0);
  const b = project(state, r.bx, r.by, 0);
  if (!a || !b) return;
  const perpX = -r.dy, perpY = r.dx;
  const halfW = 26;
  const corners = [
    project(state, r.ax + perpX * halfW, r.ay + perpY * halfW, 0),
    project(state, r.ax - perpX * halfW, r.ay - perpY * halfW, 0),
    project(state, r.bx - perpX * halfW, r.by - perpY * halfW, 0),
    project(state, r.bx + perpX * halfW, r.by + perpY * halfW, 0),
  ];
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = isDest ? "#454b5c" : "#3a3f4a";
  ctx.beginPath();
  ctx.moveTo(corners[0].sx, corners[0].sy);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].sx, corners[i].sy);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = isDest ? "#ffd166" : "rgba(255,255,255,0.5)";
  ctx.lineWidth = isDest ? 3 : 1.5;
  ctx.stroke();
  // Garis tengah putus-putus.
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1.5, a.scale * 2.2);
  ctx.setLineDash([10, 9]);
  ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
  ctx.setLineDash([]);
  if (night || isDest) {
    ctx.fillStyle = "#ffd166";
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const lx = r.ax + (r.bx - r.ax) * t, ly = r.ay + (r.by - r.ay) * t;
      for (const side of [1, -1]) {
        const p = project(state, lx + perpX * halfW * side, ly + perpY * halfW * side, 0);
        if (p) { ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(1.6, p.scale * 2), 0, Math.PI * 2); ctx.fill(); }
      }
    }
  }
}

function drawRing(ctx, state, ring, status, label) {
  const p = project(state, ring.x, ring.y, ring.altitude);
  if (!p) return;
  const r = clamp(45 * p.scale, 7, 340);
  if (p.sx < -360 || p.sx > VIEW_W + 360 || p.sy < -200 || p.sy > VIEW_H + 200) return;
  const isNext = status === "next";
  const isFuture = status === "future";
  ctx.save();
  if (isNext) { ctx.shadowColor = "#ffd166"; ctx.shadowBlur = 26; }
  // Ring masa depan: opacity diturunkan supaya terbaca sebagai antrean
  // ring di kejauhan, bukan coretan — nomor ring di badge kecil di
  // puncak ring menegaskan urutannya.
  ctx.strokeStyle = status === "passed" ? "rgba(120,230,160,0.55)" : isNext ? "#ffd166" : "rgba(255,190,80,0.42)";
  ctx.lineWidth = clamp(r * (isFuture ? 0.1 : 0.15), 3, 22);
  ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = isFuture ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.85)";
  ctx.lineWidth = clamp(r * 0.045, 1.2, 6);
  ctx.beginPath(); ctx.arc(p.sx, p.sy, r * 0.86, 0, Math.PI * 2); ctx.stroke();
  if (isFuture && r > 20) {
    // Badge nomor di diagonal kanan-bawah ring: bebas dari chip
    // peringatan HUD di atas dan panah termal di tengah.
    const badgeR = clamp(r * 0.24, 11, 22);
    const bx = p.sx + r * 0.72, by = p.sy + r * 0.72;
    ctx.fillStyle = "rgba(10,12,24,0.88)";
    ctx.beginPath(); ctx.arc(bx, by, badgeR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,209,102,0.8)"; ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = "800 " + Math.round(badgeR * 1.05) + "px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd166";
    ctx.fillText(String(ring.index + 1), bx, by + badgeR * 0.38);
  }
  if (ring.kind === "rescue") {
    ctx.fillStyle = "#ff6b6b";
    ctx.beginPath(); ctx.arc(p.sx, p.sy + r * 0.55, clamp(r * 0.12, 3, 16), 0, Math.PI * 2); ctx.fill();
  }
  if (isNext && label) {
    ctx.font = "800 30px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 7; ctx.strokeStyle = "rgba(10,10,20,0.9)";
    ctx.strokeText(label, p.sx - r * 0.28, p.sy - r - 14);
    ctx.fillStyle = "#ffd166";
    ctx.fillText(label, p.sx - r * 0.28, p.sy - r - 14);
  }
  ctx.restore();
}

// Kolom termal: spiral cincin cyan naik dari permukaan + label TERMAL
// besar. Cincin beranimasi dari waktu misi (deterministik per t).
function drawThermalColumn(ctx, state, col) {
  const base = project(state, col.x, col.y, 0);
  if (!base || base.sx < -420 || base.sx > VIEW_W + 420) return;
  const w = clamp(col.radius * base.scale * 1.05, 36, 460);
  ctx.save();
  // Spiral kolom dipertebal + cincin ganda supaya kolom terbaca di
  // downscale 768 (label TERMAL tidak diubah).
  for (let i = 0; i < 5; i++) {
    const p = project(state, col.x, col.y, 130 + i * 170);
    if (!p) continue;
    const rw = w * (1 - i * 0.1);
    const alpha = 0.78 - i * 0.1;
    ctx.strokeStyle = "rgba(125,211,252," + alpha + ")";
    ctx.lineWidth = clamp(rw * 0.085, 4, 15);
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, rw, rw * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(224,242,254," + (alpha * 0.55) + ")";
    ctx.lineWidth = clamp(rw * 0.035, 2, 6);
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, rw * 0.8, rw * 0.17, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Panah naik di tengah kolom.
  const mid = project(state, col.x, col.y, 470);
  if (mid) {
    ctx.fillStyle = "rgba(125,211,252,0.85)";
    const aw = clamp(w * 0.16, 8, 44);
    ctx.beginPath();
    ctx.moveTo(mid.sx, mid.sy - aw * 1.5);
    ctx.lineTo(mid.sx - aw, mid.sy);
    ctx.lineTo(mid.sx - aw * 0.35, mid.sy);
    ctx.lineTo(mid.sx - aw * 0.35, mid.sy + aw * 1.2);
    ctx.lineTo(mid.sx + aw * 0.35, mid.sy + aw * 1.2);
    ctx.lineTo(mid.sx + aw * 0.35, mid.sy);
    ctx.lineTo(mid.sx + aw, mid.sy);
    ctx.closePath(); ctx.fill();
  }
  if (base.fwd < 3000) {
    const top = project(state, col.x, col.y, 720);
    if (top && top.sy > 258) {
      ctx.font = "800 27px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 6; ctx.strokeStyle = "rgba(10,10,20,0.9)";
      const label = "TERMAL +" + col.lift.toFixed(1);
      // Label dijaga di celah antara bar HUD (berakhir y242) dan chip
      // peringatan (mulai y292) supaya tidak tertutup keduanya.
      const labelY = clamp(top.sy - 12, 268, 286);
      ctx.strokeText(label, top.sx, labelY);
      ctx.fillStyle = "#7dd3fc";
      ctx.fillText(label, top.sx, labelY);
    }
  }
  ctx.restore();
}

function drawStormCell(ctx, state, cell) {
  const p = project(state, cell.x, cell.y, 500);
  if (!p || p.sx < -420 || p.sx > VIEW_W + 420) return;
  const w = clamp(cell.radius * p.scale * 1.15, 40, 560);
  ctx.fillStyle = "rgba(38,34,56,0.92)";
  for (let i = 0; i < 5; i++) {
    const ox = (i - 2) * w * 0.22;
    const oy = Math.sin(i * 2.1) * w * 0.05;
    ctx.beginPath();
    ctx.ellipse(p.sx + ox, p.sy + oy, w * 0.3, w * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(170,200,255,0.5)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const x = p.sx - w * 0.36 + i * w * 0.1;
    ctx.beginPath(); ctx.moveTo(x, p.sy + w * 0.12); ctx.lineTo(x - 7, p.sy + w * 0.3); ctx.stroke();
  }
  if (Math.sin(state.time * 2.7) > 0.93) {
    ctx.strokeStyle = "#ffe98a"; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy + 8); ctx.lineTo(p.sx - 12, p.sy + w * 0.22); ctx.lineTo(p.sx + 4, p.sy + w * 0.2); ctx.lineTo(p.sx - 8, p.sy + w * 0.4);
    ctx.stroke();
  }
  ctx.font = "800 26px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 6; ctx.strokeStyle = "rgba(10,10,20,0.9)";
  ctx.strokeText("SEL BADAI", p.sx, p.sy - w * 0.2);
  ctx.fillStyle = "#cfd8ff";
  ctx.fillText("SEL BADAI", p.sx, p.sy - w * 0.2);
}

// Bentuk pesawat chase-view (dari belakang-atas), lebar target ~360px.
export function drawPlaneShape(ctx, cx, cy, width, roll, aircraft, opts) {
  const o = opts || {};
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll * 0.55);
  const w = width, h = width * 0.62;
  ctx.globalAlpha = o.alpha !== undefined ? o.alpha : 1;
  // Sayap utama tebal dengan taper.
  ctx.fillStyle = o.ghost ? "#6d86b8" : aircraft.wing;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, h * 0.08);
  ctx.lineTo(-w * 0.13, -h * 0.12);
  ctx.lineTo(w * 0.13, -h * 0.12);
  ctx.lineTo(w * 0.5, h * 0.08);
  ctx.lineTo(w * 0.46, h * 0.24);
  ctx.lineTo(-w * 0.46, h * 0.24);
  ctx.closePath(); ctx.fill();
  // Ujung sayap aksen.
  ctx.fillStyle = o.ghost ? "#c8d6ee" : aircraft.accent;
  ctx.fillRect(-w * 0.5, h * 0.06, w * 0.07, h * 0.13);
  ctx.fillRect(w * 0.43, h * 0.06, w * 0.07, h * 0.13);
  // Badan.
  ctx.fillStyle = o.ghost ? "#8fa8d4" : aircraft.body;
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.115, h * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Strip badan.
  ctx.fillStyle = o.ghost ? "#dbe6f7" : aircraft.accent;
  ctx.fillRect(-w * 0.115, h * 0.05, w * 0.23, h * 0.07);
  // Ekor.
  ctx.fillStyle = o.ghost ? "#9fb4d8" : aircraft.wing;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, h * 0.42); ctx.lineTo(w * 0.2, h * 0.42);
  ctx.lineTo(w * 0.15, h * 0.52); ctx.lineTo(-w * 0.15, h * 0.52);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, h * 0.3); ctx.lineTo(w * 0.045, h * 0.5); ctx.lineTo(-w * 0.045, h * 0.5);
  ctx.closePath(); ctx.fill();
  // Kanopi kokpit menyala.
  const canopy = ctx.createLinearGradient(0, -h * 0.32, 0, -h * 0.05);
  canopy.addColorStop(0, "#bfe8ff"); canopy.addColorStop(1, "#2c5a7c");
  ctx.fillStyle = o.ghost ? "#dbe6f7" : canopy;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.18, w * 0.062, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Blur baling-baling di hidung.
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.5, w * 0.12, h * 0.035, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (o.gear) {
    ctx.fillStyle = "#22242e";
    ctx.beginPath(); ctx.arc(-w * 0.09, h * 0.3, w * 0.028, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.09, h * 0.3, w * 0.028, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Rival ghost: di rute ghost/formasi posisinya dari pace par sungguhan
// (ghostPosition), di rute lain rival terbang formasi di sisi kanan.
// Label menyertakan split time bila ghost race aktif.
function drawRivalGhost(ctx, state, rivalName, mission) {
  let gx, gy, galt, splitLabel = "";
  if (mission && mission.ghost) {
    const gp = ghostPosition(mission, state.time);
    // Lane balap rival digeser 150 unit ke kanan jalur supaya pesawat
    // rival terlihat utuh di frame (tidak tertutup pesawat pemain,
    // tidak menutup label runway pulau tujuan).
    const hRad = state.heading * Math.PI / 180;
    gx = gp.x + Math.cos(hRad) * 150;
    gy = gp.y + Math.sin(hRad) * 150;
    galt = gp.altitude;
    if (mission.ghost.splitSec !== null) {
      splitLabel = mission.ghost.ahead
        ? " · GHOST " + mission.ghost.splitSec + "s"
        : " · GHOST +" + mission.ghost.splitSec + "s";
    }
  } else {
    const rad = state.heading * Math.PI / 180;
    const fx = Math.sin(rad), fy = -Math.cos(rad);
    const rx = Math.cos(rad), ry = Math.sin(rad);
    gx = state.x + fx * 620 + rx * 400;
    gy = state.y + fy * 620 + ry * 400;
    galt = state.altitude + 24;
  }
  const p = project(state, gx, gy, galt);
  if (!p) return;
  const gw = clamp(120 * p.scale * 1.4, 70, 190);
  drawPlaneShape(ctx, p.sx, p.sy, gw, -0.35, null, { ghost: true, alpha: 0.88 });
  return { sx: p.sx, sy: p.sy, label: "RIVAL · " + rivalName + splitLabel };
}

// Label rival digambar sesudah pesawat pemain (z-order atas) supaya
// tidak tertutup hidung/sayap pesawat pemain di cover.
function drawRivalLabel(ctx, rivalInfo) {
  if (!rivalInfo) return;
  ctx.font = "800 24px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 6; ctx.strokeStyle = "rgba(10,10,20,0.9)";
  const lx = clamp(rivalInfo.sx, 240, VIEW_W - 240);
  ctx.strokeText(rivalInfo.label, lx, rivalInfo.sy - 72);
  ctx.fillStyle = "#cfe0ff";
  ctx.fillText(rivalInfo.label, lx, rivalInfo.sy - 72);
}

export function drawWorld(ctx, view) {
  const { state, mission, aircraft, camera } = view;
  const night = mission.route.night;
  drawSkyBackdrop(ctx, night);
  drawSunAndClouds(ctx, state, night);
  drawSeaDetail(ctx, state);

  // Pulau jauh-ke-dekat.
  const sorted = [...ISLANDS]
    .map((island) => ({ island, p: project(state, island.x, island.y, 0) }))
    .filter((e) => e.p)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const e of sorted) drawIsland(ctx, state, e.island, e.island.id === mission.route.to, night);

  for (const cell of mission.storms) drawStormCell(ctx, state, cell);

  for (const col of mission.thermals || []) drawThermalColumn(ctx, state, col);

  mission.rings.forEach((ring, i) => {
    const status = i < mission.nextRing ? "passed" : i === mission.nextRing ? "next" : "future";
    drawRing(ctx, state, ring, status, "");
  });

  const rivalInfo = drawRivalGhost(ctx, state, view.rivalName || "Sriti Turbo", mission);

  if (camera === "cockpit") {
    drawCockpitPanel(ctx, view);
  } else {
    // Bayangan pesawat di laut.
    ctx.fillStyle = "rgba(6,16,30,0.25)";
    ctx.beginPath();
    ctx.ellipse(CX, 712, 120, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    const shakeX = state.shake ? Math.sin(state.time * 41) * 3 * state.shake : 0;
    const shakeY = state.shake ? Math.cos(state.time * 37) * 2.4 * state.shake : 0;
    drawPlaneShape(ctx, CX + shakeX, 548 + shakeY, 368, state.roll, aircraft, { gear: state.flaps });
    if (state.boost) {
      ctx.fillStyle = "rgba(255,190,90,0.55)";
      ctx.beginPath();
      ctx.ellipse(CX + shakeX, 668 + shakeY, 16, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Label ring berikutnya + rival digambar terakhir (di atas pesawat)
  // supaya tidak tertutup hidung pesawat saat menembus ring.
  drawNextRingLabel(ctx, state, mission);
  drawRivalLabel(ctx, rivalInfo);
  drawIslandLabels(ctx, state, mission);
}

// Label semua pulau digambar paling akhir (di atas rival/panah termal)
// di BAWAH pulau di atas laut terbuka, dengan penjagaan zona HUD:
// tidak masuk minimap (1058..1266 x 556..760) dan tidak masuk banner
// misi (296..984 x 632..772) yang digambar sesudah dunia.
function drawIslandLabels(ctx, state, mission) {
  ctx.font = "800 24px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  for (const island of ISLANDS) {
    const p = islandScreenPoints(state, island);
    if (!p || p.c.fwd >= 3400 || p.w <= 60) continue;
    const isDest = island.id === mission.route.to;
    const label = isDest ? island.name + " · RUNWAY" : island.name;
    const textW = ctx.measureText(label).width;
    let lx = p.c.sx + p.w * 0.28;
    let ly = p.c.sy + p.h * 0.5 + 34;
    if (ly > 548 && lx + textW / 2 > 1050) lx = 1050 - textW / 2;
    if (ly > 624 && lx + textW / 2 > 254 && lx - textW / 2 < 1026) ly = 624;
    lx = clamp(lx, textW / 2 + 10, VIEW_W - textW / 2 - 10);
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(10,10,20,0.85)";
    ctx.strokeText(label, lx, ly);
    ctx.fillStyle = isDest ? "#ffd166" : "#ffffff";
    ctx.fillText(label, lx, ly);
  }
}

function drawNextRingLabel(ctx, state, mission) {
  const ring = mission.rings[mission.nextRing];
  if (!ring) return;
  const p = project(state, ring.x, ring.y, ring.altitude);
  if (!p) return;
  const r = clamp(45 * p.scale, 7, 340);
  const label = "RING BERIKUTNYA " + (mission.nextRing + 1) + "/" + mission.rings.length;
  ctx.font = "800 30px 'Segoe UI', Arial, sans-serif";
  // Label di KIRI-ATAS ring dengan backing gelap semi-transparan dan
  // garis penunjuk ke ring — tidak lagi menimpa hidung pesawat yang
  // sedang menembus ring di tengah frame.
  const textW = ctx.measureText(label).width;
  const boxW = textW + 28, boxH = 46;
  const boxX = clamp(p.sx - r - boxW + 30, 16, VIEW_W - boxW - 16);
  const boxY = clamp(p.sy - r - boxH - 88, 252, VIEW_H - boxH - 16);
  ctx.fillStyle = "rgba(10,12,24,0.82)";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
  // Garis penunjuk dari sudut kanan-bawah backing ke tepi ring.
  ctx.strokeStyle = "rgba(255,209,102,0.85)"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(boxX + boxW - 6, boxY + boxH);
  ctx.lineTo(p.sx - r * 0.55, p.sy - r * 0.72);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd166";
  ctx.fillText(label, boxX + boxW / 2, boxY + 33);
}

function drawGauge(ctx, x, y, r, label, valueText, frac, color) {
  ctx.fillStyle = "#11141f";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(x, y, r - 9, Math.PI * 0.75, Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5); ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 21px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(valueText, x, y + 4);
  ctx.fillStyle = "#ffd166";
  ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
  ctx.fillText(label, x, y + r - 12);
}

export function drawCockpitPanel(ctx, view) {
  const { state } = view;
  // Pilar windshield.
  ctx.fillStyle = "rgba(14,16,26,0.92)";
  ctx.beginPath();
  ctx.moveTo(0, 800); ctx.lineTo(0, 520); ctx.lineTo(90, 610); ctx.lineTo(150, 800);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1280, 800); ctx.lineTo(1280, 520); ctx.lineTo(1190, 610); ctx.lineTo(1130, 800);
  ctx.closePath(); ctx.fill();
  // Panel instrumen.
  ctx.fillStyle = "#1c1f2a";
  ctx.fillRect(150, 612, 980, 188);
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3;
  ctx.strokeRect(150, 612, 980, 188);
  drawGauge(ctx, 300, 706, 66, "ALTITUDE m", String(Math.round(state.altitude)), state.altitude / 2600, "#7dd3fc");
  drawGauge(ctx, 640, 706, 66, "SPEED kt", String(Math.round(state.speed)), state.speed / 260, "#ffd166");
  drawGauge(ctx, 980, 706, 66, "FUEL %", String(Math.round(state.fuel)), state.fuel / 100, "#8be28b");
  // Strip kompas.
  ctx.fillStyle = "#11141f";
  ctx.fillRect(480, 628, 320, 30);
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2;
  ctx.strokeRect(480, 628, 320, 30);
  ctx.font = "800 19px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  const hdg = Math.round(state.heading);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("HDG " + String(hdg).padStart(3, "0") + "°", 640, 650);
  // Lampu peringatan.
  const lamps = [
    { label: "STALL", on: state.stalling, color: "#ff5252" },
    { label: "GEAR", on: state.flaps, color: "#8be28b" },
    { label: "BOOST", on: state.boost, color: "#ffb347" },
  ];
  lamps.forEach((lamp, i) => {
    const x = 520 + i * 120;
    ctx.fillStyle = lamp.on ? lamp.color : "#333848";
    ctx.beginPath(); ctx.arc(x, 782, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#cdd6f4";
    ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(lamp.label, x, 772);
  });
}

// Peta kepulauan kecil untuk title/minimap (koordinat dunia -> kotak).
export function drawArchipelagoMap(ctx, x, y, w, h, opts) {
  const o = opts || {};
  ctx.fillStyle = "#16324f";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  const sx = (wx) => x + (wx / 8000) * w;
  const sy = (wy) => y + (wy / 8000) * h;
  if (o.route) {
    ctx.strokeStyle = "rgba(255,209,102,0.75)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(sx(o.routeFrom.x), sy(o.routeFrom.y));
    ctx.lineTo(sx(o.routeTo.x), sy(o.routeTo.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const island of ISLANDS) {
    const r = Math.max(4, (island.radius / 8000) * w * 0.62);
    ctx.fillStyle = "#4a7c4f";
    ctx.beginPath(); ctx.arc(sx(island.x), sy(island.y), r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#e8c98a"; ctx.lineWidth = 1.5;
    ctx.stroke();
    if (o.labels) {
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 12px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(island.name.replace("Pulau ", ""), sx(island.x), sy(island.y) - r - 3);
    }
  }
  if (o.mission) {
    ctx.fillStyle = "#ffd166";
    for (const ring of o.mission.rings) {
      ctx.beginPath(); ctx.arc(sx(ring.x), sy(ring.y), 3.4, 0, Math.PI * 2); ctx.fill();
    }
    const dest = o.routeTo;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
    ctx.strokeRect(sx(dest.x) - 6, sy(dest.y) - 6, 12, 12);
    for (const cell of o.mission.storms) {
      ctx.fillStyle = "rgba(120,130,170,0.8)";
      ctx.beginPath(); ctx.arc(sx(cell.x), sy(cell.y), Math.max(4, (cell.radius / 8000) * w), 0, Math.PI * 2); ctx.fill();
    }
    for (const col of o.mission.thermals || []) {
      ctx.strokeStyle = "#7dd3fc"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx(col.x), sy(col.y), Math.max(4, (col.radius / 8000) * w), 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#7dd3fc";
      ctx.beginPath(); ctx.arc(sx(col.x), sy(col.y), 2.2, 0, Math.PI * 2); ctx.fill();
    }
    if (o.mission.ghost && o.state) {
      const gp = ghostPosition(o.mission, o.state.time);
      ctx.fillStyle = "#cfe0ff";
      ctx.beginPath(); ctx.arc(sx(gp.x), sy(gp.y), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#6d86b8"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx(gp.x), sy(gp.y), 7, 0, Math.PI * 2); ctx.stroke();
    }
  }
  if (o.state) {
    const px = sx(o.state.x), py = sy(o.state.y);
    const rad = o.state.heading * Math.PI / 180;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rad);
    ctx.fillStyle = "#ff5252";
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
