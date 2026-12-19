// random.js — RNG deterministik LANGIT SENJA (mulberry32 + hash seed).
// Semua keacakan game (Daily Route, gust angin, varian rute) lewat sini
// supaya test dan screenshot bisa direproduksi persis dari seed yang sama.

export function hashSeed(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let a = (typeof seed === "string" ? hashSeed(seed) : seed >>> 0) || 1;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) { return min + this.next() * (max - min); },
    int(min, max) { return Math.floor(this.range(min, max + 1)); },
    pick(list) { return list[Math.floor(this.next() * list.length)]; },
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) { return a + (b - a) * t; }

// Selisih sudut terkecil a-b dalam derajat, hasil -180..180.
export function angleDiff(a, b) {
  let d = (a - b) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function normalizeHeading(deg) {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

// Acak urutan salinan daftar dengan RNG seed (Fisher-Yates deterministik),
// dipakai variasi urutan leg Endless Sky.
export function shuffleSeeded(list, seed) {
  const rng = createRng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
