// world-archipelago.js — peta kepulauan senja: 10 pulau bernama, runway tiap
// pulau, dan 10 landmark untuk Atlas Langit. Modul murni (tanpa DOM).
// Koordinat dunia: x ke timur, y ke selatan, satuan meter peta 8000x8000.
// Heading kompas: 0 utara (-y), 90 timur (+x).

export const WORLD_SIZE = 8000;

export const ISLANDS = [
  { id: "awan", name: "Pulau Awan", x: 1200, y: 6500, radius: 780, runwayHeading: 70, hill: 0.5 },
  { id: "kala", name: "Pulau Kala", x: 5200, y: 5200, radius: 860, runwayHeading: 115, hill: 0.7 },
  { id: "sora", name: "Pulau Sora", x: 2600, y: 4300, radius: 640, runwayHeading: 40, hill: 0.4 },
  { id: "mira", name: "Pulau Mira", x: 6400, y: 2900, radius: 720, runwayHeading: 160, hill: 0.9 },
  { id: "tala", name: "Pulau Tala", x: 1500, y: 2100, radius: 600, runwayHeading: 95, hill: 0.35 },
  { id: "wira", name: "Pulau Wira", x: 3900, y: 1500, radius: 680, runwayHeading: 20, hill: 0.6 },
  { id: "luma", name: "Pulau Luma", x: 6900, y: 6400, radius: 700, runwayHeading: 130, hill: 0.45 },
  { id: "dara", name: "Pulau Dara", x: 3300, y: 6900, radius: 560, runwayHeading: 55, hill: 0.3 },
  { id: "sinta", name: "Pulau Sinta", x: 5800, y: 800, radius: 620, runwayHeading: 175, hill: 0.55 },
  { id: "ombak", name: "Pulau Ombak", x: 800, y: 4200, radius: 580, runwayHeading: 80, hill: 0.4 },
];

export const LANDMARKS = [
  { id: "kebun-rempah-awan", name: "Kebun Rempah Awan", island: "awan", note: "Hamparan pala dan cengkeh di lereng barat." },
  { id: "menara-suar-kala", name: "Menara Suar Kala", island: "kala", note: "Suar tua yang menyala pertama tiap senja." },
  { id: "jembatan-akar-sora", name: "Jembatan Akar Sora", island: "sora", note: "Akar beringin raksasa menyeberangi teluk." },
  { id: "kawah-senja-mira", name: "Kawah Senja Mira", island: "mira", note: "Kawah kecil memantulkan langit oranye." },
  { id: "pelabuhan-lampion-tala", name: "Pelabuhan Lampion Tala", island: "tala", note: "Ratusan lampion perahu nelayan." },
  { id: "bukit-angin-wira", name: "Bukit Angin Wira", island: "wira", note: "Puncak berumput, angin silang terkuat." },
  { id: "danau-cermin-luma", name: "Danau Cermin Luma", island: "luma", note: "Danau tenang memantulkan awan senja." },
  { id: "taman-karang-dara", name: "Taman Karang Dara", island: "dara", note: "Karang dangkal berwarna turkuois." },
  { id: "gerbang-batu-sinta", name: "Gerbang Batu Sinta", island: "sinta", note: "Dua batu tegak di ujung landasan." },
  { id: "mercusuar-ombak", name: "Mercusuar Ombak", island: "ombak", note: "Mercusuar putih di tebing paling barat." },
];

export function getIsland(id) {
  return ISLANDS.find((i) => i.id === id) || ISLANDS[0];
}

export function islandDistance(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

// Heading kompas dari titik A ke titik B (0 utara, 90 timur).
export function headingTo(ax, ay, bx, by) {
  const deg = Math.atan2(bx - ax, -(by - ay)) * 180 / Math.PI;
  return (deg + 360) % 360;
}

// Ujung-ujung runway sebuah pulau (threshold dan ujung jauh) + vektor arahnya.
export function runwayEnds(island) {
  const rad = island.runwayHeading * Math.PI / 180;
  const dx = Math.sin(rad), dy = -Math.cos(rad);
  const half = 280;
  return {
    ax: island.x - dx * half, ay: island.y - dy * half,
    bx: island.x + dx * half, by: island.y + dy * half,
    dx, dy, length: half * 2,
  };
}

// Jarak lateral titik ke garis tengah runway (untuk grading landing).
export function runwayLateral(island, x, y) {
  const r = runwayEnds(island);
  const px = x - island.x, py = y - island.y;
  const along = px * r.dx + py * r.dy;
  const lateral = Math.abs(px * r.dy - py * r.dx);
  return { along, lateral, dist: Math.hypot(px, py) };
}

// Pulau terdekat dari posisi dunia (untuk hint darurat saat fuel habis).
export function nearestIsland(x, y) {
  let best = ISLANDS[0], bestDist = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, y - island.y);
    if (d < bestDist) { bestDist = d; best = island; }
  }
  return { island: best, distance: Math.round(bestDist) };
}

export function worldCatalogOk() {
  const islandIds = new Set(ISLANDS.map((i) => i.id));
  const landmarkIds = new Set(LANDMARKS.map((l) => l.id));
  return ISLANDS.length === 10 && islandIds.size === 10 &&
    LANDMARKS.length === 10 && landmarkIds.size === 10;
}
