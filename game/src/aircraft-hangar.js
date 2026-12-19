// aircraft-hangar.js — 12 pesawat bernama LANGIT SENJA beserta stat terbangnya.
// Modul murni (tanpa DOM): dipakai flight-model, render hanggar, Atlas, dan test.
// Stat: maxSpeed knot, agility derajat belok/detik, fuelEff pengali hemat,
// cargo kg, stallSpeed knot, climb m/detik maksimum, warna badan untuk render.

export const AIRCRAFT = [
  { id: "kutilang-1", name: "Kutilang-1", role: "Kurir ringan", maxSpeed: 168, agility: 30, fuelEff: 1.25, cargo: 120, stallSpeed: 52, climb: 13, body: "#e8b13a", wing: "#c97b2d", accent: "#7a4a1f" },
  { id: "rajawali-senja", name: "Rajawali Senja", role: "Kurir andalan", maxSpeed: 196, agility: 27, fuelEff: 1.05, cargo: 220, stallSpeed: 58, climb: 15, body: "#d95f33", wing: "#a83e22", accent: "#ffd166" },
  { id: "perkutut-kargo", name: "Perkutut Kargo", role: "Angkut berat", maxSpeed: 158, agility: 20, fuelEff: 0.9, cargo: 480, stallSpeed: 60, climb: 10, body: "#8a9a5b", wing: "#5f6f3e", accent: "#e9e4c8" },
  { id: "elang-badai", name: "Elang Badai", role: "Penembus cuaca", maxSpeed: 214, agility: 24, fuelEff: 0.85, cargo: 180, stallSpeed: 64, climb: 16, body: "#4a5d8a", wing: "#33415f", accent: "#bcd3ff" },
  { id: "camar-fajar", name: "Camar Fajar", role: "Jelajah jauh", maxSpeed: 182, agility: 23, fuelEff: 1.35, cargo: 160, stallSpeed: 55, climb: 12, body: "#e8e3d5", wing: "#b9ac8f", accent: "#d95f33" },
  { id: "garuda-kecil", name: "Garuda Kecil", role: "Serbaguna", maxSpeed: 188, agility: 26, fuelEff: 1.0, cargo: 260, stallSpeed: 57, climb: 14, body: "#b03a3a", wing: "#7e2828", accent: "#ffd166" },
  { id: "sriti-turbo", name: "Sriti Turbo", role: "Pembalap ring", maxSpeed: 238, agility: 34, fuelEff: 0.72, cargo: 60, stallSpeed: 70, climb: 18, body: "#2ea8a0", wing: "#1d726c", accent: "#eafffb" },
  { id: "bangau-medis", name: "Bangau Medis", role: "Rescue laut", maxSpeed: 172, agility: 25, fuelEff: 1.15, cargo: 300, stallSpeed: 54, climb: 12, body: "#f2f2f2", wing: "#c94f4f", accent: "#c94f4f" },
  { id: "alap-alap", name: "Alap-Alap", role: "Recon foto", maxSpeed: 206, agility: 31, fuelEff: 0.95, cargo: 90, stallSpeed: 62, climb: 16, body: "#6b4a8a", wing: "#4a3060", accent: "#e6d6ff" },
  { id: "kenari-lintas", name: "Kenari Lintas", role: "Antar pulau", maxSpeed: 176, agility: 22, fuelEff: 1.2, cargo: 200, stallSpeed: 53, climb: 11, body: "#e3c94f", wing: "#b89b2e", accent: "#5c4a12" },
  { id: "merpati-pos", name: "Merpati Pos", role: "Pos kilat", maxSpeed: 192, agility: 28, fuelEff: 1.1, cargo: 140, stallSpeed: 56, climb: 14, body: "#7d8aa0", wing: "#55637a", accent: "#ffffff" },
  { id: "rajawali-malam", name: "Rajawali Malam", role: "Landing malam", maxSpeed: 200, agility: 26, fuelEff: 0.98, cargo: 190, stallSpeed: 59, climb: 15, body: "#2c2c3e", wing: "#1a1a28", accent: "#ffd166" },
];

export function getAircraft(id) {
  return AIRCRAFT.find((a) => a.id === id) || AIRCRAFT[1];
}

// Rating 1..5 bintang untuk bar Atlas/hanggar, dari stat mentah.
export function aircraftRatings(plane) {
  const stars = (v, lo, hi) => Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4)));
  return {
    speed: stars(plane.maxSpeed, 150, 240),
    agility: stars(plane.agility, 18, 35),
    fuel: stars(plane.fuelEff, 0.65, 1.4),
    cargo: stars(plane.cargo, 50, 500),
  };
}

export function aircraftCatalogOk() {
  const ids = new Set(AIRCRAFT.map((a) => a.id));
  return AIRCRAFT.length === 12 && ids.size === 12;
}

// Pesawat sanggup membawa kargo rute? Kapasitas cargo pesawat vs cargoKg
// rute: rute kargo berat 380 kg hanya nyaman di pesawat kargo besar.
export function canCarryCargo(plane, cargoKg) {
  return plane.cargo >= (cargoKg || 0);
}

// Skor total hanggar (jumlah 4 rating) untuk urutan rekomendasi pesawat.
export function aircraftTotalRating(plane) {
  const r = aircraftRatings(plane);
  return r.speed + r.agility + r.fuel + r.cargo;
}

export function bestAircraftForGoal(goal) {
  const key = { paket: "cargo", slalom: "agility", rescue: "cargo", recon: "speed", storm: "speed", malam: "agility", kargo: "cargo", balap: "speed", survei: "agility", lembah: "agility", formasi: "agility", darurat: "fuel" }[goal] || "speed";
  return [...AIRCRAFT].sort((a, b) => aircraftRatings(b)[key] - aircraftRatings(a)[key])[0];
}
